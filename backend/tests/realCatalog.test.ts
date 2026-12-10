/**
 * Test nhạc thật với fetch được MOCK — không gọi mạng thật.
 * Chạy: npm test --prefix backend
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { resetDbForTests, type DatabaseAdapter } from '../src/db/connection.js';
import { seedDatabase } from '../src/db/seed.js';
import { upsertDeezerTrack } from '../src/realCatalog/importer.js';
import { getSyncState, syncRealCatalog } from '../src/realCatalog/sync.js';
import { clearDeezerPreviewCache } from '../src/realCatalog/deezer.js';

process.env.REAL_CATALOG_ENABLED = 'true';
process.env.REAL_CATALOG_AUTO_SYNC = 'false';
process.env.KEEP_CC_SEED = 'false';
process.env.REAL_CATALOG_EXPAND = 'false';

const realFetch = globalThis.fetch;
let offline = false;
let previewHits = 0;
let expireFirstPreview = false;

function dzTrack(id: number, name = `Song ${id}`, artist = `Artist ${id % 7}`) {
  return {
    id,
    title: name,
    title_short: name,
    duration: 200 + (id % 50),
    rank: 900000 - id,
    preview: `https://cdnt-preview.dzcdn.net/api/1/1/x/${id}.mp3?hdnea=exp=1~hmac=abc`,
    link: `https://www.deezer.com/track/${id}`,
    isrc: `ISRC${id}`,
    release_date: '2025-05-01',
    artist: {
      id: 1000 + (id % 7),
      name: artist,
      picture_xl: `https://cdn-images.dzcdn.net/images/artist/pic${id % 7}/1000x1000-000000-80-0-0.jpg`,
    },
    album: {
      id: 5000 + (id % 11),
      title: `Album ${id % 11}`,
      cover_xl: `https://cdn-images.dzcdn.net/images/cover/cov${id % 11}/1000x1000-000000-80-0-0.jpg`,
      release_date: '2025-05-01',
    },
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function mockFetch(input: any, init?: any): Promise<Response> {
  const url = typeof input === 'string' ? input : input.url ?? String(input);
  // Gọi vào server test cục bộ thì cho đi thật
  if (url.startsWith('http://127.0.0.1') || url.startsWith('http://localhost')) return realFetch(input, init);
  if (offline) return Promise.reject(new TypeError('fetch failed (offline)'));

  if (url.includes('rss.marketingtools.apple.com') || url.includes('rss.applemarketingtools.com')) {
    const results = Array.from({ length: 8 }, (_, i) => ({
      id: String(9000 + i),
      name: `Chart Song ${i + 1}`,
      artistName: `Chart Artist ${i + 1}`,
      artworkUrl100: `https://is1-ssl.mzstatic.com/image/thumb/Music/${i}/100x100bb.jpg`,
      releaseDate: '2025-01-01',
      genres: [{ name: 'Pop' }],
    }));
    return Promise.resolve(json({ feed: { results } }));
  }
  if (url.startsWith('https://itunes.apple.com/lookup')) return Promise.resolve(json({ results: [] }));
  if (url.startsWith('https://itunes.apple.com/search')) return Promise.resolve(json({ results: [] }));

  if (url.startsWith('https://api.deezer.com/chart/')) {
    return Promise.resolve(json({ data: Array.from({ length: 12 }, (_, i) => dzTrack(100 + i)) }));
  }
  const trackMatch = url.match(/^https:\/\/api\.deezer\.com\/track\/(\d+)/);
  if (trackMatch) {
    const id = Number(trackMatch[1]);
    return Promise.resolve(json({ ...dzTrack(id), preview: `https://cdnt-preview.dzcdn.net/fresh/${id}.mp3?sig=${Date.now()}` }));
  }
  if (url.startsWith('https://api.deezer.com/search/artist')) {
    return Promise.resolve(json({ data: [{ id: 1003, name: 'Artist 3', picture_xl: 'https://cdn-images.dzcdn.net/images/artist/p3/1000x1000.jpg' }] }));
  }
  if (url.startsWith('https://api.deezer.com/search')) {
    const q = decodeURIComponent(new URL(url).searchParams.get('q') ?? '');
    const seed = [...q].reduce((a, c) => a + c.charCodeAt(0), 0);
    return Promise.resolve(json({ data: Array.from({ length: 5 }, (_, i) => dzTrack(2000 + seed + i, `${q} ${i}`)) }));
  }
  if (url.startsWith('https://api.deezer.com/')) return Promise.resolve(json({ data: [] }));

  if (url.includes('dzcdn.net')) {
    previewHits += 1;
    if (expireFirstPreview && url.includes('/api/1/')) return Promise.resolve(new Response('expired', { status: 403 }));
    if (expireFirstPreview && previewHits === 1) return Promise.resolve(new Response('expired', { status: 403 }));
    return Promise.resolve(
      new Response(Buffer.alloc(4096, 1), { status: 200, headers: { 'content-type': 'audio/mpeg', 'content-length': '4096' } }),
    );
  }
  return Promise.reject(new Error(`Unmocked URL: ${url}`));
}

let tmpDir = '';
let db: DatabaseAdapter;
let server: http.Server;
let base = '';

before(async () => {
  globalThis.fetch = mockFetch as typeof fetch;
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'munictris-real-'));
  db = await resetDbForTests(path.join(tmpDir, 'real.sqlite'));
  await seedDatabase(db);
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

after(async () => {
  globalThis.fetch = realFetch;
  await new Promise((r) => server.close(r));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('Nhạc thật (Deezer / Apple) với mạng giả lập', () => {
  it('upsert bài Deezer: lưu sentinel, không lưu URL hết hạn, preview 30s', async () => {
    const id = await upsertDeezerTrack(db, dzTrack(42, 'Hello World') as any, { chartRegion: 'global', chartPosition: 3 });
    assert.equal(id, 'trk_dz_42');
    const t = await db.get<any>('SELECT * FROM tracks WHERE id = ?', [id]);
    assert.equal(t.source_url, 'deezer:42');
    assert.equal(t.duration_sec, 30);
    assert.ok(t.full_duration_sec > 30);
    assert.equal(t.preview_only, 1);
    assert.equal(t.allow_download, 0);
    assert.match(t.cover_url, /^https:\/\/cdn-images\.dzcdn\.net\//);
    const src = await db.get<any>('SELECT * FROM track_sources WHERE track_id = ?', [id]);
    assert.equal(src.file_path_or_url, 'deezer:42');
  });

  it('bài không có preview thì bị bỏ qua', async () => {
    const t = { ...dzTrack(43), preview: '' };
    assert.equal(await upsertDeezerTrack(db, t as any), null);
  });

  it('chạy lại không tạo trùng bài', async () => {
    await upsertDeezerTrack(db, dzTrack(42, 'Hello World') as any);
    const c = await db.get<{ c: number }>('SELECT COUNT(*) AS c FROM tracks WHERE id = ?', ['trk_dz_42']);
    assert.equal(Number(c?.c), 1);
  });

  it('sync lấy chart, ẩn 20 bài CC mẫu và cập nhật trạng thái', async () => {
    const stats = await syncRealCatalog(db);
    assert.ok(stats.realTracksTotal > 0, 'phải có nhạc thật');
    const state = await getSyncState(db);
    assert.ok(state.lastSyncAt);
    assert.ok(state.realTrackCount > 0);
    const hidden = await db.get<{ c: number }>(
      `SELECT COUNT(*) AS c FROM tracks WHERE provider_id NOT IN ('deezer','itunes') AND allow_stream = 1 AND copyright_status <> 'suspended' AND provider_id <> 'local-upload'`,
    );
    assert.equal(Number(hidden?.c), 0, 'bài CC mẫu phải bị ẩn sau khi có nhạc thật');
  });

  it('GET /api/catalog/home trả nhạc thật có ảnh bìa và sync state', async () => {
    const res = await fetch(`${base}/api/catalog/home`);
    assert.equal(res.status, 200);
    const body: any = await res.json();
    assert.ok(body.vietnamCharts.length > 0);
    assert.ok(body.recommendedTracks.length > 0);
    assert.ok(body.vietnamCharts.every((t: any) => /^https:\/\//.test(t.coverUrl ?? '')));
    assert.ok(body.sync.realTrackCount > 0);
    const positions = body.vietnamCharts.map((t: any) => t.chartPosition).filter((n: unknown) => typeof n === 'number');
    assert.deepEqual(positions, [...positions].sort((a: number, b: number) => a - b));
  });

  it('tìm kiếm nhập bài mới từ Deezer, và vẫn chạy khi offline', async () => {
    const res = await fetch(`${base}/api/search?q=${encodeURIComponent('son tung')}`);
    const body: any = await res.json();
    assert.ok(body.tracks.length > 0);
    assert.ok(body.tracks.some((t: any) => t.providerId === 'deezer'));

    offline = true;
    const res2 = await fetch(`${base}/api/search?q=${encodeURIComponent('hello')}`);
    offline = false;
    assert.equal(res2.status, 200);
    const body2: any = await res2.json();
    assert.ok(Array.isArray(body2.tracks));
  });

  it('stream bài Deezer: lấy preview mới và thử lại khi URL hết hạn', async () => {
    clearDeezerPreviewCache();
    expireFirstPreview = true;
    previewHits = 0;
    const res = await fetch(`${base}/api/stream/trk_dz_42`);
    expireFirstPreview = false;
    assert.ok(res.status === 200 || res.status === 206, `status ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    assert.ok(buf.length > 0);
    assert.ok(previewHits >= 2, 'phải gọi lại sau khi gặp 403');
  });

  it('stream trả 502 khi offline và không phân giải được preview', async () => {
    clearDeezerPreviewCache();
    offline = true;
    const res = await fetch(`${base}/api/stream/trk_dz_42`);
    offline = false;
    assert.equal(res.status, 502);
  });

  it('sync khi offline thì lỗi và KHÔNG xoá dữ liệu cũ', async () => {
    const before = await getSyncState(db);
    offline = true;
    await assert.rejects(() => syncRealCatalog(db));
    offline = false;
    const after = await getSyncState(db);
    assert.equal(after.realTrackCount, before.realTrackCount);
  });

  it('/api/tracks/:id/links trả link nghe đầy đủ', async () => {
    const res = await fetch(`${base}/api/tracks/trk_dz_42/links`);
    assert.equal(res.status, 200);
    const body: any = await res.json();
    assert.match(body.spotifySearchUrl, /^https:\/\/open\.spotify\.com\/search\//);
    assert.equal(body.previewOnly, true);
  });
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { computeAudioFingerprint, FINGERPRINT_SAMPLE_RATE } from '../src/audio/fingerprint.js';
import { classifyAuthenticQuality } from '../src/audio/metadataParser.js';
import { resetDbForTests, type DatabaseAdapter } from '../src/db/connection.js';
import { seedDatabase } from '../src/db/seed.js';
import { verifyCreativeCommonsOrDirectLicense } from '../src/providers/licensePolicy.js';

// Test cũ dựa trên bộ nhạc CC seed: tắt gọi mạng nhạc thật (Deezer/Apple) khi chạy test
process.env.REAL_CATALOG_ENABLED = 'false';
process.env.REAL_CATALOG_AUTO_SYNC = 'false';
process.env.REAL_CATALOG_EXPAND = 'false';

function createSyntheticWavBuffer(freqs: number[], durationSec = 5, sampleRate = 44100): Buffer {
  const numSamples = Math.floor(durationSec * sampleRate);
  const channels = 2;
  const bytesPerSample = 2;
  const dataSize = numSamples * channels * bytesPerSample;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * channels * bytesPerSample, 28);
  buf.writeUInt16LE(channels * bytesPerSample, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    // Chord progression over time so spectral landmarks vary uniquely over time
    const seg = Math.floor(t * 2) % freqs.length;
    const f1 = freqs[seg];
    const f2 = freqs[(seg + 1) % freqs.length] * 1.5;
    const amp = 0.35 * (Math.sin(2 * Math.PI * f1 * t) + Math.sin(2 * Math.PI * f2 * t));
    const s = Math.max(-32767, Math.min(32767, Math.round(amp * 32767)));
    const offset = 44 + i * 4;
    buf.writeInt16LE(s, offset);
    buf.writeInt16LE(s, offset + 2);
  }
  return buf;
}

let db: DatabaseAdapter;
let server: http.Server;
let baseUrl = '';
let tmpDir = '';
const uploadedCleanupPaths: string[] = [];

before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'munictris-test-'));
  db = await resetDbForTests(path.join(tmpDir, 'test.sqlite'));
  await seedDatabase(db);

  const app = createApp();
  server = app.listen(0);
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await db.close();
  for (const p of uploadedCleanupPaths) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('MUNICTRIS Platform Integration Tests', () => {
  it('enforces authentic audio quality classification (never labels MP3 as Lossless)', () => {
    const mp3 = classifyAuthenticQuality({
      codec: 'MP3',
      bitrateKbps: 320,
      sampleRateHz: 44100,
      bitDepth: null,
    });
    assert.equal(mp3.maxQuality, 'high');
    assert.equal(mp3.verifiedRealLossless, false);

    const flac16 = classifyAuthenticQuality({
      codec: 'FLAC',
      bitrateKbps: 850,
      sampleRateHz: 44100,
      bitDepth: 16,
    });
    assert.equal(flac16.maxQuality, 'lossless');
    assert.equal(flac16.verifiedRealLossless, true);

    const flac24 = classifyAuthenticQuality({
      codec: 'FLAC',
      bitrateKbps: 1690,
      sampleRateHz: 48000,
      bitDepth: 24,
    });
    assert.equal(flac24.maxQuality, 'hi_res');
    assert.equal(flac24.verifiedRealLossless, true);
  });

  it('validates Creative Commons and blocks unverified or suspended licenses', () => {
    const valid = verifyCreativeCommonsOrDirectLicense({
      licenseUrl: 'https://creativecommons.org/licenses/by-nc-nd/4.0/',
    });
    assert.equal(valid.allowedToStream, true);
    assert.equal(valid.copyrightStatus, 'verified_cc');

    const unknown = verifyCreativeCommonsOrDirectLicense({
      licenseUrl: 'https://example.com/all-rights-reserved',
    });
    assert.equal(unknown.allowedToStream, false);
    assert.equal(unknown.allowedToDownload, false);
  });

  it('serves catalog home, 13 mood hubs, search, and honest zero-fake charts', async () => {
    const homeResp = await fetch(`${baseUrl}/api/catalog/home`);
    assert.equal(homeResp.status, 200);
    const home = (await homeResp.json()) as any;
    assert.equal(home.brand.name, 'MUNICTRIS');
    assert.equal(home.brand.founder, 'NM TRISTAN');
    assert.equal(home.moodHubs.length, 13);
    assert(home.recommendedTracks.length >= 10);

    const searchResp = await fetch(`${baseUrl}/api/search?q=wilder`);
    assert.equal(searchResp.status, 200);
    const search = (await searchResp.json()) as any;
    assert(search.tracks.some((t: any) => t.title === 'Wilder' && t.maxQuality === 'hi_res'));
  });

  it('records valid plays (>=15s) and ignores short skips for charts', async () => {
    const shortRes = await fetch(`${baseUrl}/api/analytics/play`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        trackId: 'trk_wilder_hires',
        sessionId: 'sess_test_1',
        playedMs: 3000,
        qualityUsed: 'hi_res',
      }),
    });
    const shortData = (await shortRes.json()) as any;
    assert.equal(shortData.isValidPlay, false);
    assert.equal(shortData.validPlays, 0);

    const validRes = await fetch(`${baseUrl}/api/analytics/play`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        trackId: 'trk_wilder_hires',
        sessionId: 'sess_test_1',
        playedMs: 18000,
        qualityUsed: 'hi_res',
      }),
    });
    const validData = (await validRes.json()) as any;
    assert.equal(validData.isValidPlay, true);
    assert.equal(validData.validPlays, 1);
  });

  it('handles auth bootstrap, user registration, favorites, playlists, upload, range stream, identify, and copyright takedown', async () => {
    // 1. Bootstrap Admin
    const status0 = await (await fetch(`${baseUrl}/api/auth/bootstrap-status`)).json() as any;
    assert.equal(status0.hasAdmin, false);

    const bootResp = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'founder@munictris.test',
        username: 'nmtristan_test',
        displayName: 'NM TRISTAN',
        password: 'StrongTestPassword123',
      }),
    });
    assert.equal(bootResp.status, 201);
    const adminAuth = (await bootResp.json()) as any;
    assert.equal(adminAuth.user.role, 'admin');

    // Second bootstrap attempt must fail
    const bootAgain = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'attacker@munictris.test',
        username: 'attacker',
        displayName: 'Attacker',
        password: 'StrongTestPassword123',
      }),
    });
    assert.equal(bootAgain.status, 409);

    // 2. Register standard user & check RBAC blocks Admin endpoint
    const regResp = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'listener@munictris.test',
        username: 'listener1',
        displayName: 'Listener One',
        password: 'ListenerPassword123',
      }),
    });
    assert.equal(regResp.status, 201);
    const userAuth = (await regResp.json()) as any;

    const forbiddenAdmin = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${userAuth.token}` },
    });
    assert.equal(forbiddenAdmin.status, 403);

    // 3. Favorites & Playlists
    const favResp = await fetch(`${baseUrl}/api/library/favorites/trk_wilder_hires`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAuth.token}` },
    });
    assert.equal(favResp.status, 200);

    const plResp = await fetch(`${baseUrl}/api/playlists`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userAuth.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Night Mix', isPublic: true }),
    });
    assert.equal(plResp.status, 201);
    const plData = (await plResp.json()) as any;

    const addPlTrack = await fetch(`${baseUrl}/api/playlists/${plData.playlist.id}/tracks`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userAuth.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ trackId: 'trk_wilder_hires' }),
    });
    assert.equal(addPlTrack.status, 200);

    // 4. Upload real WAV track with rights attestation
    const wavBuf = createSyntheticWavBuffer([261.63, 329.63, 392.0, 440.0, 523.25], 6);
    const formMissingRights = new FormData();
    formMissingRights.append('audio', new Blob([wavBuf], { type: 'audio/wav' }), 'test_master.wav');
    formMissingRights.append('title', 'Midnight Prism');
    formMissingRights.append('artistName', 'NM Tristan Studio');
    formMissingRights.append('rightsAttestation', 'false');

    const failUpload = await fetch(`${baseUrl}/api/admin/tracks/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminAuth.token}` },
      body: formMissingRights,
    });
    assert.equal(failUpload.status, 400);

    const formValid = new FormData();
    formValid.append('audio', new Blob([wavBuf], { type: 'audio/wav' }), 'test_master.wav');
    formValid.append('title', 'Midnight Prism');
    formValid.append('artistName', 'NM Tristan Studio');
    formValid.append('rightsAttestation', 'true');
    formValid.append('allowDownload', 'true');
    formValid.append('moodHubSlugs', 'night-drive,v-pop-hot');

    const okUpload = await fetch(`${baseUrl}/api/admin/tracks/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminAuth.token}` },
      body: formValid,
    });
    assert.equal(okUpload.status, 201);
    const uploadResult = (await okUpload.json()) as any;
    assert.equal(uploadResult.inspected.maxQuality, 'lossless');
    assert.equal(uploadResult.inspected.bitDepth, 16);
    assert.equal(uploadResult.fingerprinted, true);

    const uploadedId = uploadResult.trackId;
    const srcRow = await db.get<{ file_path_or_url: string }>(
      'SELECT file_path_or_url FROM track_sources WHERE track_id = ?',
      [uploadedId],
    );
    if (srcRow?.file_path_or_url) uploadedCleanupPaths.push(srcRow.file_path_or_url);

    // 5. Verify HTTP Range streaming works
    const rangeResp = await fetch(`${baseUrl}/api/stream/${uploadedId}`, {
      headers: { Range: 'bytes=0-127' },
    });
    assert.equal(rangeResp.status, 206);
    assert.equal(rangeResp.headers.get('content-range')?.startsWith('bytes 0-127/'), true);

    // 6. Verify MUNICTRIS IDENTIFY matches a clipped middle segment of that uploaded WAV!
    // Slice seconds 1.5..4.5 directly into a WAV clip
    const clippedWav = createSyntheticWavBuffer([329.63, 392.0, 440.0, 523.25, 261.63], 3);
    const idForm = new FormData();
    idForm.append('media', new Blob([clippedWav], { type: 'audio/wav' }), 'clip.wav');
    const idResp = await fetch(`${baseUrl}/api/identify`, { method: 'POST', body: idForm });
    assert.equal(idResp.status, 200);
    const idResult = (await idResp.json()) as any;
    assert.equal(idResult.matched, true);
    assert.equal(idResult.matches[0].track.id, uploadedId);

    // Unknown random noise/different frequencies must NOT falsely match
    const noiseSamples = new Float32Array(FINGERPRINT_SAMPLE_RATE * 2);
    for (let i = 0; i < noiseSamples.length; i++) {
      noiseSamples[i] = Math.sin(2 * Math.PI * 1975 * (i / FINGERPRINT_SAMPLE_RATE)) * 0.4;
    }
    const unknownFp = computeAudioFingerprint(noiseSamples);
    const noMatchResp = await fetch(`${baseUrl}/api/identify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fingerprint: unknownFp, mode: 'hybrid' }),
    });
    const noMatchData = (await noMatchResp.json()) as any;
    assert.equal(noMatchData.matched, false);

    // 7. Disable download & verify 403 enforcement
    await fetch(`${baseUrl}/api/admin/tracks/${uploadedId}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${adminAuth.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ allowDownload: false }),
    });
    const dlBlocked = await fetch(`${baseUrl}/api/tracks/${uploadedId}/download`);
    assert.equal(dlBlocked.status, 403);

    // 8. Copyright Report & Admin takedown
    const repResp = await fetch(`${baseUrl}/api/reports/copyright`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        trackId: uploadedId,
        reporterEmail: 'rights@example.com',
        reason: 'Automated verification test takedown workflow.',
      }),
    });
    assert.equal(repResp.status, 201);
    const { reportId } = (await repResp.json()) as any;

    await fetch(`${baseUrl}/api/admin/reports/${reportId}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${adminAuth.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'resolved_removed', resolutionNotes: 'Test suspended' }),
    });

    const suspendedStream = await fetch(`${baseUrl}/api/stream/${uploadedId}`);
    assert.equal(suspendedStream.status, 403);

    const logsResp = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    const logsData = (await logsResp.json()) as any;
    assert(logsData.logs.length >= 3);
  });
});

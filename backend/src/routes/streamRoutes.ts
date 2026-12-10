import fs from 'node:fs';
import { Readable } from 'node:stream';
import { Router } from 'express';
import { getDb } from '../db/connection.js';
import { auStreamUrl } from '../realCatalog/audius.js';
import { clearDeezerPreviewCache, resolveDeezerPreview } from '../realCatalog/deezer.js';
import { createId } from '../utils/crypto.js';

const router = Router();

const QUALITY_ORDER = ['hi_res', 'lossless', 'high', 'standard'] as const;

interface TrackSourceRow {
  id: string;
  track_id: string;
  quality_tier: string;
  format: string;
  codec: string;
  bitrate_kbps: number | null;
  sample_rate_hz: number | null;
  bit_depth: number | null;
  file_path_or_url: string;
  file_size_bytes: number | null;
  mime_type: string;
  verified_real_lossless: number;
}

function selectBestSource(sources: TrackSourceRow[], requested: string): TrackSourceRow | null {
  if (sources.length === 0) return null;
  if (requested === 'auto') {
    return (
      sources.find((s) => s.quality_tier === 'high') ||
      sources.find((s) => s.quality_tier === 'lossless') ||
      sources.find((s) => s.quality_tier === 'standard') ||
      sources[0]
    );
  }
  const exact = sources.find((s) => s.quality_tier === requested);
  if (exact) return exact;

  const startIdx = Math.max(0, QUALITY_ORDER.indexOf(requested as any));
  for (let i = startIdx; i < QUALITY_ORDER.length; i++) {
    const match = sources.find((s) => s.quality_tier === QUALITY_ORDER[i]);
    if (match) return match;
  }
  return sources[0];
}

async function logStreamError(trackId: string | null, providerId: string | null, code: string, message: string, ua?: string) {
  try {
    const db = await getDb();
    await db.run(
      `INSERT INTO stream_errors (id, track_id, provider_id, error_code, message, user_agent) VALUES (?, ?, ?, ?, ?, ?)`,
      [createId('err'), trackId, providerId, code, message, ua || null],
    );
  } catch {
    // Do not mask response error if error logging fails
  }
}

async function pipeSource(
  req: any,
  res: any,
  track: { id: string; title: string; provider_id: string },
  source: TrackSourceRow,
  asAttachment = false,
) {
  let target = source.file_path_or_url;
  const deezerId = target.startsWith('deezer:') ? target.slice('deezer:'.length) : null;

  // Nguồn Deezer: URL preview có chữ ký và hết hạn -> luôn lấy URL mới lúc phát
  if (deezerId) {
    const fresh = await resolveDeezerPreview(deezerId);
    if (!fresh) {
      await logStreamError(track.id, track.provider_id, 'DEEZER_RESOLVE_FAILED', `Cannot resolve preview for ${deezerId}`, req.headers['user-agent']);
      res.status(502).json({ error: 'Không lấy được bản nghe thử từ Deezer (kiểm tra mạng).' });
      return;
    }
    target = fresh;
  }

  if (target.startsWith('audius:')) {
    target = auStreamUrl(target.slice('audius:'.length));
  }

  if (asAttachment) {
    const ext = source.format.toLowerCase();
    const safeName = track.title.replace(/[^a-zA-Z0-9_-]+/g, '_') || track.id;
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.${ext}"`);
  }

  // Local storage file with full HTTP Range support
  if (!target.startsWith('http://') && !target.startsWith('https://')) {
    if (!fs.existsSync(target)) {
      await logStreamError(track.id, track.provider_id, 'LOCAL_FILE_MISSING', `Missing file: ${target}`, req.headers['user-agent']);
      res.status(404).json({ error: 'Audio source file is missing on server' });
      return;
    }

    const stat = fs.statSync(target);
    const total = stat.size;
    const range = req.headers.range;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', source.mime_type);
    res.setHeader('X-Munictris-Quality', source.quality_tier);
    res.setHeader('X-Munictris-Codec', `${source.codec}${source.bit_depth ? `-${source.bit_depth}bit` : ''}`);

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : total - 1;
      if (Number.isNaN(start) || start >= total) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const clampedEnd = Math.min(end, total - 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${clampedEnd}/${total}`);
      res.setHeader('Content-Length', clampedEnd - start + 1);
      fs.createReadStream(target, { start, end: clampedEnd }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', total);
    fs.createReadStream(target).pipe(res);
    return;
  }

  // Upstream HTTPS stream proxy (supports Range, CORS-safe Web Audio API visualizer & offline caching)
  const upstreamHeaders: Record<string, string> = {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36',
    Accept: 'audio/*,*/*;q=0.8',
  };
  if (req.headers.range) {
    upstreamHeaders.Range = String(req.headers.range);
  }

  try {
    let upstream = await fetch(target, {
      headers: upstreamHeaders,
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
    });

    // URL preview vừa hết hạn giữa chừng -> xoá cache, lấy URL mới và thử lại 1 lần
    if (deezerId && (upstream.status === 403 || upstream.status === 404)) {
      clearDeezerPreviewCache(deezerId);
      const retryUrl = await resolveDeezerPreview(deezerId);
      if (retryUrl) {
        target = retryUrl;
        upstream = await fetch(target, {
          headers: upstreamHeaders,
          redirect: 'follow',
          signal: AbortSignal.timeout(20000),
        });
      }
    }

    if (!upstream.ok && upstream.status !== 206) {
      await logStreamError(
        track.id,
        track.provider_id,
        `UPSTREAM_${upstream.status}`,
        `Upstream returned ${upstream.status} for ${target}`,
        req.headers['user-agent'],
      );
      res.status(502).json({ error: `Nguồn nhạc trả về lỗi HTTP ${upstream.status}`, upstreamStatus: upstream.status });
      return;
    }

    res.status(upstream.status);
    const upstreamType = upstream.headers.get('content-type') || '';
    res.setHeader('Content-Type', /^audio\//i.test(upstreamType) ? upstreamType : source.mime_type);
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    const cl = upstream.headers.get('content-length');
    if (cl) res.setHeader('Content-Length', cl);
    const cr = upstream.headers.get('content-range');
    if (cr) res.setHeader('Content-Range', cr);
    res.setHeader('X-Munictris-Quality', source.quality_tier);
    res.setHeader('X-Munictris-Verified-Lossless', String(Boolean(source.verified_real_lossless)));
    res.setHeader('Cache-Control', 'public, max-age=3600');

    if (!upstream.body) {
      res.end();
      return;
    }
    const nodeStream = Readable.fromWeb(upstream.body as any);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502).end();
      else res.end();
    });
    nodeStream.pipe(res);
  } catch (err) {
    await logStreamError(
      track.id,
      track.provider_id,
      'UPSTREAM_TIMEOUT',
      err instanceof Error ? err.message : 'Upstream stream error',
      req.headers['user-agent'],
    );
    if (!res.headersSent) {
      res.status(504).json({ error: 'Upstream audio stream timed out or is unreachable' });
    }
  }
}

router.get('/stream/:trackId', async (req, res) => {
  const db = await getDb();
  const track = await db.get<{
    id: string;
    title: string;
    provider_id: string;
    allow_stream: number;
    copyright_status: string;
  }>('SELECT id, title, provider_id, allow_stream, copyright_status FROM tracks WHERE id = ?', [
    req.params.trackId,
  ]);

  if (!track) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }
  if (!track.allow_stream || track.copyright_status === 'suspended') {
    res.status(403).json({ error: 'Streaming is restricted or suspended for this track' });
    return;
  }

  const sources = await db.query<TrackSourceRow>(
    'SELECT * FROM track_sources WHERE track_id = ?',
    [track.id],
  );
  const requestedQuality = typeof req.query.quality === 'string' ? req.query.quality : 'auto';
  const selected = selectBestSource(sources, requestedQuality);
  if (!selected) {
    res.status(404).json({ error: 'No playable audio source registered for this track' });
    return;
  }

  await pipeSource(req, res, track, selected, false);
});

router.get('/tracks/:trackId/download', async (req, res) => {
  const db = await getDb();
  const track = await db.get<{
    id: string;
    title: string;
    provider_id: string;
    allow_download: number;
    copyright_status: string;
    license_name: string;
  }>(
    'SELECT id, title, provider_id, allow_download, copyright_status, license_name FROM tracks WHERE id = ?',
    [req.params.trackId],
  );

  if (!track) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }
  if (!track.allow_download || track.copyright_status === 'suspended') {
    res.status(403).json({
      error: `Offline download is not permitted under license "${track.license_name}"`,
    });
    return;
  }

  const sources = await db.query<TrackSourceRow>(
    'SELECT * FROM track_sources WHERE track_id = ?',
    [track.id],
  );
  const requestedQuality = typeof req.query.quality === 'string' ? req.query.quality : 'high';
  const selected = selectBestSource(sources, requestedQuality);
  if (!selected) {
    res.status(404).json({ error: 'No downloadable source available' });
    return;
  }

  await pipeSource(req, res, track, selected, true);
});

export default router;

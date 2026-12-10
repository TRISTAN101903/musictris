import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { DatabaseAdapter } from '../db/connection.js';
import { resolveDeezerPreview } from '../realCatalog/deezer.js';
import { createId } from '../utils/crypto.js';
import {
  computeAudioFingerprint,
  extractFingerprintFromFile,
  type AudioFingerprintData,
} from './fingerprint.js';

export async function saveTrackFingerprint(
  db: DatabaseAdapter,
  trackId: string,
  fp: AudioFingerprintData,
): Promise<void> {
  await db.run(
    `INSERT INTO audio_fingerprints (
       id, track_id, landmark_hashes_json, pitch_contour_json, chroma_summary_json, duration_sec, sample_rate_hz
     ) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(track_id) DO UPDATE SET
       landmark_hashes_json = excluded.landmark_hashes_json,
       pitch_contour_json = excluded.pitch_contour_json,
       chroma_summary_json = excluded.chroma_summary_json,
       duration_sec = excluded.duration_sec,
       sample_rate_hz = excluded.sample_rate_hz`,
    [
      createId('fp'),
      trackId,
      JSON.stringify(fp.landmarkHashes),
      JSON.stringify(fp.pitchContour),
      JSON.stringify(fp.chromaSummary),
      fp.durationSec,
      fp.sampleRateHz,
    ],
  );
}

/**
 * Index real acoustic fingerprint for a local file or remote MP3 source (downloads up to 1.5MB range).
 */
export async function indexTrackFingerprintFromSource(
  db: DatabaseAdapter,
  trackId: string,
  sourcePathOrUrl: string,
): Promise<boolean> {
  try {
    // Nguồn Deezer lưu dạng "deezer:<id>" (URL preview hết hạn) -> lấy URL mới trước khi tải
    if (sourcePathOrUrl.startsWith('deezer:')) {
      const fresh = await resolveDeezerPreview(sourcePathOrUrl.slice('deezer:'.length));
      if (!fresh) return false;
      sourcePathOrUrl = fresh;
    }

    if (!sourcePathOrUrl.startsWith('http://') && !sourcePathOrUrl.startsWith('https://')) {
      if (!fs.existsSync(sourcePathOrUrl)) return false;
      const fp = await extractFingerprintFromFile(sourcePathOrUrl);
      if (!fp) return false;
      await saveTrackFingerprint(db, trackId, fp);
      return true;
    }

    // Fetch up to 512KB of remote audio (~20s of 192kbps MP3) to extract genuine acoustic landmarks quickly
    const resp = await fetch(sourcePathOrUrl, {
      headers: { Range: 'bytes=0-524287' },
      signal: AbortSignal.timeout(12000),
    });
    if (!resp.ok) return false;
    const arrayBuf = await resp.arrayBuffer();
    const ext = sourcePathOrUrl.toLowerCase().includes('.flac')
      ? '.flac'
      : sourcePathOrUrl.toLowerCase().includes('.ogg')
      ? '.ogg'
      : '.mp3';
    const tmpFile = path.join(os.tmpdir(), `munictris_fp_${trackId}${ext}`);
    fs.writeFileSync(tmpFile, Buffer.from(arrayBuf));
    try {
      const fp = await extractFingerprintFromFile(tmpFile);
      if (!fp) return false;
      await saveTrackFingerprint(db, trackId, fp);
      return true;
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  } catch {
    return false;
  }
}

export async function indexMissingCatalogFingerprints(
  db: DatabaseAdapter,
  limit = 3,
): Promise<{ indexed: number; attempted: number }> {
  const rows = await db.query<{
    track_id: string;
    file_path_or_url: string;
  }>(
    `SELECT t.id AS track_id, mp3_src.file_path_or_url AS file_path_or_url
     FROM tracks t
     LEFT JOIN audio_fingerprints fp ON fp.track_id = t.id
     JOIN track_sources mp3_src ON mp3_src.track_id = t.id AND mp3_src.format IN ('MP3', 'WAV')
     WHERE fp.id IS NULL AND t.allow_stream = 1
     GROUP BY t.id
     LIMIT ?`,
    [limit],
  );

  const settled = await Promise.allSettled(
    rows.map((row) => indexTrackFingerprintFromSource(db, row.track_id, row.file_path_or_url)),
  );
  const indexed = settled.filter((r) => r.status === 'fulfilled' && r.value).length;
  return { indexed, attempted: rows.length };
}

export { computeAudioFingerprint };

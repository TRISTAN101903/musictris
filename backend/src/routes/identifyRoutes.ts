import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { indexMissingCatalogFingerprints } from '../audio/catalogIndexer.js';
import {
  extractFingerprintFromFile,
  matchFingerprintAgainstCatalog,
  type AudioFingerprintData,
} from '../audio/fingerprint.js';
import { env } from '../config/env.js';
import { getDb } from '../db/connection.js';
import { hydrateTracks } from './catalogRoutes.js';

const router = Router();
const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 35 * 1024 * 1024 },
});

const BASE_TRACK_SELECT = `
  SELECT t.*, a.name AS artist_name, a.country AS artist_country, al.title AS album_title,
         COALESCE((SELECT COUNT(*) FROM play_events pe WHERE pe.track_id = t.id AND pe.is_valid_play = 1), 0) AS valid_plays
  FROM tracks t
  JOIN artists a ON a.id = t.artist_id
  LEFT JOIN albums al ON al.id = t.album_id
`;

router.get('/identify/status', async (_req, res) => {
  const db = await getDb();
  const fpCount = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM audio_fingerprints');
  const trackCount = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM tracks');

  res.json({
    engine: 'MUNICTRIS Spectral Constellation & Melody Contour DSP',
    indexedTracks: Number(fpCount?.count ?? 0),
    totalTracks: Number(trackCount?.count ?? 0),
    externalRecognition: {
      acoustidConfigured: Boolean(env.acoustidApiKey),
      auddConfigured: Boolean(env.auddApiToken),
    },
    supportedInputs: [
      'microphone',
      'audio_file',
      'video_file',
      'clipped_segment',
      'melody_hum',
      'vocal_harmonic',
    ],
  });
});

router.post('/identify/index-catalog', async (req, res) => {
  const db = await getDb();
  const limit = Math.min(Number(req.query.limit || 3), 8);
  const result = await indexMissingCatalogFingerprints(db, limit);
  const fpCount = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM audio_fingerprints');
  res.json({
    ...result,
    indexedTracks: Number(fpCount?.count ?? 0),
  });
});

router.post('/identify', upload.single('media'), async (req, res) => {
  const db = await getDb();
  let tmpFilePath = req.file?.path;
  let queryFp: Pick<AudioFingerprintData, 'landmarkHashes' | 'pitchContour' | 'chromaSummary'> | null = null;
  let mode = typeof req.body?.mode === 'string' ? req.body.mode : 'hybrid';

  try {
    if (req.file) {
      // Rename with original extension so format decoders/FFmpeg detect container cleanly
      const ext = path.extname(req.file.originalname || '') || '.audio';
      const renamed = `${req.file.path}${ext}`;
      fs.renameSync(req.file.path, renamed);
      tmpFilePath = renamed;
      queryFp = await extractFingerprintFromFile(renamed);
    } else if (req.body?.fingerprint) {
      const fp = req.body.fingerprint;
      if (
        Array.isArray(fp.landmarkHashes) &&
        Array.isArray(fp.pitchContour) &&
        Array.isArray(fp.chromaSummary)
      ) {
        queryFp = {
          landmarkHashes: fp.landmarkHashes.slice(0, 6000),
          pitchContour: fp.pitchContour.slice(0, 400),
          chromaSummary: fp.chromaSummary.slice(0, 12),
        };
      }
    }

    if (!queryFp) {
      res.status(400).json({
        error:
          'Unable to decode audio signature from input. For video or FLAC/OGG uploads, ensure browser Web Audio extraction or server FFmpeg is available.',
      });
      return;
    }

    const rows = await db.query<{
      track_id: string;
      landmark_hashes_json: string;
      pitch_contour_json: string;
      chroma_summary_json: string;
    }>('SELECT track_id, landmark_hashes_json, pitch_contour_json, chroma_summary_json FROM audio_fingerprints');

    const candidates = rows.map((r) => ({
      trackId: r.track_id,
      landmarkHashes: JSON.parse(r.landmark_hashes_json) as string[],
      pitchContour: JSON.parse(r.pitch_contour_json) as number[],
      chromaSummary: JSON.parse(r.chroma_summary_json) as number[],
    }));

    const rawMatches = matchFingerprintAgainstCatalog(queryFp, candidates);

    if (rawMatches.length === 0) {
      res.json({
        matched: false,
        mode,
        indexedCatalogTracks: candidates.length,
        queryLandmarks: queryFp.landmarkHashes.length,
        matches: [],
        externalLookupAvailable: Boolean(env.acoustidApiKey || env.auddApiToken),
        message:
          candidates.length === 0
            ? 'No tracks are fingerprinted in the catalog yet. Run fingerprint indexing in Identify or Admin first.'
            : 'No confident match found in the MUNICTRIS indexed catalog (we never fabricate recognition results).',
      });
      return;
    }

    const trackIds = rawMatches.map((m) => m.trackId);
    const placeholders = trackIds.map(() => '?').join(',');
    const trackRows = await db.query<any>(
      `${BASE_TRACK_SELECT} WHERE t.id IN (${placeholders})`,
      trackIds,
    );
    const hydrated = await hydrateTracks(db, trackRows);
    const trackMap = new Map(hydrated.map((t) => [t.id, t]));

    const matches = rawMatches
      .map((m) => ({
        ...m,
        track: trackMap.get(m.trackId) || null,
      }))
      .filter((m) => m.track !== null);

    res.json({
      matched: matches.length > 0,
      mode,
      indexedCatalogTracks: candidates.length,
      queryLandmarks: queryFp.landmarkHashes.length,
      matches,
      externalLookupAvailable: Boolean(env.acoustidApiKey || env.auddApiToken),
    });
  } finally {
    if (tmpFilePath && fs.existsSync(tmpFilePath)) {
      fs.unlinkSync(tmpFilePath);
    }
  }
});

export default router;

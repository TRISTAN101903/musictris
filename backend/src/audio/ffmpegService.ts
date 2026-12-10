import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { env } from '../config/env.js';

const execFileAsync = promisify(execFile);

export interface FfmpegCapabilities {
  available: boolean;
  binaryPath: string | null;
  version: string | null;
}

let cachedCaps: FfmpegCapabilities | null = null;

export async function detectFfmpeg(): Promise<FfmpegCapabilities> {
  if (cachedCaps) return cachedCaps;
  const candidate = env.ffmpegPath || 'ffmpeg';
  try {
    const { stdout } = await execFileAsync(candidate, ['-version'], { timeout: 3000 });
    const firstLine = stdout.split('\n')[0]?.trim() || 'ffmpeg';
    cachedCaps = { available: true, binaryPath: candidate, version: firstLine };
  } catch {
    cachedCaps = { available: false, binaryPath: null, version: null };
  }
  return cachedCaps;
}

/**
 * Extract 11025 Hz mono signed 16-bit PCM using FFmpeg if installed.
 * Supports audio AND video containers (MP4, WebM, MOV, MKV, FLAC, OGG, M4A).
 */
export async function decodeToMono11kViaFfmpeg(
  inputPath: string,
  maxSeconds = 45,
): Promise<Float32Array | null> {
  const caps = await detectFfmpeg();
  if (!caps.available || !caps.binaryPath || !fs.existsSync(inputPath)) {
    return null;
  }

  try {
    const { stdout } = await execFileAsync(
      caps.binaryPath,
      [
        '-v',
        'error',
        '-t',
        String(maxSeconds),
        '-i',
        inputPath,
        '-ac',
        '1',
        '-ar',
        '11025',
        '-f',
        's16le',
        'pipe:1',
      ],
      { encoding: 'buffer', maxBuffer: 16 * 1024 * 1024, timeout: 15000 },
    );

    const buf = stdout as unknown as Buffer;
    const samples = new Float32Array(Math.floor(buf.length / 2));
    for (let i = 0; i < samples.length; i++) {
      samples[i] = buf.readInt16LE(i * 2) / 32768;
    }
    return samples;
  } catch {
    return null;
  }
}

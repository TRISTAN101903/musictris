import fs from 'node:fs';
import { MPEGDecoder } from 'mpg123-decoder';
import { decodeToMono11kViaFfmpeg } from './ffmpegService.js';

export const FINGERPRINT_SAMPLE_RATE = 11025;
const FFT_SIZE = 1024;
const HOP_SIZE = 512;

export interface AudioFingerprintData {
  /** Compact landmark pairs formatted as `${hash}:${frameIdx}` */
  landmarkHashes: string[];
  /** Normalized dominant pitch bin per step (0..11 chroma index, -1 for silence) */
  pitchContour: number[];
  /** 12-dimensional normalized global chroma energy profile */
  chromaSummary: number[];
  durationSec: number;
  sampleRateHz: number;
}

export interface FingerprintMatchResult {
  trackId: string;
  confidence: number;
  matchedLandmarks: number;
  pitchSimilarity: number;
  offsetSec: number;
  matchMethod: 'spectral_landmarks' | 'melody_contour' | 'hybrid';
}

function radix2Fft(real: Float32Array, imag: Float32Array): void {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wlenReal = Math.cos(ang);
    const wlenImag = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wReal = 1;
      let wImag = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const uReal = real[i + j];
        const uImag = imag[i + j];
        const vReal = real[i + j + half] * wReal - imag[i + j + half] * wImag;
        const vImag = real[i + j + half] * wImag + imag[i + j + half] * wReal;
        real[i + j] = uReal + vReal;
        imag[i + j] = uImag + vImag;
        real[i + j + half] = uReal - vReal;
        imag[i + j + half] = uImag - vImag;
        const nextWReal = wReal * wlenReal - wImag * wlenImag;
        wImag = wReal * wlenImag + wImag * wlenReal;
        wReal = nextWReal;
      }
    }
  }
}

export function resampleMonoTo11k(samples: Float32Array, srcRate: number): Float32Array {
  if (srcRate === FINGERPRINT_SAMPLE_RATE) return samples;
  const ratio = srcRate / FINGERPRINT_SAMPLE_RATE;
  const outLen = Math.floor(samples.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcIdx = i * ratio;
    const lo = Math.floor(srcIdx);
    const hi = Math.min(samples.length - 1, lo + 1);
    const frac = srcIdx - lo;
    out[i] = samples[lo] * (1 - frac) + samples[hi] * frac;
  }
  return out;
}

const BANDS: [number, number][] = [
  [5, 14],    // ~54Hz - 150Hz
  [14, 30],   // ~150Hz - 320Hz
  [30, 62],   // ~320Hz - 670Hz
  [62, 125],  // ~670Hz - 1350Hz
  [125, 250], // ~1350Hz - 2700Hz
  [250, 480], // ~2700Hz - 5160Hz
];

export function computeAudioFingerprint(
  mono11k: Float32Array,
  maxAnalyzeSec = 60,
): AudioFingerprintData {
  const maxSamples = Math.min(mono11k.length, maxAnalyzeSec * FINGERPRINT_SAMPLE_RATE);
  const signal = mono11k.subarray(0, maxSamples);

  const hann = new Float32Array(FFT_SIZE);
  for (let i = 0; i < FFT_SIZE; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1)));
  }

  const framePeaks: { frame: number; bin: number; mag: number }[][] = [];
  const chromaSummary = new Array<number>(12).fill(0);
  const pitchContour: number[] = [];

  const real = new Float32Array(FFT_SIZE);
  const imag = new Float32Array(FFT_SIZE);

  for (let offset = 0, frame = 0; offset + FFT_SIZE <= signal.length; offset += HOP_SIZE, frame++) {
    for (let i = 0; i < FFT_SIZE; i++) {
      real[i] = signal[offset + i] * hann[i];
      imag[i] = 0;
    }
    radix2Fft(real, imag);

    const mags = new Float32Array(FFT_SIZE / 2);
    const frameChroma = new Array<number>(12).fill(0);
    let totalEnergy = 0;

    for (let b = 3; b < FFT_SIZE / 2; b++) {
      const m = Math.hypot(real[b], imag[b]);
      mags[b] = m;
      totalEnergy += m;

      const freq = (b * FINGERPRINT_SAMPLE_RATE) / FFT_SIZE;
      if (freq >= 65 && freq <= 2100) {
        const midi = 69 + 12 * Math.log2(freq / 440);
        const chromaIdx = ((Math.round(midi) % 12) + 12) % 12;
        frameChroma[chromaIdx] += m;
        chromaSummary[chromaIdx] += m;
      }
    }

    // Sub-sample pitch contour every 4 frames (~185ms)
    if (frame % 4 === 0) {
      if (totalEnergy < 0.25) {
        pitchContour.push(-1);
      } else {
        let bestIdx = 0;
        let bestVal = -1;
        for (let c = 0; c < 12; c++) {
          if (frameChroma[c] > bestVal) {
            bestVal = frameChroma[c];
            bestIdx = c;
          }
        }
        pitchContour.push(bestIdx);
      }
    }

    // Extract top peak per log frequency band
    const peaks: { frame: number; bin: number; mag: number }[] = [];
    for (const [lo, hi] of BANDS) {
      let bestBin = lo;
      let bestMag = 0;
      for (let b = lo; b < hi; b++) {
        if (mags[b] > bestMag) {
          bestMag = mags[b];
          bestBin = b;
        }
      }
      if (bestMag > 0.35) {
        peaks.push({ frame, bin: bestBin, mag: bestMag });
      }
    }
    framePeaks.push(peaks);
  }

  // Generate Shazam-style constellation anchor->target landmark hashes
  const landmarkHashes: string[] = [];
  for (let f1 = 0; f1 < framePeaks.length; f1++) {
    for (const p1 of framePeaks[f1]) {
      let paired = 0;
      for (let dt = 2; dt <= 16 && f1 + dt < framePeaks.length; dt++) {
        for (const p2 of framePeaks[f1 + dt]) {
          // Quantize bins slightly for noise tolerance
          const q1 = p1.bin >> 1;
          const q2 = p2.bin >> 1;
          const hashInt = ((q1 & 0x3ff) << 18) | ((q2 & 0x3ff) << 8) | (dt & 0xff);
          landmarkHashes.push(`${hashInt.toString(16)}:${f1}`);
          paired++;
          if (paired >= 3) break;
        }
        if (paired >= 3) break;
      }
    }
  }

  // L2-normalize chromaSummary
  const norm = Math.hypot(...chromaSummary) || 1;
  const normalizedChroma = chromaSummary.map((v) => Number((v / norm).toFixed(4)));

  return {
    landmarkHashes: landmarkHashes.slice(0, 6000),
    pitchContour: pitchContour.slice(0, 400),
    chromaSummary: normalizedChroma,
    durationSec: Number((signal.length / FINGERPRINT_SAMPLE_RATE).toFixed(2)),
    sampleRateHz: FINGERPRINT_SAMPLE_RATE,
  };
}

function parseWavMono11k(buf: Buffer): Float32Array | null {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }
  let pos = 12;
  let channels = 1;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let audioFormat = 1;
  let dataStart = -1;
  let dataSize = 0;

  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === 'fmt ' && pos + 24 <= buf.length) {
      audioFormat = buf.readUInt16LE(pos + 8);
      channels = buf.readUInt16LE(pos + 10);
      sampleRate = buf.readUInt32LE(pos + 12);
      bitsPerSample = buf.readUInt16LE(pos + 22);
    } else if (id === 'data') {
      dataStart = pos + 8;
      dataSize = Math.min(size, buf.length - dataStart);
      break;
    }
    pos += 8 + size + (size % 2);
  }

  if (dataStart < 0 || audioFormat !== 1 || (bitsPerSample !== 16 && bitsPerSample !== 24)) {
    return null;
  }

  const bytesPerSample = bitsPerSample / 8;
  const frameBytes = bytesPerSample * channels;
  const totalFrames = Math.floor(dataSize / frameBytes);
  const mono = new Float32Array(totalFrames);

  for (let i = 0; i < totalFrames; i++) {
    let sum = 0;
    for (let ch = 0; ch < channels; ch++) {
      const idx = dataStart + i * frameBytes + ch * bytesPerSample;
      if (bitsPerSample === 16) {
        sum += buf.readInt16LE(idx) / 32768;
      } else {
        const val = buf[idx] | (buf[idx + 1] << 8) | (buf[idx + 2] << 16);
        const signed = val & 0x800000 ? val | ~0xffffff : val;
        sum += signed / 8388608;
      }
    }
    mono[i] = sum / channels;
  }

  return resampleMonoTo11k(mono, sampleRate);
}

export async function extractFingerprintFromFile(filePath: string): Promise<AudioFingerprintData | null> {
  // 1. Try FFmpeg first if installed (handles MP3, FLAC, WAV, OGG, M4A, MP4, WebM)
  const ffmpegSamples = await decodeToMono11kViaFfmpeg(filePath, 60);
  if (ffmpegSamples && ffmpegSamples.length > FFT_SIZE * 2) {
    return computeAudioFingerprint(ffmpegSamples);
  }

  const buf = fs.readFileSync(filePath);

  // 2. Try native WAV parser
  const wavMono = parseWavMono11k(buf);
  if (wavMono && wavMono.length > FFT_SIZE * 2) {
    return computeAudioFingerprint(wavMono);
  }

  // 3. Try pure-WASM MPEGDecoder for MP3 streams
  if (filePath.toLowerCase().endsWith('.mp3') || buf.subarray(0, 3).toString('ascii') === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) {
    try {
      const decoder = new MPEGDecoder();
      await decoder.ready;
      const decoded = decoder.decode(new Uint8Array(buf.subarray(0, Math.min(buf.length, 2_500_000))));
      decoder.free();
      if (decoded.channelData.length > 0 && decoded.samplesDecoded > FFT_SIZE * 2) {
        const ch0 = decoded.channelData[0];
        const ch1 = decoded.channelData[1];
        const mono = new Float32Array(ch0.length);
        for (let i = 0; i < ch0.length; i++) {
          mono[i] = ch1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
        }
        return computeAudioFingerprint(resampleMonoTo11k(mono, decoded.sampleRate));
      }
    } catch {
      // Fall through cleanly if corrupt/unsupported frame
    }
  }

  return null;
}

export function matchFingerprintAgainstCatalog(
  query: Pick<AudioFingerprintData, 'landmarkHashes' | 'pitchContour' | 'chromaSummary'>,
  candidates: {
    trackId: string;
    landmarkHashes: string[];
    pitchContour: number[];
    chromaSummary: number[];
  }[],
): FingerprintMatchResult[] {
  const queryMap = new Map<string, number[]>();
  for (const entry of query.landmarkHashes) {
    const [hash, frameStr] = entry.split(':');
    const frame = Number(frameStr);
    if (!hash || Number.isNaN(frame)) continue;
    const arr = queryMap.get(hash);
    if (arr) arr.push(frame);
    else queryMap.set(hash, [frame]);
  }

  const results: FingerprintMatchResult[] = [];
  const queryActivePitch = query.pitchContour.filter((x) => x >= 0);

  for (const cand of candidates) {
    // 1. Landmark time-offset alignment histogram
    const deltaCounts = new Map<number, number>();
    let bestOffsetCount = 0;
    let bestDelta = 0;

    for (const entry of cand.landmarkHashes) {
      const [hash, candFrameStr] = entry.split(':');
      const candFrame = Number(candFrameStr);
      const qFrames = queryMap.get(hash);
      if (!qFrames) continue;
      for (const qf of qFrames) {
        const delta = candFrame - qf;
        const nextCount = (deltaCounts.get(delta) ?? 0) + 1;
        deltaCounts.set(delta, nextCount);
        if (nextCount > bestOffsetCount) {
          bestOffsetCount = nextCount;
          bestDelta = delta;
        }
      }
    }

    // 2. Chroma cosine similarity
    let dot = 0;
    for (let i = 0; i < Math.min(query.chromaSummary.length, cand.chromaSummary.length); i++) {
      dot += query.chromaSummary[i] * cand.chromaSummary[i];
    }

    // 3. Sliding pitch contour agreement for hum/melody recognition
    let bestPitchAgreement = 0;
    if (queryActivePitch.length >= 4 && cand.pitchContour.length >= query.pitchContour.length) {
      const qLen = query.pitchContour.length;
      for (let start = 0; start <= cand.pitchContour.length - qLen; start++) {
        let matches = 0;
        let compared = 0;
        for (let j = 0; j < qLen; j++) {
          const qp = query.pitchContour[j];
          const cp = cand.pitchContour[start + j];
          if (qp >= 0 && cp >= 0) {
            compared++;
            if (qp === cp || Math.abs(qp - cp) === 1 || Math.abs(qp - cp) === 11) {
              matches += qp === cp ? 1 : 0.4;
            }
          }
        }
        if (compared >= 4) {
          bestPitchAgreement = Math.max(bestPitchAgreement, matches / compared);
        }
      }
    }

    const landmarkScore = Math.min(1, bestOffsetCount / Math.max(8, Math.min(45, query.landmarkHashes.length * 0.12)));
    const pitchScore = Math.max(bestPitchAgreement, dot * 0.72);

    let confidence = 0;
    let matchMethod: FingerprintMatchResult['matchMethod'] = 'hybrid';
    if (bestOffsetCount >= 5) {
      confidence = Math.min(0.99, 0.55 * landmarkScore + 0.25 * dot + 0.2 * bestPitchAgreement);
      matchMethod = bestOffsetCount >= 12 ? 'spectral_landmarks' : 'hybrid';
    } else if (bestPitchAgreement >= 0.58 && dot >= 0.78) {
      confidence = Math.min(0.84, bestPitchAgreement * 0.7 + dot * 0.3);
      matchMethod = 'melody_contour';
    }

    if (confidence >= 0.38) {
      results.push({
        trackId: cand.trackId,
        confidence: Number(confidence.toFixed(3)),
        matchedLandmarks: bestOffsetCount,
        pitchSimilarity: Number(pitchScore.toFixed(3)),
        offsetSec: Number(((Math.max(0, bestDelta) * HOP_SIZE) / FINGERPRINT_SAMPLE_RATE).toFixed(1)),
        matchMethod,
      });
    }
  }

  return results.sort((a, b) => b.confidence - a.confidence).slice(0, 5);
}

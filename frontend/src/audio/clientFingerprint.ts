export const CLIENT_FP_SAMPLE_RATE = 11025;
const FFT_SIZE = 1024;
const HOP_SIZE = 512;

export interface ClientFingerprintPayload {
  landmarkHashes: string[];
  pitchContour: number[];
  chromaSummary: number[];
  durationSec: number;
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

function resampleMono11k(samples: Float32Array, srcRate: number): Float32Array {
  if (srcRate === CLIENT_FP_SAMPLE_RATE) return samples;
  const ratio = srcRate / CLIENT_FP_SAMPLE_RATE;
  const outLen = Math.floor(samples.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const lo = Math.floor(pos);
    const hi = Math.min(samples.length - 1, lo + 1);
    const frac = pos - lo;
    out[i] = samples[lo] * (1 - frac) + samples[hi] * frac;
  }
  return out;
}

const BANDS: [number, number][] = [
  [5, 14],
  [14, 30],
  [30, 62],
  [62, 125],
  [125, 250],
  [250, 480],
];

export function computeClientFingerprint(
  samples: Float32Array,
  sampleRate: number,
  maxSeconds = 45,
): ClientFingerprintPayload {
  const mono11k = resampleMono11k(samples, sampleRate);
  const signal = mono11k.subarray(0, Math.min(mono11k.length, maxSeconds * CLIENT_FP_SAMPLE_RATE));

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
      const freq = (b * CLIENT_FP_SAMPLE_RATE) / FFT_SIZE;
      if (freq >= 65 && freq <= 2100) {
        const midi = 69 + 12 * Math.log2(freq / 440);
        const idx = ((Math.round(midi) % 12) + 12) % 12;
        frameChroma[idx] += m;
        chromaSummary[idx] += m;
      }
    }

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

  const landmarkHashes: string[] = [];
  for (let f1 = 0; f1 < framePeaks.length; f1++) {
    for (const p1 of framePeaks[f1]) {
      let paired = 0;
      for (let dt = 2; dt <= 16 && f1 + dt < framePeaks.length; dt++) {
        for (const p2 of framePeaks[f1 + dt]) {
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

  const norm = Math.hypot(...chromaSummary) || 1;
  return {
    landmarkHashes: landmarkHashes.slice(0, 6000),
    pitchContour: pitchContour.slice(0, 400),
    chromaSummary: chromaSummary.map((v) => Number((v / norm).toFixed(4))),
    durationSec: Number((signal.length / CLIENT_FP_SAMPLE_RATE).toFixed(2)),
  };
}

export async function extractClientFingerprintFromBlob(blob: Blob): Promise<ClientFingerprintPayload> {
  const ctx = new AudioContext();
  try {
    const arr = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arr.slice(0));
    const ch0 = audioBuffer.getChannelData(0);
    const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;
    const mono = new Float32Array(ch0.length);
    for (let i = 0; i < ch0.length; i++) {
      mono[i] = ch1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
    }
    return computeClientFingerprint(mono, audioBuffer.sampleRate);
  } finally {
    await ctx.close();
  }
}

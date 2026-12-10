import { parseFile } from 'music-metadata';

export type QualityTier = 'standard' | 'high' | 'lossless' | 'hi_res';

export interface InspectedAudioMetadata {
  format: string;
  codec: string;
  bitrateKbps: number | null;
  sampleRateHz: number | null;
  bitDepth: number | null;
  channels: number | null;
  durationSec: number;
  maxQuality: QualityTier;
  verifiedRealLossless: boolean;
  mimeType: string;
  embeddedTitle?: string;
  embeddedArtist?: string;
  embeddedAlbum?: string;
}

const LOSSLESS_CODECS = new Set(['FLAC', 'ALAC', 'PCM', 'WAVE', 'WAV', 'AIFF', 'WV', 'APE']);

export function classifyAuthenticQuality(params: {
  codec: string;
  bitrateKbps: number | null;
  sampleRateHz: number | null;
  bitDepth: number | null;
}): { maxQuality: QualityTier; verifiedRealLossless: boolean } {
  const upperCodec = params.codec.toUpperCase();
  const isLossless =
    LOSSLESS_CODECS.has(upperCodec) ||
    upperCodec.includes('FLAC') ||
    upperCodec.includes('PCM') ||
    upperCodec.includes('ALAC');

  if (isLossless) {
    const bitDepth = params.bitDepth ?? 16;
    const sampleRate = params.sampleRateHz ?? 44100;
    if (bitDepth >= 24 && sampleRate >= 44100) {
      return { maxQuality: 'hi_res', verifiedRealLossless: true };
    }
    return { maxQuality: 'lossless', verifiedRealLossless: true };
  }

  const bitrate = params.bitrateKbps ?? 128;
  if (bitrate >= 192) {
    return { maxQuality: 'high', verifiedRealLossless: false };
  }
  return { maxQuality: 'standard', verifiedRealLossless: false };
}

export function mimeTypeForFormat(format: string): string {
  const f = format.toLowerCase();
  if (f.includes('flac')) return 'audio/flac';
  if (f.includes('ogg') || f.includes('vorbis') || f.includes('opus')) return 'audio/ogg';
  if (f.includes('wav')) return 'audio/wav';
  if (f.includes('m4a') || f.includes('aac') || f.includes('mp4')) return 'audio/mp4';
  if (f.includes('webm')) return 'audio/webm';
  return 'audio/mpeg';
}

export async function inspectAudioFile(filePath: string): Promise<InspectedAudioMetadata> {
  const metadata = await parseFile(filePath, { duration: true });
  const fmt = metadata.format;

  const container = (fmt.container || 'MPEG').toUpperCase();
  const codec = (fmt.codec || container || 'MP3').toUpperCase();
  const bitrateKbps = fmt.bitrate ? Math.round(fmt.bitrate / 1000) : null;
  const sampleRateHz = fmt.sampleRate ? Math.round(fmt.sampleRate) : null;
  const bitDepth = fmt.bitsPerSample ?? null;
  const channels = fmt.numberOfChannels ?? null;
  const durationSec = fmt.duration ? Math.max(1, Math.round(fmt.duration)) : 0;

  const { maxQuality, verifiedRealLossless } = classifyAuthenticQuality({
    codec,
    bitrateKbps,
    sampleRateHz,
    bitDepth,
  });

  return {
    format: container,
    codec,
    bitrateKbps,
    sampleRateHz,
    bitDepth,
    channels,
    durationSec,
    maxQuality,
    verifiedRealLossless,
    mimeType: mimeTypeForFormat(container || codec),
    embeddedTitle: metadata.common.title,
    embeddedArtist: metadata.common.artist,
    embeddedAlbum: metadata.common.album,
  };
}

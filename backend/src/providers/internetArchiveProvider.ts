import { classifyAuthenticQuality, mimeTypeForFormat, type QualityTier } from '../audio/metadataParser.js';
import { env } from '../config/env.js';
import { verifyCreativeCommonsOrDirectLicense } from './licensePolicy.js';
import type {
  LicenseCheckResult,
  MusicProviderAdapter,
  ProviderHealth,
  ProviderTrackResult,
  ProviderTrackSource,
} from './types.js';

function parseDurationString(raw: unknown): number {
  if (!raw) return 0;
  const s = String(raw).trim();
  if (s.includes(':')) {
    const parts = s.split(':').map((p) => Number(p));
    if (parts.some((n) => Number.isNaN(n))) return 0;
    if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
    if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  }
  const num = Number(s);
  return Number.isFinite(num) ? Math.round(num) : 0;
}

export class InternetArchiveProvider implements MusicProviderAdapter {
  public readonly id = 'internet-archive';
  public readonly name = 'Internet Archive (Creative Commons & Public Domain)';
  public readonly adapterType = 'archive_org_api';
  public readonly requiresEnvKeys: string[] = [];
  public readonly licensePolicy =
    'Strictly verifies Creative Commons (creativecommons.org/licenses/*) or Public Domain license URLs per item.';

  isConfigured(): boolean {
    return env.internetArchiveEnabled;
  }

  verifyLicense(input: {
    licenseUrl?: string | null;
    licenseName?: string | null;
    allowDownloadFlag?: boolean;
    copyrightStatus?: LicenseCheckResult['copyrightStatus'];
  }): LicenseCheckResult {
    return verifyCreativeCommonsOrDirectLicense(input);
  }

  async getHealth(): Promise<ProviderHealth> {
    if (!this.isConfigured()) {
      return {
        providerId: this.id,
        name: this.name,
        adapterType: this.adapterType,
        enabled: false,
        configStatus: 'disabled',
        requiresEnvKeys: this.requiresEnvKeys,
        licensePolicy: this.licensePolicy,
      };
    }

    try {
      const resp = await fetch(
        'https://archive.org/advancedsearch.php?q=mediatype:audio&rows=1&output=json',
        { signal: AbortSignal.timeout(5000) },
      );
      return {
        providerId: this.id,
        name: this.name,
        adapterType: this.adapterType,
        enabled: true,
        configStatus: resp.ok ? 'active' : 'error',
        requiresEnvKeys: this.requiresEnvKeys,
        licensePolicy: this.licensePolicy,
        lastError: resp.ok ? null : `HTTP ${resp.status}`,
      };
    } catch (err) {
      return {
        providerId: this.id,
        name: this.name,
        adapterType: this.adapterType,
        enabled: true,
        configStatus: 'error',
        requiresEnvKeys: this.requiresEnvKeys,
        licensePolicy: this.licensePolicy,
        lastError: err instanceof Error ? err.message : 'Network error',
      };
    }
  }

  async getItemAsTrack(identifier: string): Promise<ProviderTrackResult | null> {
    const metaResp = await fetch(
      `https://archive.org/metadata/${encodeURIComponent(identifier)}`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!metaResp.ok) return null;
    const data = (await metaResp.json()) as {
      metadata?: Record<string, unknown>;
      files?: Record<string, unknown>[];
    };
    const meta = data.metadata || {};
    const files = Array.isArray(data.files) ? data.files : [];

    const licenseUrl = typeof meta.licenseurl === 'string' ? meta.licenseurl : null;
    const license = this.verifyLicense({ licenseUrl, allowDownloadFlag: true });
    if (!license.allowedToStream) return null;

    const sources: ProviderTrackSource[] = [];
    let bestDuration = 0;

    for (const f of files) {
      const name = String(f.name || '');
      const lower = name.toLowerCase();
      if (!lower.endsWith('.mp3') && !lower.endsWith('.ogg') && !lower.endsWith('.flac')) {
        continue;
      }
      // Pick first primary track file per format to represent a single playable track
      const fmt = lower.endsWith('.flac') ? 'FLAC' : lower.endsWith('.ogg') ? 'OGG' : 'MP3';
      if (sources.some((s) => s.format === fmt)) continue;

      const dur = parseDurationString(f.length);
      if (dur > bestDuration) bestDuration = dur;

      const bitrate = f.bitrate ? Math.round(Number(f.bitrate)) : fmt === 'MP3' ? 192 : null;
      const sampleRate = fmt === 'FLAC' ? 44100 : 44100;
      const bitDepth = fmt === 'FLAC' ? 16 : null;
      const { maxQuality, verifiedRealLossless } = classifyAuthenticQuality({
        codec: fmt,
        bitrateKbps: bitrate,
        sampleRateHz: sampleRate,
        bitDepth,
      });

      sources.push({
        qualityTier: maxQuality,
        format: fmt,
        codec: fmt === 'OGG' ? 'Vorbis' : fmt,
        bitrateKbps: bitrate,
        sampleRateHz: sampleRate,
        bitDepth,
        urlOrPath: `https://archive.org/download/${encodeURIComponent(identifier)}/${name
          .split('/')
          .map(encodeURIComponent)
          .join('/')}`,
        fileSizeBytes: f.size ? Number(f.size) : null,
        mimeType: mimeTypeForFormat(fmt),
        verifiedRealLossless,
      });
    }

    if (sources.length === 0 || bestDuration < 20 || bestDuration > 900) return null;

    const coverFile = files.find((f) => {
      const n = String(f.name || '').toLowerCase();
      return (
        (n.endsWith('.png') || n.endsWith('.jpg') || n.endsWith('.jpeg')) &&
        !n.includes('spectrogram')
      );
    });
    const coverUrl = coverFile
      ? `https://archive.org/download/${encodeURIComponent(identifier)}/${String(coverFile.name)
          .split('/')
          .map(encodeURIComponent)
          .join('/')}`
      : `https://archive.org/services/img/${encodeURIComponent(identifier)}`;

    const creator = Array.isArray(meta.creator)
      ? String(meta.creator[0] || 'Independent Artist')
      : String(meta.creator || 'Independent Artist');
    const title = Array.isArray(meta.title)
      ? String(meta.title[0] || identifier)
      : String(meta.title || identifier);
    const subjectRaw = Array.isArray(meta.subject) ? meta.subject.join(', ') : String(meta.subject || '');
    const genre = subjectRaw.split(/[;,]/)[0]?.trim() || 'Independent';
    const yearNum = meta.year ? Number(String(meta.year).slice(0, 4)) : null;

    return {
      providerId: this.id,
      providerTrackId: identifier,
      title,
      artistName: creator,
      albumTitle: meta.album ? String(meta.album) : null,
      coverUrl,
      durationSec: bestDuration,
      genre,
      language: 'International',
      releaseYear: yearNum && Number.isFinite(yearNum) ? yearNum : null,
      license,
      sources,
      externalPageUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
    };
  }

  async search(query: string, limit = 8): Promise<ProviderTrackResult[]> {
    if (!this.isConfigured() || !query.trim()) return [];
    const safeQ = query.replace(/[()":]/g, ' ').trim();
    const qParam = `mediatype:audio AND (${safeQ}) AND (licenseurl:*creativecommons* OR licenseurl:*publicdomain*)`;
    const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
      qParam,
    )}&fl[]=identifier&rows=${Math.min(limit * 2, 16)}&output=json`;

    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!res.ok) return [];
      const json = (await res.json()) as { response?: { docs?: { identifier?: string }[] } };
      const docs = json.response?.docs || [];
      const settled = await Promise.allSettled(
        docs
          .slice(0, limit)
          .map((d) => (d.identifier ? this.getItemAsTrack(d.identifier) : Promise.resolve(null))),
      );
      return settled
        .filter((r): r is PromiseFulfilledResult<ProviderTrackResult | null> => r.status === 'fulfilled')
        .map((r) => r.value)
        .filter((t): t is ProviderTrackResult => t !== null)
        .slice(0, limit);
    } catch {
      return [];
    }
  }

  async resolveStream(
    providerTrackId: string,
    requestedQuality: QualityTier | 'auto' = 'auto',
  ): Promise<ProviderTrackSource | null> {
    const track = await this.getItemAsTrack(providerTrackId);
    if (!track || track.sources.length === 0) return null;
    if (requestedQuality === 'auto') {
      return track.sources.find((s) => s.qualityTier === 'high') || track.sources[0];
    }
    const exact = track.sources.find((s) => s.qualityTier === requestedQuality);
    if (exact) return exact;
    if (requestedQuality === 'hi_res') {
      return (
        track.sources.find((s) => s.qualityTier === 'lossless') ||
        track.sources.find((s) => s.qualityTier === 'high') ||
        track.sources[0]
      );
    }
    return track.sources[0];
  }
}

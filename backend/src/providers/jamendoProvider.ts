import { classifyAuthenticQuality, type QualityTier } from '../audio/metadataParser.js';
import { env } from '../config/env.js';
import { verifyCreativeCommonsOrDirectLicense } from './licensePolicy.js';
import type {
  LicenseCheckResult,
  MusicProviderAdapter,
  ProviderHealth,
  ProviderTrackResult,
  ProviderTrackSource,
} from './types.js';

export class JamendoProvider implements MusicProviderAdapter {
  public readonly id = 'jamendo';
  public readonly name = 'Jamendo Licensed Music API';
  public readonly adapterType = 'jamendo_v3';
  public readonly requiresEnvKeys = ['JAMENDO_CLIENT_ID'];
  public readonly licensePolicy =
    'Official Jamendo Developer API (Creative Commons / Royalty-Free Streaming). Respects audiodownload_allowed flag.';

  isConfigured(): boolean {
    return Boolean(env.jamendoClientId && env.jamendoClientId.trim().length > 4);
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
        configStatus: 'needs_configuration',
        requiresEnvKeys: this.requiresEnvKeys,
        licensePolicy: this.licensePolicy,
        lastError: 'Set JAMENDO_CLIENT_ID in .env to enable live Jamendo API catalog.',
      };
    }

    try {
      const resp = await fetch(
        `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(
          env.jamendoClientId,
        )}&format=json&limit=1`,
        { signal: AbortSignal.timeout(5000) },
      );
      const data = (await resp.json()) as { headers?: { status?: string; error_message?: string } };
      const ok = resp.ok && data.headers?.status === 'success';
      return {
        providerId: this.id,
        name: this.name,
        adapterType: this.adapterType,
        enabled: true,
        configStatus: ok ? 'active' : 'error',
        requiresEnvKeys: this.requiresEnvKeys,
        licensePolicy: this.licensePolicy,
        lastError: ok ? null : data.headers?.error_message || `HTTP ${resp.status}`,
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
        lastError: err instanceof Error ? err.message : 'Jamendo request failed',
      };
    }
  }

  async search(query: string, limit = 10): Promise<ProviderTrackResult[]> {
    if (!this.isConfigured() || !query.trim()) return [];
    const url = `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(
      env.jamendoClientId,
    )}&format=json&limit=${Math.min(limit, 25)}&namesearch=${encodeURIComponent(
      query,
    )}&include=musicinfo+licenses&audioformat=mp32`;

    try {
      const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!resp.ok) return [];
      const payload = (await resp.json()) as {
        headers?: { status?: string };
        results?: Record<string, any>[];
      };
      if (payload.headers?.status !== 'success' || !Array.isArray(payload.results)) return [];

      return payload.results
        .map((item): ProviderTrackResult | null => {
          const license = this.verifyLicense({
            licenseUrl: item.license_ccurl,
            allowDownloadFlag: Boolean(item.audiodownload_allowed && item.audiodownload),
          });
          if (!license.allowedToStream || !item.audio) return null;

          // Jamendo MP32 stream is VBR/192+ MP3 — NEVER label as lossless
          const { maxQuality, verifiedRealLossless } = classifyAuthenticQuality({
            codec: 'MP3',
            bitrateKbps: 192,
            sampleRateHz: 44100,
            bitDepth: null,
          });

          const sources: ProviderTrackSource[] = [
            {
              qualityTier: maxQuality,
              format: 'MP3',
              codec: 'MP3',
              bitrateKbps: 192,
              sampleRateHz: 44100,
              bitDepth: null,
              urlOrPath: String(item.audio),
              fileSizeBytes: null,
              mimeType: 'audio/mpeg',
              verifiedRealLossless,
            },
          ];

          const tags: string[] = item.musicinfo?.tags?.genres || [];
          return {
            providerId: this.id,
            providerTrackId: String(item.id),
            title: String(item.name || 'Untitled'),
            artistName: String(item.artist_name || 'Jamendo Artist'),
            albumTitle: item.album_name ? String(item.album_name) : null,
            coverUrl: item.album_image || item.image || null,
            durationSec: Number(item.duration || 0),
            genre: tags[0] || 'Independent',
            language: 'International',
            releaseYear: item.releasedate ? Number(String(item.releasedate).slice(0, 4)) : null,
            license,
            sources,
            externalPageUrl: item.shareurl ? String(item.shareurl) : undefined,
          };
        })
        .filter((t): t is ProviderTrackResult => t !== null);
    } catch {
      return [];
    }
  }

  async resolveStream(
    providerTrackId: string,
    _requestedQuality?: QualityTier | 'auto',
  ): Promise<ProviderTrackSource | null> {
    if (!this.isConfigured()) return null;
    try {
      const url = `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(
        env.jamendoClientId,
      )}&format=json&id=${encodeURIComponent(providerTrackId)}&audioformat=mp32`;
      const resp = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!resp.ok) return null;
      const payload = (await resp.json()) as { results?: Record<string, any>[] };
      const item = payload.results?.[0];
      if (!item?.audio) return null;
      return {
        qualityTier: 'high',
        format: 'MP3',
        codec: 'MP3',
        bitrateKbps: 192,
        sampleRateHz: 44100,
        bitDepth: null,
        urlOrPath: String(item.audio),
        fileSizeBytes: null,
        mimeType: 'audio/mpeg',
        verifiedRealLossless: false,
      };
    } catch {
      return null;
    }
  }
}

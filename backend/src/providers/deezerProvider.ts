import type { QualityTier } from '../audio/metadataParser.js';
import { dzChartTracks, dzCover, dzSearchTracks, resolveDeezerPreview } from '../realCatalog/deezer.js';
import { isRealCatalogEnabled } from '../realCatalog/config.js';
import { DEEZER_LICENSE_URL } from '../realCatalog/importer.js';
import type {
  LicenseCheckResult,
  MusicProviderAdapter,
  ProviderHealth,
  ProviderTrackResult,
  ProviderTrackSource,
} from './types.js';

/**
 * Deezer public API — chỉ bản nghe thử 30 giây. Danh mục chính được nạp bởi realCatalog/sync.ts;
 * adapter này để trang Admin xem tình trạng nguồn và để tương thích kiến trúc MusicProviderAdapter.
 */
export class DeezerProvider implements MusicProviderAdapter {
  public readonly id = 'deezer';
  public readonly name = 'Deezer (nghe thử 30 giây)';
  public readonly adapterType = 'deezer_public_api';
  public readonly requiresEnvKeys: string[] = [];
  public readonly licensePolicy =
    'Chỉ phát bản nghe thử 30 giây theo API công khai của Deezer. Không tải xuống, không phát lại bài đầy đủ.';

  isConfigured(): boolean {
    return isRealCatalogEnabled();
  }

  verifyLicense(): LicenseCheckResult {
    return {
      allowedToStream: true,
      allowedToDownload: false,
      licenseName: 'Deezer · nghe thử 30 giây',
      licenseUrl: DEEZER_LICENSE_URL,
      copyrightStatus: 'licensed_catalog',
      requiresAttribution: true,
      reason: 'Preview 30s theo điều khoản API công khai của Deezer',
    };
  }

  async getHealth(): Promise<ProviderHealth> {
    const base = {
      providerId: this.id,
      name: this.name,
      adapterType: this.adapterType,
      requiresEnvKeys: this.requiresEnvKeys,
      licensePolicy: this.licensePolicy,
    };
    if (!this.isConfigured()) {
      return { ...base, enabled: false, configStatus: 'disabled' };
    }
    try {
      const tracks = await dzChartTracks(0, 1);
      return {
        ...base,
        enabled: true,
        configStatus: tracks.length > 0 ? 'active' : 'error',
        lastError: tracks.length > 0 ? null : 'Deezer không trả về dữ liệu',
      };
    } catch (err) {
      return {
        ...base,
        enabled: true,
        configStatus: 'error',
        lastError: err instanceof Error ? err.message : 'Network error',
      };
    }
  }

  private toSource(url: string): ProviderTrackSource {
    return {
      qualityTier: 'standard',
      format: 'MP3',
      codec: 'MP3',
      bitrateKbps: 128,
      sampleRateHz: 44100,
      bitDepth: null,
      urlOrPath: url,
      fileSizeBytes: null,
      mimeType: 'audio/mpeg',
      verifiedRealLossless: false,
    };
  }

  async search(query: string, limit = 8): Promise<ProviderTrackResult[]> {
    if (!this.isConfigured() || !query.trim()) return [];
    try {
      const tracks = await dzSearchTracks(query, limit);
      return tracks
        .filter((t) => t.preview)
        .map((t) => ({
          providerId: this.id,
          providerTrackId: String(t.id),
          title: t.title_short || t.title,
          artistName: t.artist?.name || 'Unknown',
          albumTitle: t.album?.title ?? null,
          coverUrl: dzCover(t.album),
          durationSec: 30,
          genre: 'Pop',
          language: 'International',
          releaseYear: null,
          license: this.verifyLicense(),
          sources: [this.toSource(t.preview as string)],
          externalPageUrl: t.link,
        }));
    } catch {
      return [];
    }
  }

  async resolveStream(
    providerTrackId: string,
    _requestedQuality: QualityTier | 'auto' = 'auto',
  ): Promise<ProviderTrackSource | null> {
    const url = await resolveDeezerPreview(providerTrackId);
    return url ? this.toSource(url) : null;
  }
}

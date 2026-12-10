import { verifyCreativeCommonsOrDirectLicense } from './licensePolicy.js';
import type {
  LicenseCheckResult,
  MusicProviderAdapter,
  ProviderHealth,
  ProviderTrackResult,
  ProviderTrackSource,
} from './types.js';
import type { QualityTier } from '../audio/metadataParser.js';

export class LocalUploadProvider implements MusicProviderAdapter {
  public readonly id = 'local-upload';
  public readonly name = 'MUNICTRIS Artist & Admin Uploads';
  public readonly adapterType = 'local_storage_upload';
  public readonly requiresEnvKeys: string[] = [];
  public readonly licensePolicy =
    'Artist-owned or verified distribution rights declared upon upload; authentic codec/quality verified from file headers.';

  isConfigured(): boolean {
    return true;
  }

  verifyLicense(input: {
    licenseUrl?: string | null;
    licenseName?: string | null;
    allowDownloadFlag?: boolean;
    copyrightStatus?: LicenseCheckResult['copyrightStatus'];
  }): LicenseCheckResult {
    return verifyCreativeCommonsOrDirectLicense({
      ...input,
      copyrightStatus: input.copyrightStatus || 'artist_owned',
    });
  }

  async getHealth(): Promise<ProviderHealth> {
    return {
      providerId: this.id,
      name: this.name,
      adapterType: this.adapterType,
      enabled: true,
      configStatus: 'active',
      requiresEnvKeys: this.requiresEnvKeys,
      licensePolicy: this.licensePolicy,
    };
  }

  async search(_query: string): Promise<ProviderTrackResult[]> {
    // Local upload catalog queries directly through the SQLite/PostgreSQL tracks table
    return [];
  }

  async resolveStream(
    _providerTrackId: string,
    _requestedQuality?: QualityTier | 'auto',
  ): Promise<ProviderTrackSource | null> {
    return null;
  }
}

import type { QualityTier } from '../audio/metadataParser.js';

export interface LicenseCheckResult {
  allowedToStream: boolean;
  allowedToDownload: boolean;
  licenseName: string;
  licenseUrl: string | null;
  copyrightStatus:
    | 'artist_owned'
    | 'licensed_catalog'
    | 'verified_cc'
    | 'public_domain'
    | 'pending_review'
    | 'suspended';
  requiresAttribution: boolean;
  reason?: string;
}

export interface ProviderTrackSource {
  qualityTier: QualityTier;
  format: string;
  codec: string;
  bitrateKbps: number | null;
  sampleRateHz: number | null;
  bitDepth: number | null;
  urlOrPath: string;
  fileSizeBytes: number | null;
  mimeType: string;
  verifiedRealLossless: boolean;
}

export interface ProviderTrackResult {
  providerId: string;
  providerTrackId: string;
  title: string;
  artistName: string;
  albumTitle: string | null;
  coverUrl: string | null;
  durationSec: number;
  genre: string;
  language: string;
  releaseYear: number | null;
  license: LicenseCheckResult;
  sources: ProviderTrackSource[];
  externalPageUrl?: string;
}

export interface ProviderHealth {
  providerId: string;
  name: string;
  adapterType: string;
  enabled: boolean;
  configStatus: 'active' | 'needs_configuration' | 'disabled' | 'error';
  requiresEnvKeys: string[];
  licensePolicy: string;
  lastError?: string | null;
}

export interface MusicProviderAdapter {
  readonly id: string;
  readonly name: string;
  readonly adapterType: string;
  readonly requiresEnvKeys: string[];
  readonly licensePolicy: string;

  isConfigured(): boolean;
  getHealth(): Promise<ProviderHealth>;
  verifyLicense(input: {
    licenseUrl?: string | null;
    licenseName?: string | null;
    allowDownloadFlag?: boolean;
    copyrightStatus?: LicenseCheckResult['copyrightStatus'];
  }): LicenseCheckResult;
  search(query: string, limit?: number): Promise<ProviderTrackResult[]>;
  resolveStream(
    providerTrackId: string,
    requestedQuality?: QualityTier | 'auto',
  ): Promise<ProviderTrackSource | null>;
}

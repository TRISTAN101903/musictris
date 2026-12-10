export type QualityTier = 'auto' | 'standard' | 'high' | 'lossless' | 'hi_res';

export interface TrackSource {
  id: string;
  qualityTier: Exclude<QualityTier, 'auto'>;
  format: string;
  codec: string;
  bitrateKbps: number | null;
  sampleRateHz: number | null;
  bitDepth: number | null;
  fileSizeBytes: number | null;
  mimeType: string;
  verifiedRealLossless: boolean;
}

export interface Track {
  id: string;
  title: string;
  artistId: string;
  artistName: string;
  artistCountry: string;
  albumId: string | null;
  albumTitle: string | null;
  coverUrl: string | null;
  durationSec: number;
  genre: string;
  language: string;
  releaseYear: number | null;
  providerId: string;
  providerTrackId: string | null;
  audioFormat: string;
  codec: string;
  bitrateKbps: number | null;
  sampleRateHz: number | null;
  bitDepth: number | null;
  maxQuality: Exclude<QualityTier, 'auto'>;
  licenseName: string;
  licenseUrl: string | null;
  copyrightStatus: string;
  allowStream: boolean;
  allowDownload: boolean;
  lyricsText: string | null;
  lyricsLicensed: boolean;
  isFeatured: boolean;
  isNewRelease: boolean;
  chartRegion: string;
  chartPosition?: number | null;
  previewOnly?: boolean;
  fullDurationSec?: number | null;
  externalUrl?: string | null;
  isrc?: string | null;
  validPlays: number;
  streamEndpoint: string;
  downloadEndpoint: string | null;
  sources: TrackSource[];
  createdAt?: string;
}

export interface Artist {
  id: string;
  name: string;
  slug: string;
  bio?: string;
  country: string;
  avatarUrl: string | null;
  verified: boolean;
  validPlays?: number;
  trackCount?: number;
  followersCount?: number;
  isFollowing?: boolean;
}

export interface Album {
  id: string;
  title: string;
  artistId: string;
  artistName: string;
  coverUrl: string | null;
  releaseYear: number | null;
  genre: string;
  label: string;
  trackCount?: number;
}

export interface MoodHub {
  id: string;
  slug: string;
  title: string;
  description: string;
  coverUrl: string | null;
  accentColor: string;
  sortOrder: number;
  trackCount?: number;
  updatedAt?: string;
}

export interface Playlist {
  id: string;
  userId?: string | null;
  title: string;
  description: string;
  coverUrl: string | null;
  isPublic?: boolean;
  shareSlug: string | null;
  isFeatured?: boolean;
  track_count?: number;
  trackCount?: number;
}

export interface User {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: 'user' | 'artist' | 'moderator' | 'admin';
  preferredQuality: QualityTier;
  avatarUrl: string | null;
}

export interface ProviderSearchResult {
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
  license: {
    allowedToStream: boolean;
    allowedToDownload: boolean;
    licenseName: string;
    licenseUrl: string | null;
    copyrightStatus: string;
  };
  sources: {
    qualityTier: Exclude<QualityTier, 'auto'>;
    format: string;
    codec: string;
    bitrateKbps: number | null;
    sampleRateHz: number | null;
    bitDepth: number | null;
    mimeType: string;
    verifiedRealLossless: boolean;
  }[];
  externalPageUrl?: string;
}

export interface IdentifyMatch {
  trackId: string;
  confidence: number;
  matchedLandmarks: number;
  pitchSimilarity: number;
  offsetSec: number;
  matchMethod: 'spectral_landmarks' | 'melody_contour' | 'hybrid';
  track: Track;
}

export interface OfflineDownloadEntry {
  trackId: string;
  track: Track;
  qualityTier: Exclude<QualityTier, 'auto'>;
  status: 'downloading' | 'paused' | 'completed' | 'error';
  downloadedBytes: number;
  totalBytes: number;
  progress: number;
  mimeType: string;
  cacheKey: string;
  createdAt: string;
  error?: string;
}

-- MUNICTRIS SQLite Schema
-- Founder: NM TRISTAN | Slogan: Every Sound Has a Name.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'artist', 'moderator', 'admin')),
  avatar_url TEXT,
  preferred_quality TEXT NOT NULL DEFAULT 'auto' CHECK (preferred_quality IN ('auto', 'standard', 'high', 'lossless', 'hi_res')),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS artists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  bio TEXT DEFAULT '',
  country TEXT DEFAULT 'Global',
  avatar_url TEXT,
  banner_url TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS albums (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  artist_id TEXT NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  cover_url TEXT,
  release_year INTEGER,
  genre TEXT DEFAULT 'Electronic',
  label TEXT DEFAULT 'Independent',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  adapter_type TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  config_status TEXT NOT NULL DEFAULT 'active',
  requires_env_keys TEXT DEFAULT '[]',
  license_policy TEXT NOT NULL,
  last_checked_at TEXT,
  last_error TEXT
);

CREATE TABLE IF NOT EXISTS tracks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  artist_id TEXT NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  album_id TEXT REFERENCES albums(id) ON DELETE SET NULL,
  cover_url TEXT,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  genre TEXT NOT NULL DEFAULT 'Independent',
  language TEXT NOT NULL DEFAULT 'Instrumental',
  release_year INTEGER,
  provider_id TEXT NOT NULL REFERENCES providers(id),
  provider_track_id TEXT,
  source_url TEXT NOT NULL,
  audio_format TEXT NOT NULL,
  codec TEXT NOT NULL,
  bitrate_kbps INTEGER,
  sample_rate_hz INTEGER,
  bit_depth INTEGER,
  max_quality TEXT NOT NULL DEFAULT 'standard' CHECK (max_quality IN ('standard', 'high', 'lossless', 'hi_res')),
  license_name TEXT NOT NULL,
  license_url TEXT,
  copyright_status TEXT NOT NULL DEFAULT 'verified_cc' CHECK (copyright_status IN ('artist_owned', 'licensed_catalog', 'verified_cc', 'public_domain', 'pending_review', 'suspended')),
  allow_stream INTEGER NOT NULL DEFAULT 1,
  allow_download INTEGER NOT NULL DEFAULT 0,
  lyrics_text TEXT,
  lyrics_licensed INTEGER NOT NULL DEFAULT 0,
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_new_release INTEGER NOT NULL DEFAULT 0,
  chart_region TEXT NOT NULL DEFAULT 'global' CHECK (chart_region IN ('vn', 'global', 'kpop', 'vpop', 'rap_viet')),
  uploaded_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  -- Nhạc thật (Deezer / Apple Music): chỉ phát bản nghe thử, kèm link bài đầy đủ
  external_url TEXT,
  full_duration_sec INTEGER,
  isrc TEXT,
  chart_position INTEGER,
  preview_only INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS track_sources (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  quality_tier TEXT NOT NULL CHECK (quality_tier IN ('standard', 'high', 'lossless', 'hi_res')),
  format TEXT NOT NULL,
  codec TEXT NOT NULL,
  bitrate_kbps INTEGER,
  sample_rate_hz INTEGER,
  bit_depth INTEGER,
  file_path_or_url TEXT NOT NULL,
  file_size_bytes INTEGER,
  mime_type TEXT NOT NULL,
  verified_real_lossless INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS mood_hubs (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  cover_url TEXT,
  accent_color TEXT NOT NULL DEFAULT '#8B5CF6',
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS mood_hub_tracks (
  mood_hub_id TEXT NOT NULL REFERENCES mood_hubs(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (mood_hub_id, track_id)
);

CREATE TABLE IF NOT EXISTS playlists (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  cover_url TEXT,
  is_public INTEGER NOT NULL DEFAULT 1,
  share_slug TEXT UNIQUE,
  is_featured INTEGER NOT NULL DEFAULT 0,
  mood_hub_id TEXT REFERENCES mood_hubs(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS playlist_tracks (
  playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  added_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (playlist_id, track_id)
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, track_id)
);

CREATE TABLE IF NOT EXISTS followed_artists (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  artist_id TEXT NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, artist_id)
);

CREATE TABLE IF NOT EXISTS play_events (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  session_id TEXT NOT NULL,
  played_ms INTEGER NOT NULL DEFAULT 0,
  quality_used TEXT NOT NULL DEFAULT 'standard',
  is_valid_play INTEGER NOT NULL DEFAULT 0,
  country_code TEXT DEFAULT 'VN',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS listening_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  played_at TEXT NOT NULL DEFAULT (datetime('now')),
  progress_sec INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS audio_fingerprints (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL UNIQUE REFERENCES tracks(id) ON DELETE CASCADE,
  landmark_hashes_json TEXT NOT NULL,
  pitch_contour_json TEXT NOT NULL,
  chroma_summary_json TEXT NOT NULL,
  duration_sec REAL NOT NULL,
  sample_rate_hz INTEGER NOT NULL DEFAULT 11025,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS copyright_reports (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  reporter_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reporter_email TEXT NOT NULL,
  reason TEXT NOT NULL,
  evidence_url TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved_removed', 'rejected')),
  resolution_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS stream_errors (
  id TEXT PRIMARY KEY,
  track_id TEXT REFERENCES tracks(id) ON DELETE SET NULL,
  provider_id TEXT REFERENCES providers(id) ON DELETE SET NULL,
  error_code TEXT NOT NULL,
  message TEXT NOT NULL,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details_json TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist_id);
CREATE INDEX IF NOT EXISTS idx_tracks_genre ON tracks(genre);
CREATE INDEX IF NOT EXISTS idx_tracks_provider ON tracks(provider_id);
CREATE INDEX IF NOT EXISTS idx_tracks_chart_region ON tracks(chart_region);
CREATE INDEX IF NOT EXISTS idx_play_events_track_valid ON play_events(track_id, is_valid_play, created_at);
CREATE INDEX IF NOT EXISTS idx_history_user_time ON listening_history(user_id, played_at DESC);

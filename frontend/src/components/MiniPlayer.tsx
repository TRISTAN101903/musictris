import React from 'react';
import { Heart, Loader2, Maximize2, Pause, Play, SkipBack, SkipForward, Volume2, WifiOff } from 'lucide-react';
import { formatDuration } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';

export const MiniPlayer: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    isOfflinePlayback,
    currentTime,
    duration,
    volume,
    activeQualityLabel,
    playbackError,
    togglePlay,
    playNext,
    playPrev,
    setVolume,
    setFullPlayerOpen,
    clearError,
  } = usePlayer();
  const { favoriteIds, toggleFavorite } = useAuth();

  if (!currentTrack) return null;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const isFav = favoriteIds.has(currentTrack.id);

  return (
    <div className="fixed bottom-[68px] left-0 right-0 z-40 md:bottom-0 md:left-64">
      {playbackError && (
        <div className="mx-3 mb-1 flex items-center justify-between rounded-lg border border-rose-500/40 bg-rose-950/90 px-3 py-1.5 text-xs text-rose-200 backdrop-blur">
          <span className="truncate">{playbackError}</span>
          <button onClick={clearError} className="ml-3 font-semibold text-white hover:underline">
            Đóng
          </button>
        </div>
      )}

      <div className="glass-panel relative mx-2 mb-1.5 rounded-2xl border-purple-electric/30 shadow-glow md:mx-4 md:mb-3">
        {/* Progress hairline */}
        <div className="absolute left-3 right-3 top-0 h-[2px] overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full bg-gradient-to-r from-purple-electric via-pink-neon to-cyan-prism transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-4">
          {/* Left: Cover & Track Info (tap to expand Full Player) */}
          <div
            onClick={() => setFullPlayerOpen(true)}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
          >
            <img
              src={currentTrack.coverUrl || '/covers/hub-indie.svg'}
              alt={currentTrack.title}
              className={`h-11 w-11 shrink-0 rounded-xl object-cover border border-white/15 ${
                isPlaying ? 'ring-2 ring-purple-electric/60' : ''
              }`}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = '/covers/hub-indie.svg';
              }}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-bold text-white">{currentTrack.title}</span>
                {isOfflinePlayback && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-300">
                    <WifiOff className="h-2.5 w-2.5" /> OFFLINE
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="truncate">{currentTrack.artistName}</span>
                <span className="hidden sm:inline font-mono text-[10px] text-purple-300">
                  • {activeQualityLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Center Controls */}
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              onClick={() => void toggleFavorite(currentTrack)}
              className={`rounded-full p-2 transition hover:bg-white/10 ${
                isFav ? 'text-pink-neon' : 'text-slate-400'
              }`}
              aria-label="Favorite"
            >
              <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
            </button>
            <button
              onClick={() => void playPrev()}
              className="rounded-full p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
              aria-label="Previous"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              onClick={() => void togglePlay()}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-tr from-purple-electric via-pink-neon to-cyan-prism text-white shadow-glow transition active:scale-95"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isBuffering ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 translate-x-0.5 fill-current" />
              )}
            </button>
            <button
              onClick={() => void playNext()}
              className="rounded-full p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
              aria-label="Next"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          </div>

          {/* Right: Time, Volume, Expand */}
          <div className="hidden items-center gap-3 md:flex">
            <span className="font-mono text-[11px] text-slate-400">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
            <div className="flex items-center gap-1.5">
              <Volume2 className="h-4 w-4 text-slate-400" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="h-1 w-20 cursor-pointer accent-purple-electric"
                aria-label="Volume"
              />
            </div>
            <button
              onClick={() => setFullPlayerOpen(true)}
              className="rounded-lg p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
              title="Mở Full Player"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

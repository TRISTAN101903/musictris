import React from 'react';
import { Download, Flag, Heart, ListPlus, Pause, Play, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatDuration } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import type { Track } from '../types/music';
import { QualityBadge } from './QualityBadge';

export const TrackRow: React.FC<{
  track: Track;
  rank?: number;
  queue?: Track[];
  index?: number;
  onAddToPlaylist?: (track: Track) => void;
  onDownload?: (track: Track) => void;
  onReport?: (track: Track) => void;
}> = ({ track, rank, queue, index, onAddToPlaylist, onDownload, onReport }) => {
  const { currentTrack, isPlaying, playTrack, togglePlay, addToQueue } = usePlayer();
  const { favoriteIds, toggleFavorite } = useAuth();
  const isCurrent = currentTrack?.id === track.id;
  const isFav = favoriteIds.has(track.id);

  return (
    <div
      className={`group flex items-center gap-3 rounded-xl border px-3 py-2.5 transition ${
        isCurrent
          ? 'border-purple-electric/50 bg-purple-electric/10'
          : 'border-white/5 bg-obsidian/70 hover:border-white/15 hover:bg-surface/80'
      }`}
    >
      {typeof rank === 'number' && (
        <div
          className={`w-6 shrink-0 text-center font-mono text-sm font-bold ${
            rank === 1
              ? 'text-cyan-300'
              : rank === 2
              ? 'text-pink-neon'
              : rank === 3
              ? 'text-purple-300'
              : 'text-slate-500'
          }`}
        >
          {rank}
        </div>
      )}

      <button
        onClick={() => (isCurrent ? void togglePlay() : void playTrack(track, queue, index))}
        className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surface"
      >
        <img
          src={track.coverUrl || '/covers/hub-indie.svg'}
          alt={track.title}
          loading="lazy"
          className="h-full w-full object-cover"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = '/covers/hub-indie.svg';
          }}
        />
        <div
          className={`absolute inset-0 flex items-center justify-center bg-black/55 transition-opacity ${
            isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          {isCurrent && isPlaying ? (
            <Pause className="h-4 w-4 text-cyan-300 fill-current" />
          ) : (
            <Play className="h-4 w-4 text-white fill-current translate-x-0.5" />
          )}
        </div>
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`truncate text-sm font-semibold ${isCurrent ? 'text-cyan-300' : 'text-white'}`}>
            {track.title}
          </span>
          <span className="hidden sm:inline-flex">
            <QualityBadge track={track} />
          </span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
          <Link to={`/artist/${track.artistId}`} className="truncate hover:text-white">
            {track.artistName}
          </Link>
          <span>•</span>
          <span className="truncate">{track.genre}</span>
          <span className="hidden md:inline-flex items-center gap-1 text-[10px] text-emerald-400/90">
            <ShieldCheck className="h-3 w-3" /> {track.licenseName}
          </span>
          <span className="hidden lg:inline font-mono text-[10px] text-slate-500">
            {track.validPlays} lượt nghe hợp lệ
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2">
        <span className="hidden sm:block font-mono text-xs text-slate-400 mr-1">
          {formatDuration(track.durationSec)}
        </span>
        <button
          onClick={() => void toggleFavorite(track)}
          className={`rounded-lg p-1.5 transition hover:bg-white/10 ${
            isFav ? 'text-pink-neon' : 'text-slate-400'
          }`}
          title="Yêu thích"
        >
          <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
        </button>
        <button
          onClick={() => addToQueue(track)}
          className="hidden sm:block rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          title="Thêm vào hàng chờ"
        >
          <ListPlus className="h-4 w-4" />
        </button>
        {onAddToPlaylist && (
          <button
            onClick={() => onAddToPlaylist(track)}
            className="rounded-lg p-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
            title="Thêm vào Playlist"
          >
            +PL
          </button>
        )}
        {onDownload && track.allowDownload && (
          <button
            onClick={() => onDownload(track)}
            className="rounded-lg p-1.5 text-cyan-300 transition hover:bg-cyan-500/15"
            title="Tải nghe Offline"
          >
            <Download className="h-4 w-4" />
          </button>
        )}
        {onReport && (
          <button
            onClick={() => onReport(track)}
            className="hidden md:block rounded-lg p-1.5 text-slate-500 transition hover:bg-white/10 hover:text-rose-400"
            title="Báo cáo bản quyền"
          >
            <Flag className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

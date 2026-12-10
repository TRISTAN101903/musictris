import React from 'react';
import { Download, Flag, Heart, ListPlus, Pause, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { displayDuration } from '../api/client';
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
      className={`group flex w-full min-w-0 items-center gap-3 rounded-lg px-2.5 py-2 transition ${
        isCurrent ? 'bg-white/10' : 'hover:bg-white/5'
      }`}
    >
      {typeof rank === 'number' && (
        <div
          className={`w-6 shrink-0 text-center text-sm font-bold tabular-nums ${
            rank <= 3 ? 'text-white' : 'text-zinc-500'
          }`}
        >
          {rank}
        </div>
      )}

      <button
        onClick={() => (isCurrent ? void togglePlay() : void playTrack(track, queue, index))}
        className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-surface"
      >
        <img
          src={track.coverUrl || '/covers/placeholder.svg'}
          alt={track.title}
          loading="lazy"
          className="h-full w-full object-cover"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = '/covers/placeholder.svg';
          }}
        />
        <div
          className={`absolute inset-0 flex items-center justify-center bg-black/55 transition-opacity ${
            isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          {isCurrent && isPlaying ? (
            <Pause className="h-4 w-4 fill-current text-white" />
          ) : (
            <Play className="h-4 w-4 text-white fill-current translate-x-0.5" />
          )}
        </div>
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`truncate text-sm font-semibold ${isCurrent ? 'text-purple-electric' : 'text-white'}`}>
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
          {track.albumTitle && (
            <>
              <span className="hidden md:inline">•</span>
              <span className="hidden truncate md:inline">{track.albumTitle}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2">
        <span className="mr-1 hidden text-xs tabular-nums text-slate-400 sm:block">
          {displayDuration(track)}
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
            className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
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

import React from 'react';
import { motion } from 'framer-motion';
import { Heart, Pause, Play, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatDuration } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import type { Track } from '../types/music';
import { QualityBadge } from './QualityBadge';

export const TrackCard: React.FC<{
  track: Track;
  queue?: Track[];
  index?: number;
  onAddToPlaylist?: (track: Track) => void;
}> = ({ track, queue, index, onAddToPlaylist }) => {
  const { currentTrack, isPlaying, playTrack, togglePlay } = usePlayer();
  const { favoriteIds, toggleFavorite } = useAuth();
  const isCurrent = currentTrack?.id === track.id;
  const isFav = favoriteIds.has(track.id);

  const handlePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isCurrent) void togglePlay();
    else void playTrack(track, queue, index);
  };

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ duration: 0.18 }}
      className="group relative flex w-[178px] shrink-0 snap-start flex-col rounded-2xl border border-white/10 bg-obsidian/90 p-3 transition-colors hover:border-purple-electric/50 hover:bg-surface/90 sm:w-auto"
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-surface">
        <img
          src={track.coverUrl || '/covers/hub-indie.svg'}
          alt={track.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = '/covers/hub-indie.svg';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent opacity-80" />
        <div className="absolute left-2 top-2">
          <QualityBadge track={track} />
        </div>
        <button
          onClick={handlePlay}
          aria-label={isCurrent && isPlaying ? 'Pause' : 'Play'}
          className="absolute bottom-2.5 right-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-tr from-purple-electric via-pink-neon to-cyan-prism text-white shadow-glow transition-transform active:scale-95"
        >
          {isCurrent && isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 translate-x-0.5 fill-current" />}
        </button>
      </div>

      <div className="mt-3 flex flex-1 flex-col justify-between gap-1">
        <div>
          <h4 className="truncate text-sm font-bold text-white" title={track.title}>
            {track.title}
          </h4>
          <Link
            to={`/artist/${track.artistId}`}
            className="mt-0.5 block truncate text-xs text-slate-400 hover:text-cyan-300"
          >
            {track.artistName}
          </Link>
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
          <span className="font-mono">{formatDuration(track.durationSec)}</span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => void toggleFavorite(track)}
              className={`rounded-full p-1 transition hover:bg-white/10 ${
                isFav ? 'text-pink-neon' : 'text-slate-400'
              }`}
              title="Yêu thích"
            >
              <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
            </button>
            {onAddToPlaylist && (
              <button
                onClick={() => onAddToPlaylist(track)}
                className="rounded-full p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                title="Thêm vào playlist"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

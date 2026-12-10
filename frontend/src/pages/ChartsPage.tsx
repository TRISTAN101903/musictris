import React, { useEffect, useState } from 'react';
import { Clock, Flame, Info, Play, UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { CopyrightReportModal } from '../components/CopyrightReportModal';
import { PlaylistPickerModal } from '../components/PlaylistPickerModal';
import { TrackRow } from '../components/TrackRow';
import { usePlayer } from '../context/PlayerContext';
import type { Artist, Track } from '../types/music';

const CHART_TABS = [
  { id: 'top_50_vn', label: 'Top 50 Việt Nam' },
  { id: 'top_100_global', label: 'Top 100 Quốc tế' },
  { id: 'top_rap_viet', label: 'Top Rap Việt' },
  { id: 'top_vpop', label: 'Top V-Pop' },
  { id: 'top_kpop', label: 'Top K-Pop' },
  { id: 'trending', label: 'Trending Songs' },
  { id: 'rising_artists', label: 'Rising Artists' },
];

export const ChartsPage: React.FC = () => {
  const [activeChart, setActiveChart] = useState('top_50_vn');
  const [title, setTitle] = useState('');
  const [source, setSource] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [reportTrack, setReportTrack] = useState<Track | null>(null);

  const { playTrack } = usePlayer();

  useEffect(() => {
    apiRequest<{
      title: string;
      source: string;
      updatedAt: string;
      tracks: Track[];
      artists: Artist[];
    }>(`/charts?type=${activeChart}`).then((res) => {
      setTitle(res.title);
      setSource(res.source);
      setUpdatedAt(res.updatedAt);
      setTracks(res.tracks);
      setArtists(res.artists);
    });
  }, [activeChart]);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-white/10 bg-obsidian/90 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-pink-neon">
              <Flame className="h-4 w-4" /> MUNICTRIS CHARTS
            </div>
            <h1 className="mt-1 font-display text-3xl font-extrabold text-white">{title || 'Bảng Xếp Hạng'}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1 text-cyan-300">
                <Info className="h-3.5 w-3.5" /> {source}
              </span>
              {updatedAt && (
                <span className="inline-flex items-center gap-1 font-mono">
                  <Clock className="h-3.5 w-3.5" /> {new Date(updatedAt).toLocaleString('vi-VN')}
                </span>
              )}
            </div>
          </div>

          {tracks[0] && (
            <button
              onClick={() => void playTrack(tracks[0], tracks, 0)}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-electric to-pink-neon px-5 py-2.5 text-sm font-bold text-white shadow-glow"
            >
              <Play className="h-4 w-4 fill-current" /> Phát BXH
            </button>
          )}
        </div>

        <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto pb-1">
          {CHART_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveChart(t.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                activeChart === t.id
                  ? 'bg-gradient-to-r from-purple-electric to-cyan-prism text-white'
                  : 'border border-white/10 bg-amoled text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {activeChart === 'rising_artists' ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {artists.map((a, idx) => (
            <Link
              key={a.id}
              to={`/artist/${a.id}`}
              className="flex items-center gap-4 rounded-2xl border border-white/10 bg-obsidian p-4 hover:border-purple-electric/50"
            >
              <span className="font-mono text-lg font-extrabold text-cyan-300 w-6">#{idx + 1}</span>
              <img
                src={a.avatarUrl || '/covers/hub-indie.svg'}
                alt={a.name}
                className="h-14 w-14 rounded-full object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-bold text-white">{a.name}</span>
                  {a.verified && <UserCheck className="h-4 w-4 text-cyan-300" />}
                </div>
                <div className="mt-0.5 font-mono text-xs text-slate-400">
                  {a.validPlays ?? 0} lượt nghe hợp lệ · {a.trackCount ?? 0} tracks
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="space-y-2.5">
          {tracks.map((tr, idx) => (
            <TrackRow
              key={tr.id}
              track={tr}
              rank={idx + 1}
              queue={tracks}
              index={idx}
              onAddToPlaylist={setPickerTrack}
              onReport={setReportTrack}
            />
          ))}
        </div>
      )}

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
      <CopyrightReportModal track={reportTrack} onClose={() => setReportTrack(null)} />
    </div>
  );
};

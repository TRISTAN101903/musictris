import React, { useEffect, useState } from 'react';
import { Clock, Info, Play, UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { CopyrightReportModal } from '../components/CopyrightReportModal';
import { PlaylistPickerModal } from '../components/PlaylistPickerModal';
import { TrackRow } from '../components/TrackRow';
import { usePlayer } from '../context/PlayerContext';
import type { Artist, Track } from '../types/music';

const CHART_TABS = [
  { id: 'top_50_vn', label: 'Việt Nam' },
  { id: 'top_100_global', label: 'Quốc tế' },
  { id: 'top_rap_viet', label: 'Rap Việt' },
  { id: 'top_vpop', label: 'V-Pop' },
  { id: 'top_kpop', label: 'K-Pop' },
  { id: 'trending', label: 'Nghe nhiều' },
  { id: 'rising_artists', label: 'Nghệ sĩ nổi lên' },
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
      <div className="rounded-2xl bg-obsidian p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white">{title || 'Bảng Xếp Hạng'}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Info className="h-3.5 w-3.5" /> {source}
              </span>
              {updatedAt && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" /> {new Date(updatedAt).toLocaleString('vi-VN')}
                </span>
              )}
            </div>
          </div>

          {tracks[0] && (
            <button
              onClick={() => void playTrack(tracks[0], tracks, 0)}
              className="inline-flex items-center gap-2 rounded-full bg-white hover:bg-zinc-200 px-5 py-2.5 text-sm font-bold text-zinc-950"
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
                  ? 'bg-white hover:bg-zinc-200 text-zinc-950'
                  : 'bg-white/10 text-zinc-300 hover:bg-white/15 hover:text-white'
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
              className="flex items-center gap-4 rounded-xl bg-obsidian p-4 transition hover:bg-surface"
            >
              <span className="w-7 text-lg font-extrabold text-zinc-500">#{idx + 1}</span>
              <img
                src={a.avatarUrl || '/covers/placeholder.svg'}
                alt={a.name}
                className="h-14 w-14 rounded-full object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-bold text-white">{a.name}</span>
                  {a.verified && <UserCheck className="h-4 w-4 text-zinc-400" />}
                </div>
                <div className="mt-0.5 font-mono text-xs text-slate-400">
                  {a.validPlays ?? 0} lượt nghe hợp lệ · {a.trackCount ?? 0} tracks
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-4 lg:grid-cols-2">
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

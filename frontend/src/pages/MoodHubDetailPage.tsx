import React, { useEffect, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { CopyrightReportModal } from '../components/CopyrightReportModal';
import { PlaylistPickerModal } from '../components/PlaylistPickerModal';
import { TrackRow } from '../components/TrackRow';
import { usePlayer } from '../context/PlayerContext';
import type { Artist, MoodHub, Playlist, Track } from '../types/music';

export const MoodHubDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [hub, setHub] = useState<MoodHub | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [reportTrack, setReportTrack] = useState<Track | null>(null);
  const { playTrack } = usePlayer();

  useEffect(() => {
    if (!slug) return;
    apiRequest<{
      moodHub: MoodHub;
      tracks: Track[];
      artists: Artist[];
      playlists: Playlist[];
    }>(`/mood-hubs/${slug}`).then((res) => {
      setHub(res.moodHub);
      setTracks(res.tracks);
      setArtists(res.artists);
      setPlaylists(res.playlists);
    });
  }, [slug]);

  if (!hub) return <div className="py-12 text-center text-sm text-slate-400">Đang tải Mood Hub...</div>;

  return (
    <div className="space-y-8">
      <Link to="/moods" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Tất cả Mood Hubs
      </Link>

      <div className="flex flex-col gap-6 rounded-3xl border border-white/10 bg-obsidian/90 p-6 sm:flex-row sm:items-center">
        <img
          src={hub.coverUrl || `/covers/hub-${hub.slug}.svg`}
          alt={hub.title}
          className="h-44 w-44 shrink-0 rounded-2xl object-cover border border-white/15 shadow-glow"
        />
        <div className="space-y-3">
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-300">
            MUNICTRIS MOOD HUB
          </span>
          <h1 className="font-display text-3xl font-extrabold text-white sm:text-4xl">{hub.title}</h1>
          <p className="max-w-xl text-sm text-slate-300">{hub.description}</p>
          {tracks[0] && (
            <button
              onClick={() => void playTrack(tracks[0], tracks, 0)}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-electric to-pink-neon px-5 py-2.5 text-sm font-bold text-white shadow-glow"
            >
              <Play className="h-4 w-4 fill-current" /> Phát toàn bộ Hub ({tracks.length} bài)
            </button>
          )}
        </div>
      </div>

      <section>
        <h2 className="mb-3 font-display text-lg font-bold text-white">Bài hát trong {hub.title}</h2>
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
      </section>

      {artists.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-lg font-bold text-white">Nghệ sĩ liên quan</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {artists.map((a) => (
              <Link
                key={a.id}
                to={`/artist/${a.id}`}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-obsidian p-3 hover:border-purple-electric/40"
              >
                <img
                  src={a.avatarUrl || '/covers/hub-indie.svg'}
                  alt={a.name}
                  className="h-11 w-11 rounded-full object-cover"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-white">{a.name}</div>
                  <div className="text-xs text-slate-400">{a.country}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {playlists.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-lg font-bold text-white">Playlist gợi ý</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {playlists.map((pl) => (
              <Link
                key={pl.id}
                to={`/playlist/${pl.shareSlug || pl.id}`}
                className="rounded-2xl border border-white/10 bg-obsidian p-3 hover:border-pink-neon/50"
              >
                <img src={pl.coverUrl || '/covers/hub-edm.svg'} alt={pl.title} className="aspect-[16/10] w-full rounded-xl object-cover" />
                <div className="mt-2 font-bold text-sm text-white">{pl.title}</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
      <CopyrightReportModal track={reportTrack} onClose={() => setReportTrack(null)} />
    </div>
  );
};

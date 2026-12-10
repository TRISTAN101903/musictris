import React, { useEffect, useState } from 'react';
import { Play, Share2, UserCheck, UserPlus } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { TrackRow } from '../components/TrackRow';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import type { Album, Artist, Playlist, Track } from '../types/music';

export const ArtistDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [artist, setArtist] = useState<Artist | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const { followingArtistIds, toggleFollowArtist } = useAuth();
  const { playTrack } = usePlayer();

  useEffect(() => {
    if (!id) return;
    apiRequest<{ artist: Artist; tracks: Track[]; albums: Album[] }>(`/artists/${id}`).then((res) => {
      setArtist(res.artist);
      setTracks(res.tracks);
      setAlbums(res.albums);
    });
  }, [id]);

  if (!artist) return <div className="py-12 text-center text-sm text-slate-400">Đang tải nghệ sĩ...</div>;

  const isFollowing = followingArtistIds.has(artist.id) || artist.isFollowing;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-6 rounded-3xl border border-white/10 bg-obsidian/90 p-6 sm:flex-row sm:items-center">
        <img
          src={artist.avatarUrl || '/covers/hub-indie.svg'}
          alt={artist.name}
          className="h-36 w-36 rounded-full border-2 border-purple-electric/60 object-cover shadow-glow"
        />
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-3xl font-extrabold text-white">{artist.name}</h1>
            {artist.verified && <UserCheck className="h-5 w-5 text-cyan-300" />}
          </div>
          <p className="max-w-xl text-sm text-slate-300">{artist.bio || 'Independent Creator'}</p>
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-slate-400">
            <span>{artist.country}</span>
            <span>·</span>
            <span>{artist.validPlays ?? 0} lượt nghe hợp lệ</span>
            <span>·</span>
            <span>{artist.followersCount ?? 0} người theo dõi</span>
          </div>
          <div className="flex flex-wrap gap-3 pt-1">
            {tracks[0] && (
              <button
                onClick={() => void playTrack(tracks[0], tracks, 0)}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-electric to-pink-neon px-5 py-2 text-xs font-bold text-white"
              >
                <Play className="h-4 w-4 fill-current" /> Phát nhạc
              </button>
            )}
            <button
              onClick={() => void toggleFollowArtist(artist.id)}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-2 text-xs font-bold text-white hover:bg-white/10"
            >
              <UserPlus className="h-4 w-4 text-cyan-300" />
              {isFollowing ? 'Đang theo dõi' : 'Theo dõi'}
            </button>
          </div>
        </div>
      </div>

      <section className="space-y-2.5">
        <h2 className="font-display text-lg font-bold text-white">Danh sách phát hành</h2>
        {tracks.map((tr, i) => (
          <TrackRow key={tr.id} track={tr} rank={i + 1} queue={tracks} index={i} />
        ))}
      </section>

      {albums.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-lg font-bold text-white">Albums</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {albums.map((al) => (
              <Link key={al.id} to={`/album/${al.id}`} className="rounded-2xl border border-white/10 bg-obsidian p-3">
                <img src={al.coverUrl || '/covers/hub-indie.svg'} alt={al.title} className="aspect-square w-full rounded-xl object-cover" />
                <div className="mt-2 truncate font-bold text-sm text-white">{al.title}</div>
                <div className="text-xs text-slate-400">{al.releaseYear}</div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export const AlbumDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [album, setAlbum] = useState<Album | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const { playTrack } = usePlayer();

  useEffect(() => {
    if (!id) return;
    apiRequest<{ album: Album; tracks: Track[] }>(`/albums/${id}`).then((res) => {
      setAlbum(res.album);
      setTracks(res.tracks);
    });
  }, [id]);

  if (!album) return <div className="py-12 text-center text-sm text-slate-400">Đang tải Album...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-6 rounded-3xl border border-white/10 bg-obsidian/90 p-6 sm:flex-row sm:items-center">
        <img
          src={album.coverUrl || '/covers/hub-indie.svg'}
          alt={album.title}
          className="h-44 w-44 rounded-2xl object-cover border border-white/15"
        />
        <div className="space-y-2">
          <span className="font-mono text-xs text-cyan-300">ALBUM · {album.label}</span>
          <h1 className="font-display text-3xl font-extrabold text-white">{album.title}</h1>
          <Link to={`/artist/${album.artistId}`} className="block text-sm font-semibold text-purple-300 hover:underline">
            {album.artistName}
          </Link>
          <p className="text-xs text-slate-400">
            {album.genre} {album.releaseYear ? `· ${album.releaseYear}` : ''} · {tracks.length} tracks
          </p>
          {tracks[0] && (
            <button
              onClick={() => void playTrack(tracks[0], tracks, 0)}
              className="mt-2 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-electric to-pink-neon px-5 py-2.5 text-xs font-bold text-white"
            >
              <Play className="h-4 w-4 fill-current" /> Phát Album
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2.5">
        {tracks.map((tr, i) => (
          <TrackRow key={tr.id} track={tr} rank={i + 1} queue={tracks} index={i} />
        ))}
      </div>
    </div>
  );
};

export const PlaylistDetailPage: React.FC = () => {
  const { idOrSlug } = useParams<{ idOrSlug: string }>();
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [copied, setCopied] = useState(false);
  const { playTrack } = usePlayer();

  useEffect(() => {
    if (!idOrSlug) return;
    apiRequest<{ playlist: Playlist; tracks: Track[] }>(`/playlists/${idOrSlug}`).then((res) => {
      setPlaylist(res.playlist);
      setTracks(res.tracks);
    });
  }, [idOrSlug]);

  if (!playlist) return <div className="py-12 text-center text-sm text-slate-400">Đang tải Playlist...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-6 rounded-3xl border border-white/10 bg-obsidian/90 p-6 sm:flex-row sm:items-center">
        <img
          src={playlist.coverUrl || '/covers/hub-edm.svg'}
          alt={playlist.title}
          className="h-44 w-44 rounded-2xl object-cover border border-white/15"
        />
        <div className="space-y-2">
          <span className="font-mono text-xs text-pink-neon">MUNICTRIS PLAYLIST</span>
          <h1 className="font-display text-3xl font-extrabold text-white">{playlist.title}</h1>
          <p className="max-w-xl text-sm text-slate-300">{playlist.description}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            {tracks[0] && (
              <button
                onClick={() => void playTrack(tracks[0], tracks, 0)}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-electric to-pink-neon px-5 py-2.5 text-xs font-bold text-white"
              >
                <Play className="h-4 w-4 fill-current" /> Phát Playlist ({tracks.length})
              </button>
            )}
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(window.location.href);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white"
            >
              <Share2 className="h-4 w-4 text-cyan-300" />
              {copied ? 'Đã sao chép liên kết!' : 'Chia sẻ'}
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        {tracks.map((tr, i) => (
          <TrackRow key={tr.id} track={tr} rank={i + 1} queue={tracks} index={i} />
        ))}
      </div>
    </div>
  );
};

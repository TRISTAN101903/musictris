import React, { useEffect, useState } from 'react';
import {
  Heart,
  History,
  ListMusic,
  LogIn,
  Plus,
  Settings,
  Share2,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest, qualityLabel } from '../api/client';
import { TrackRow } from '../components/TrackRow';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import type { Artist, Playlist, QualityTier, Track } from '../types/music';

export const LibraryPage: React.FC = () => {
  const { user, openAuthModal, updateSettings, toggleFollowArtist } = useAuth();
  const { recentTracks, setQualityPreference } = usePlayer();
  const [tab, setTab] = useState<'favorites' | 'history' | 'playlists' | 'following' | 'settings'>(
    'favorites',
  );
  const [favorites, setFavorites] = useState<Track[]>([]);
  const [history, setHistory] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [following, setFollowing] = useState<Artist[]>([]);
  const [newPlTitle, setNewPlTitle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [prefQuality, setPrefQuality] = useState<QualityTier>('auto');
  const [notice, setNotice] = useState('');

  const loadLibrary = async () => {
    if (!user) return;
    const [favRes, histRes, plRes, folRes] = await Promise.all([
      apiRequest<{ tracks: Track[] }>('/library/favorites'),
      apiRequest<{ history: Track[] }>('/library/history'),
      apiRequest<{ playlists: Playlist[] }>('/playlists?mine=true'),
      apiRequest<{ artists: Artist[] }>('/library/following'),
    ]);
    setFavorites(favRes.tracks);
    setHistory(histRes.history);
    setPlaylists(plRes.playlists);
    setFollowing(folRes.artists);
    setDisplayName(user.displayName);
    setPrefQuality(user.preferredQuality);
  };

  useEffect(() => {
    void loadLibrary();
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-obsidian/90 p-8 text-center">
        <h1 className="font-display text-2xl font-extrabold text-white">Thư viện cá nhân MUNICTRIS</h1>
        <p className="mt-2 text-sm text-slate-400">
          Đăng nhập để đồng bộ Bài hát yêu thích, Playlist cá nhân, Nghệ sĩ theo dõi và Lịch sử nghe trên mọi thiết bị.
        </p>
        <button
          onClick={openAuthModal}
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-white hover:bg-zinc-200 px-6 py-3 text-sm font-bold text-zinc-950"
        >
          <LogIn className="h-4 w-4" /> Đăng nhập / Đăng ký
        </button>
      </div>
    );
  }

  const createPlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlTitle.trim()) return;
    await apiRequest('/playlists', {
      method: 'POST',
      body: JSON.stringify({ title: newPlTitle.trim(), isPublic: true }),
    });
    setNewPlTitle('');
    await loadLibrary();
  };

  const deletePlaylist = async (id: string) => {
    await apiRequest(`/playlists/${id}`, { method: 'DELETE' });
    await loadLibrary();
  };

  const copyShare = async (slug: string | null, id: string) => {
    const link = `${window.location.origin}/playlist/${slug || id}`;
    await navigator.clipboard.writeText(link);
    setNotice('Đã sao chép liên kết chia sẻ playlist!');
    setTimeout(() => setNotice(''), 2200);
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({ displayName, preferredQuality: prefQuality });
    setQualityPreference(prefQuality);
    setNotice('Đã lưu cài đặt tài khoản!');
    setTimeout(() => setNotice(''), 2200);
  };

  const displayHistory = history.length > 0 ? history : recentTracks;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-obsidian/90 p-6">
        <div>
          <span className="font-mono text-xs font-bold uppercase text-cyan-300">
            {user.role.toUpperCase()} ACCOUNT · @{user.username}
          </span>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-white">{user.displayName}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/stats"
            className="rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
          >
            Thống kê nghe nhạc
          </Link>
          <Link
            to="/offline"
            className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
          >
            Mở Trình quản lý Offline
          </Link>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2.5 text-xs font-semibold text-cyan-200">
          {notice}
        </div>
      )}

      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {[
          { id: 'favorites', label: `Yêu thích (${favorites.length})`, icon: Heart },
          { id: 'history', label: `Lịch sử & Gần đây (${displayHistory.length})`, icon: History },
          { id: 'playlists', label: `Playlist (${playlists.length})`, icon: ListMusic },
          { id: 'following', label: `Đang theo dõi (${following.length})`, icon: UserCheck },
          { id: 'settings', label: 'Cài đặt tài khoản', icon: Settings },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id as any)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
              tab === id
                ? 'bg-white hover:bg-zinc-200 text-zinc-950'
                : 'border border-white/10 bg-obsidian text-slate-300'
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {tab === 'favorites' && (
        <div className="space-y-2.5">
          {favorites.map((tr, i) => (
            <TrackRow key={tr.id} track={tr} queue={favorites} index={i} />
          ))}
          {favorites.length === 0 && (
            <p className="rounded-2xl border border-white/10 bg-obsidian p-6 text-center text-sm text-slate-400">
              Bạn chưa yêu thích bài hát nào.
            </p>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-2.5">
          {displayHistory.map((tr, i) => (
            <TrackRow key={`${tr.id}-${i}`} track={tr} queue={displayHistory} index={i} />
          ))}
          {displayHistory.length === 0 && (
            <p className="rounded-2xl border border-white/10 bg-obsidian p-6 text-center text-sm text-slate-400">
              Chưa có lịch sử nghe.
            </p>
          )}
        </div>
      )}

      {tab === 'playlists' && (
        <div className="space-y-4">
          <form onSubmit={createPlaylist} className="flex gap-2">
            <input
              type="text"
              value={newPlTitle}
              onChange={(e) => setNewPlTitle(e.target.value)}
              placeholder="Tạo playlist mới..."
              className="flex-1 rounded-xl border border-white/10 bg-obsidian px-4 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-zinc-200 px-5 py-2.5 text-xs font-bold text-zinc-950"
            >
              <Plus className="h-4 w-4" /> Tạo Playlist
            </button>
          </form>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-obsidian p-4"
              >
                <Link to={`/playlist/${pl.shareSlug || pl.id}`}>
                  <img
                    src={pl.coverUrl || '/covers/placeholder.svg'}
                    alt={pl.title}
                    className="aspect-[16/10] w-full rounded-xl object-cover"
                  />
                  <h3 className="mt-3 font-bold text-white hover:text-cyan-300">{pl.title}</h3>
                  <p className="text-xs text-slate-400">{pl.track_count ?? 0} bài hát</p>
                </Link>
                <div className="mt-3 flex items-center justify-end gap-2 border-t border-white/10 pt-2">
                  <button
                    onClick={() => void copyShare(pl.shareSlug, pl.id)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-cyan-300 hover:bg-white/10"
                  >
                    <Share2 className="h-3.5 w-3.5" /> Chia sẻ
                  </button>
                  <button
                    onClick={() => void deletePlaylist(pl.id)}
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'following' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {following.map((a) => (
            <div
              key={a.id}
              className="flex items-center justify-between rounded-2xl border border-white/10 bg-obsidian p-4"
            >
              <Link to={`/artist/${a.id}`} className="flex items-center gap-3 min-w-0">
                <img
                  src={a.avatarUrl || '/covers/placeholder.svg'}
                  alt={a.name}
                  className="h-12 w-12 rounded-full object-cover"
                />
                <div className="min-w-0">
                  <div className="truncate font-bold text-white">{a.name}</div>
                  <div className="text-xs text-slate-400">{a.country}</div>
                </div>
              </Link>
              <button
                onClick={async () => {
                  await toggleFollowArtist(a.id);
                  await loadLibrary();
                }}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
              >
                Bỏ theo dõi
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'settings' && (
        <form
          onSubmit={saveSettings}
          className="max-w-lg space-y-4 rounded-2xl border border-white/10 bg-obsidian p-6"
        >
          <div>
            <label className="text-xs font-semibold text-slate-300">Tên hiển thị</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Chất lượng phát mặc định</label>
            <select
              value={prefQuality}
              onChange={(e) => setPrefQuality(e.target.value as QualityTier)}
              className="mt-1 w-full rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-purple-electric"
            >
              {(['auto', 'standard', 'high', 'lossless', 'hi_res'] as QualityTier[]).map((q) => (
                <option key={q} value={q}>
                  {qualityLabel(q)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-white hover:bg-zinc-200 px-5 py-2.5 text-xs font-bold text-zinc-950"
          >
            Lưu thay đổi
          </button>
        </form>
      )}
    </div>
  );
};

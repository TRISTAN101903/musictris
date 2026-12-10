import React, { useEffect, useState } from 'react';
import { ListPlus, Plus, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { Playlist, Track } from '../types/music';

export const PlaylistPickerModal: React.FC<{
  track: Track | null;
  onClose: () => void;
}> = ({ track, onClose }) => {
  const { user, openAuthModal } = useAuth();
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!track || !user) return;
    apiRequest<{ playlists: Playlist[] }>('/playlists?mine=true')
      .then((res) => setPlaylists(res.playlists))
      .catch(() => {});
  }, [track, user]);

  if (!track) return null;

  if (!user) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur">
        <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-obsidian p-6 text-center">
          <p className="text-sm text-slate-200">Bạn cần đăng nhập để thêm bài hát vào Playlist.</p>
          <div className="mt-4 flex justify-center gap-3">
            <button onClick={onClose} className="rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold">
              Đóng
            </button>
            <button
              onClick={() => {
                onClose();
                openAuthModal();
              }}
              className="rounded-xl bg-purple-electric px-4 py-2 text-xs font-bold text-white"
            >
              Đăng nhập
            </button>
          </div>
        </div>
      </div>
    );
  }

  const addTo = async (plId: string) => {
    await apiRequest(`/playlists/${plId}/tracks`, {
      method: 'POST',
      body: JSON.stringify({ trackId: track.id }),
    });
    setStatus('Đã thêm vào playlist!');
    setTimeout(onClose, 700);
  };

  const createAndAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const res = await apiRequest<{ playlist: Playlist }>('/playlists', {
      method: 'POST',
      body: JSON.stringify({ title: newTitle.trim(), isPublic: true }),
    });
    await addTo(res.playlist.id);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur">
      <div className="relative w-full max-w-md rounded-3xl border border-white/15 bg-obsidian p-5 shadow-2xl">
        <button onClick={onClose} className="absolute right-4 top-4 text-slate-400 hover:text-white">
          <X className="h-5 w-5" />
        </button>
        <h3 className="font-display text-lg font-bold text-white">Thêm vào Playlist</h3>
        <p className="mt-0.5 truncate text-xs text-slate-400">
          {track.title} — {track.artistName}
        </p>

        <div className="mt-4 max-h-56 space-y-2 overflow-y-auto">
          {playlists.map((pl) => (
            <button
              key={pl.id}
              onClick={() => void addTo(pl.id)}
              className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-left text-sm hover:border-purple-electric/50"
            >
              <span className="font-semibold text-white">{pl.title}</span>
              <ListPlus className="h-4 w-4 text-purple-300" />
            </button>
          ))}
          {playlists.length === 0 && (
            <p className="py-3 text-center text-xs text-slate-500">Bạn chưa có playlist nào.</p>
          )}
        </div>

        <form onSubmit={createAndAdd} className="mt-4 flex gap-2">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Tên playlist mới..."
            className="flex-1 rounded-xl border border-white/10 bg-amoled px-3 py-2 text-sm text-white outline-none focus:border-purple-electric"
          />
          <button
            type="submit"
            className="flex items-center gap-1 rounded-xl bg-gradient-to-r from-purple-electric to-pink-neon px-4 py-2 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" /> Tạo
          </button>
        </form>

        {status && <p className="mt-3 text-center text-xs font-semibold text-cyan-300">{status}</p>}
      </div>
    </div>
  );
};

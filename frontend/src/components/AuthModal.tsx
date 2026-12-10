import React, { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const AuthModal: React.FC = () => {
  const { authModalOpen, closeAuthModal, login, register, bootstrapAdmin, hasAdmin } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'bootstrap'>('login');
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [accountType, setAccountType] = useState<'user' | 'artist'>('user');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(emailOrUsername, password);
      } else if (mode === 'register') {
        await register({ email, username, displayName, password, accountType });
      } else {
        await bootstrapAdmin({ email, username, displayName: displayName || 'NM TRISTAN', password });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-md rounded-3xl border border-white/15 bg-obsidian p-6 shadow-2xl">
        <button
          onClick={closeAuthModal}
          className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 className="font-display text-2xl font-extrabold text-white">
          {mode === 'login'
            ? 'Đăng nhập MUNICTRIS'
            : mode === 'register'
            ? 'Tạo tài khoản mới'
            : 'Khởi tạo Admin Founder'}
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Đồng bộ Playlist, Yêu thích, Lịch sử nghe và quản lý kho nhạc của bạn.
        </p>

        <div className="mt-4 flex gap-2 rounded-xl bg-amoled p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex-1 rounded-lg py-2 ${
              mode === 'login' ? 'bg-purple-electric text-white' : 'text-slate-400'
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`flex-1 rounded-lg py-2 ${
              mode === 'register' ? 'bg-purple-electric text-white' : 'text-slate-400'
            }`}
          >
            Đăng ký
          </button>
          {!hasAdmin && (
            <button
              type="button"
              onClick={() => setMode('bootstrap')}
              className={`flex-1 rounded-lg py-2 ${
                mode === 'bootstrap' ? 'bg-cyan-600 text-white' : 'text-cyan-300'
              }`}
            >
              Setup Admin
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {mode === 'login' ? (
            <div>
              <label className="text-xs font-semibold text-slate-300">Email hoặc Username</label>
              <input
                type="text"
                required
                value={emailOrUsername}
                onChange={(e) => setEmailOrUsername(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
                placeholder="you@munictris.com"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="text-xs font-semibold text-slate-300">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
                  placeholder="founder@munictris.com"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300">Username</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
                    placeholder="nmtristan"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-300">Tên hiển thị</label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
                    placeholder="NM TRISTAN"
                  />
                </div>
              </div>
              {mode === 'register' && (
                <div>
                  <label className="text-xs font-semibold text-slate-300">Loại tài khoản</label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as 'user' | 'artist')}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
                  >
                    <option value="user">Người nghe nhạc (Listener)</option>
                    <option value="artist">Nghệ sĩ độc lập (Artist Upload)</option>
                  </select>
                </div>
              )}
            </>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-300">Mật khẩu (tối thiểu 8 ký tự)</label>
            <input
              type="password"
              required
              minLength={mode === 'login' ? 1 : 8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
              placeholder="••••••••"
            />
          </div>

          {mode === 'bootstrap' && (
            <div className="flex items-start gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-2.5 text-[11px] text-cyan-200">
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Chế độ khởi tạo Admin đầu tiên chỉ hoạt động một lần khi hệ thống chưa có tài khoản Admin nào.
              </span>
            </div>
          )}

          {error && <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-300">{error}</div>}

          <button
            disabled={submitting}
            type="submit"
            className="w-full rounded-xl bg-gradient-to-r from-purple-electric via-pink-neon to-cyan-prism py-3 text-sm font-bold text-white shadow-glow transition hover:opacity-95 disabled:opacity-60"
          >
            {submitting
              ? 'Đang xử lý...'
              : mode === 'login'
              ? 'Đăng nhập'
              : mode === 'register'
              ? 'Đăng ký tài khoản'
              : 'Khởi tạo Admin'}
          </button>
        </form>
      </div>
    </div>
  );
};

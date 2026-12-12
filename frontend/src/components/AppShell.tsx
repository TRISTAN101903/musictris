import React, { useState } from 'react';
import {
  AudioLines,
  Compass,
  DownloadCloud,
  Flame,
  Home,
  Library,
  LogIn,
  LogOut,
  Search,
  Shield,
  UserCircle2,
} from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { BrandLogo } from './BrandLogo';
import { FullPlayerModal } from './FullPlayerModal';
import { MiniPlayer } from './MiniPlayer';

const NAV_ITEMS = [
  { to: '/', label: 'Trang chủ', icon: Home },
  { to: '/search', label: 'Tìm kiếm', icon: Search },
  { to: '/moods', label: 'Khám phá', icon: Compass },
  { to: '/charts', label: 'Bảng xếp hạng', icon: Flame },
  { to: '/identify', label: 'Nhận diện bài hát', icon: AudioLines },
  { to: '/library', label: 'Thư viện', icon: Library },
  { to: '/offline', label: 'Nghe offline', icon: DownloadCloud },
];

const MOBILE_NAV = [
  { to: '/', label: 'Trang chủ', icon: Home },
  { to: '/search', label: 'Tìm kiếm', icon: Search },
  { to: '/charts', label: 'BXH', icon: Flame },
  { to: '/moods', label: 'Khám phá', icon: Compass },
  { to: '/library', label: 'Thư viện', icon: Library },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, openAuthModal, logout } = useAuth();
  const { currentTrack } = usePlayer();
  const [searchInput, setSearchInput] = useState('');
  const navigate = useNavigate();

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/search?q=${encodeURIComponent(searchInput.trim())}`);
  };

  const isStaff = user?.role === 'admin' || user?.role === 'moderator' || user?.role === 'artist';

  return (
    <div className="min-h-screen bg-amoled text-zinc-100">
      {/* Thanh bên (máy tính / máy tính bảng) */}
      <aside className="fixed bottom-0 left-0 top-0 z-30 hidden w-60 flex-col justify-between border-r border-white/5 bg-obsidian px-3 py-5 md:flex">
        <div className="space-y-7">
          <Link to="/" className="block px-2">
            <BrandLogo />
          </Link>

          <nav className="space-y-0.5">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    isActive ? 'bg-white/10 text-white' : 'text-zinc-400 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}

            {isStaff && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `mt-3 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    isActive ? 'bg-white/10 text-white' : 'text-zinc-500 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <Shield className="h-[18px] w-[18px] shrink-0" />
                <span>Quản trị</span>
              </NavLink>
            )}
          </nav>
        </div>

        <p className="px-3 text-[11px] leading-relaxed text-zinc-500">
          Phát bản nghe thử 30 giây từ Deezer &amp; Apple Music. Bài đầy đủ có trên ứng dụng gốc.
        </p>
      </aside>

      <div className="min-w-0 md:pl-60">
        <header className="sticky top-0 z-30 border-b border-white/5 bg-amoled/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
            <Link to="/" className="shrink-0 md:hidden" aria-label="MUNICTRIS">
              <BrandLogo compact />
            </Link>

            <form onSubmit={submitSearch} className="relative min-w-0 flex-1 md:max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Bài hát, nghệ sĩ, album"
                enterKeyHint="search"
                className="w-full rounded-full bg-white/10 py-2 pl-10 pr-4 text-sm text-white placeholder-zinc-500 outline-none transition focus:bg-white/15 focus:ring-1 focus:ring-white/30"
              />
            </form>

            <div className="ml-auto flex shrink-0 items-center gap-2">
              {user ? (
                <>
                  <Link
                    to="/library"
                    className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
                  >
                    <UserCircle2 className="h-4 w-4" />
                    <span className="hidden max-w-[110px] truncate sm:inline">{user.displayName}</span>
                  </Link>
                  <button
                    onClick={logout}
                    className="rounded-full p-2 text-zinc-400 hover:bg-white/10 hover:text-white"
                    title="Đăng xuất"
                    aria-label="Đăng xuất"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <button
                  onClick={openAuthModal}
                  className="flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-zinc-200"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Đăng nhập</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main
          className={`mx-auto w-full min-w-0 max-w-6xl px-4 pt-5 sm:px-6 ${
            currentTrack ? 'pb-48 md:pb-32' : 'pb-28 md:pb-12'
          }`}
        >
          {children}
        </main>
      </div>

      <MiniPlayer />
      <FullPlayerModal />

      {/* Thanh điều hướng dưới (điện thoại), có chừa vùng an toàn của máy */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 flex items-stretch justify-around border-t border-white/5 bg-obsidian px-1 md:hidden"
        style={{ height: 'calc(64px + env(safe-area-inset-bottom, 0px))', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {MOBILE_NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center justify-center gap-1 text-[10px] font-medium transition ${
                isActive ? 'text-white' : 'text-zinc-500'
              }`
            }
          >
            <Icon className="h-5 w-5" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
};

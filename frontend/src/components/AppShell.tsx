import React, { useState } from 'react';
import {
  AudioLines,
  Compass,
  Disc3,
  DownloadCloud,
  Flame,
  Home,
  Library,
  LogIn,
  LogOut,
  Search,
  Shield,
  SlidersHorizontal,
  UserCircle2,
} from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { qualityLabel } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import type { QualityTier } from '../types/music';
import { BrandLogo } from './BrandLogo';
import { FullPlayerModal } from './FullPlayerModal';
import { MiniPlayer } from './MiniPlayer';

const NAV_ITEMS = [
  { to: '/', label: 'Trang chủ', icon: Home },
  { to: '/search', label: 'Tìm kiếm', icon: Search },
  { to: '/moods', label: 'Mood Hubs', icon: Compass },
  { to: '/charts', label: 'Bảng XH', icon: Flame },
  { to: '/identify', label: 'Identify', icon: AudioLines },
  { to: '/library', label: 'Thư viện', icon: Library },
  { to: '/offline', label: 'Offline', icon: DownloadCloud },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, openAuthModal, logout } = useAuth();
  const { qualityPreference, setQualityPreference, currentTrack } = usePlayer();
  const [searchInput, setSearchInput] = useState('');
  const navigate = useNavigate();

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/search?q=${encodeURIComponent(searchInput.trim())}`);
  };

  return (
    <div className="min-h-screen bg-amoled text-white">
      {/* Desktop / Tablet Left Navigation Rail */}
      <aside className="fixed bottom-0 left-0 top-0 z-30 hidden w-64 flex-col justify-between border-r border-white/10 bg-obsidian/95 px-4 py-5 md:flex">
        <div className="space-y-6">
          <Link to="/" className="block px-1">
            <BrandLogo />
          </Link>

          <nav className="space-y-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    isActive
                      ? 'bg-gradient-to-r from-purple-electric/25 via-pink-neon/15 to-transparent text-white border border-purple-electric/40'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}

            {(user?.role === 'admin' || user?.role === 'moderator' || user?.role === 'artist') && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `mt-2 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    isActive
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'text-cyan-300/80 hover:bg-cyan-500/10 hover:text-cyan-200'
                  }`
                }
              >
                <Shield className="h-4 w-4 shrink-0" />
                <span>Admin Studio</span>
              </NavLink>
            )}
          </nav>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-4">
          <div className="rounded-xl border border-white/10 bg-amoled/90 p-3">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-purple-300">
              <Disc3 className="h-3.5 w-3.5" /> Founder
            </div>
            <div className="mt-1 font-display text-sm font-bold text-white">NM TRISTAN</div>
            <div className="text-[11px] text-slate-400">MUNICTRIS · Free Licensed Streaming</div>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="md:pl-64">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 border-b border-white/10 bg-amoled/90 backdrop-blur-xl">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="md:hidden">
              <Link to="/">
                <BrandLogo compact />
              </Link>
            </div>

            {/* Search bar */}
            <form onSubmit={submitSearch} className="relative flex-1 max-w-xl">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm bài hát, nghệ sĩ, Mood Hub, nguồn CC..."
                className="w-full rounded-full border border-white/10 bg-obsidian py-2 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-purple-electric focus:ring-2 focus:ring-purple-electric/25"
              />
            </form>

            {/* Quality Selector + Identify Quick Trigger + Auth */}
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-white/10 bg-obsidian px-2.5 py-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-300" />
                <select
                  value={qualityPreference}
                  onChange={(e) => setQualityPreference(e.target.value as QualityTier)}
                  className="bg-transparent font-mono text-xs font-semibold text-white outline-none cursor-pointer"
                  aria-label="Audio Quality"
                >
                  {(['auto', 'standard', 'high', 'lossless', 'hi_res'] as QualityTier[]).map((q) => (
                    <option key={q} value={q} className="bg-obsidian text-white">
                      {qualityLabel(q)}
                    </option>
                  ))}
                </select>
              </div>

              <Link
                to="/identify"
                className="flex items-center gap-1.5 rounded-full border border-pink-neon/40 bg-pink-neon/15 px-3 py-1.5 text-xs font-bold text-pink-200 transition hover:bg-pink-neon/25"
                title="MUNICTRIS Identify"
              >
                <AudioLines className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Identify</span>
              </Link>

              {user ? (
                <div className="flex items-center gap-2">
                  <Link
                    to="/library"
                    className="flex items-center gap-2 rounded-full border border-white/10 bg-obsidian px-3 py-1.5 text-xs font-semibold text-white hover:border-purple-electric/50"
                  >
                    <UserCircle2 className="h-4 w-4 text-purple-300" />
                    <span className="hidden sm:inline max-w-[100px] truncate">{user.displayName}</span>
                  </Link>
                  <button
                    onClick={logout}
                    className="rounded-full border border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                    title="Đăng xuất"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={openAuthModal}
                  className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-purple-electric to-pink-neon px-3.5 py-1.5 text-xs font-bold text-white shadow-glow transition hover:opacity-95"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Đăng nhập</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main View Area with guaranteed bottom clearance above Mini Player & Mobile Nav */}
        <main
          className={`mx-auto max-w-7xl px-4 pt-5 sm:px-6 ${
            currentTrack ? 'pb-44 md:pb-28' : 'pb-24 md:pb-12'
          }`}
        >
          {children}
        </main>
      </div>

      {/* Persistent Mini Player + Full Player Modal */}
      <MiniPlayer />
      <FullPlayerModal />

      {/* Mobile Fixed Bottom Navigation Bar (height 68px, strictly non-overlapping with MiniPlayer at bottom-[68px]) */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 flex h-[68px] items-center justify-around border-t border-white/10 bg-amoled/95 px-2 backdrop-blur-xl md:hidden">
        {[
          { to: '/', label: 'Home', icon: Home },
          { to: '/search', label: 'Tìm kiếm', icon: Search },
          { to: '/moods', label: 'Moods', icon: Compass },
          { to: '/identify', label: 'Identify', icon: AudioLines },
          { to: '/library', label: 'Thư viện', icon: Library },
        ].map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 rounded-xl px-2.5 py-1 text-[10px] font-semibold transition ${
                isActive ? 'text-cyan-300' : 'text-slate-400'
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

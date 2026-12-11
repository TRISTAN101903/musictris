import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  Clock,
  Heart,
  ListMusic,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Share2,
  ShieldCheck,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
} from 'lucide-react';
import { formatDuration, qualityLabel } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import type { QualityTier } from '../types/music';
import { EqualizerPanel } from './EqualizerPanel';
import { LyricsPanel } from './LyricsPanel';
import { QualityBadge } from './QualityBadge';

export const FullPlayerModal: React.FC = () => {
  const {
    currentTrack,
    queue,
    queueIndex,
    isPlaying,
    currentTime,
    duration,
    volume,
    shuffle,
    repeat,
    qualityPreference,
    activeQualityLabel,
    fullPlayerOpen,
    sleepTimer,
    frequencyData,
    setFullPlayerOpen,
    togglePlay,
    playNext,
    playPrev,
    playTrack,
    seekTo,
    setVolume,
    toggleShuffle,
    cycleRepeat,
    setQualityPreference,
    removeFromQueue,
    setSleepTimerMinutes,
  } = usePlayer();
  const { favoriteIds, toggleFavorite } = useAuth();
  const [activeTab, setActiveTab] = useState<'art' | 'lyrics' | 'queue'>('art');
  const [showSleepMenu, setShowSleepMenu] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  if (!currentTrack) return null;
  const isFav = favoriteIds.has(currentTrack.id);

  const handleShare = async () => {
    const shareText = `${currentTrack.title} — ${currentTrack.artistName} | Nghe trên MUNICTRIS (Every Sound Has a Name)`;
    const url = `${window.location.origin}/?track=${encodeURIComponent(currentTrack.id)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: currentTrack.title, text: shareText, url });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(`${shareText}\n${url}`);
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2200);
  };

  const bars = Array.from(frequencyData.slice(0, 24));
  const hasRealSignal = bars.some((b) => b > 4);

  return (
    <AnimatePresence>
      {fullPlayerOpen && (
        <motion.div
          initial={{ y: '100%', opacity: 0.4 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0.2 }}
          transition={{ type: 'spring', damping: 28, stiffness: 260 }}
          className="fixed inset-0 z-50 flex flex-col bg-amoled/98 backdrop-blur-2xl"
        >
          {/* Nền mờ từ chính ảnh bìa bài đang phát */}
          {currentTrack.coverUrl && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <img src={currentTrack.coverUrl} alt="" className="h-full w-full scale-125 object-cover opacity-25 blur-3xl" />
              <div className="absolute inset-0 bg-amoled/70" />
            </div>
          )}

          {/* Header */}
          <div className="relative z-10 flex items-center justify-between px-4 py-4 sm:px-8">
            <button
              onClick={() => setFullPlayerOpen(false)}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white hover:bg-white/15"
              aria-label="Close Full Player"
            >
              <ChevronDown className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-1 rounded-full border border-white/10 bg-obsidian/90 p-1 text-xs font-semibold">
              <button
                onClick={() => setActiveTab('art')}
                className={`rounded-full px-3 py-1.5 transition ${
                  activeTab === 'art' ? 'bg-purple-electric text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Trình phát
              </button>
              <button
                onClick={() => setActiveTab('lyrics')}
                className={`flex items-center gap-1 rounded-full px-3 py-1.5 transition ${
                  activeTab === 'lyrics' ? 'bg-purple-electric text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Mic2 className="h-3.5 w-3.5" /> Lời
              </button>
              <button
                onClick={() => setActiveTab('queue')}
                className={`flex items-center gap-1 rounded-full px-3 py-1.5 transition ${
                  activeTab === 'queue' ? 'bg-purple-electric text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <ListMusic className="h-3.5 w-3.5" /> Queue ({queue.length})
              </button>
            </div>

            <div className="relative flex items-center gap-2">
              <button
                onClick={() => setShowSleepMenu((s) => !s)}
                className={`flex items-center gap-1 rounded-full border px-3 py-2 text-xs font-mono transition ${
                  sleepTimer
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
                }`}
                title="Sleep Timer"
              >
                <Clock className="h-4 w-4" />
                {sleepTimer && <span className="hidden sm:inline">{sleepTimer.label}</span>}
              </button>
              <button
                onClick={() => void handleShare()}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-200 hover:bg-white/15"
                title="Chia sẻ bài hát"
              >
                <Share2 className="h-4 w-4" />
              </button>

              {shareCopied && (
                <div className="absolute right-0 top-12 rounded-lg border border-cyan-400/40 bg-obsidian px-3 py-1.5 text-xs text-cyan-200 shadow-lg whitespace-nowrap">
                  Đã sao chép liên kết chia sẻ!
                </div>
              )}

              {showSleepMenu && (
                <div className="absolute right-0 top-12 z-20 w-48 rounded-2xl border border-white/15 bg-obsidian p-2 shadow-2xl">
                  <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Sleep Timer
                  </div>
                  {[
                    { label: 'Tắt hẹn giờ', val: null },
                    { label: '5 phút', val: 5 },
                    { label: '15 phút', val: 15 },
                    { label: '30 phút', val: 30 },
                    { label: '60 phút', val: 60 },
                    { label: 'Hết bài hiện tại', val: 'end_of_track' as const },
                  ].map((opt) => (
                    <button
                      key={String(opt.val)}
                      onClick={() => {
                        setSleepTimerMinutes(opt.val);
                        setShowSleepMenu(false);
                      }}
                      className="block w-full rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-purple-electric/20"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Center Body */}
          <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col justify-between overflow-y-auto px-5 pb-8 pt-2 sm:px-10">
            {activeTab === 'art' && (
              <div className="flex flex-1 flex-col items-center justify-center gap-5">
                <div className="relative">
                  <img
                    src={currentTrack.coverUrl || '/covers/placeholder.svg'}
                    alt={currentTrack.title}
                    className="relative h-60 w-60 rounded-3xl border border-white/15 object-cover shadow-2xl sm:h-72 sm:w-72"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/covers/placeholder.svg';
                    }}
                  />
                </div>

                {/* Audio-reactive visualizer */}
                <div className="flex h-12 w-full max-w-md items-end justify-center gap-1 px-4">
                  {bars.map((val, idx) => {
                    const heightPct = isPlaying
                      ? hasRealSignal
                        ? Math.max(12, Math.round((val / 255) * 100))
                        : 18 + Math.round(Math.abs(Math.sin(Date.now() / 240 + idx * 0.6)) * 65)
                      : 10;
                    return (
                      <div
                        key={idx}
                        className="w-2 rounded-full bg-purple-electric transition-all duration-100"
                        style={{ height: `${heightPct}%`, opacity: isPlaying ? 0.95 : 0.3 }}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'lyrics' && (
              <div className="my-auto max-h-[380px] overflow-y-auto rounded-2xl border border-white/10 bg-obsidian/70 p-6 text-center">
                <LyricsPanel trackId={currentTrack.id} previewOnly={Boolean(currentTrack.previewOnly)} />
              </div>
            )}

            {activeTab === 'queue' && (
              <div className="my-auto max-h-[380px] space-y-2 overflow-y-auto rounded-2xl border border-white/10 bg-obsidian/70 p-4">
                {queue.map((item, idx) => (
                  <div
                    key={`${item.id}-${idx}`}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 ${
                      idx === queueIndex ? 'bg-purple-electric/20 border border-purple-electric/40' : 'hover:bg-white/5'
                    }`}
                  >
                    <button
                      onClick={() => void playTrack(item, queue, idx)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="font-mono text-xs text-slate-500 w-5">{idx + 1}</span>
                      <img
                        src={item.coverUrl || '/covers/placeholder.svg'}
                        alt={item.title}
                        className="h-9 w-9 rounded-lg object-cover"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-white">{item.title}</div>
                        <div className="truncate text-xs text-slate-400">{item.artistName}</div>
                      </div>
                    </button>
                    <button
                      onClick={() => removeFromQueue(idx)}
                      className="p-1.5 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Track Info + Controls */}
            <div className="mt-4 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-display text-2xl font-extrabold text-white">
                      {currentTrack.title}
                    </h2>
                    <QualityBadge track={currentTrack} />
                  </div>
                  <p className="mt-1 text-sm text-slate-300">
                    {currentTrack.artistName}
                    {currentTrack.albumTitle ? ` · ${currentTrack.albumTitle}` : ''}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{currentTrack.licenseName} · {activeQualityLabel}</span>
                  </p>
                  {currentTrack.previewOnly && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-slate-400">Nghe đầy đủ trên:</span>
                      {[
                        ['Zing MP3', `https://zingmp3.vn/tim-kiem/tat-ca?q=${encodeURIComponent(currentTrack.title + ' ' + currentTrack.artistName)}`],
                        ['YouTube Music', `https://music.youtube.com/search?q=${encodeURIComponent(currentTrack.title + ' ' + currentTrack.artistName)}`],
                        ['Apple Music / Deezer', currentTrack.externalUrl || ''],
                      ]
                        .filter(([, url]) => url)
                        .map(([name, url]) => (
                          <a
                            key={name}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full bg-white/10 px-3 py-1 font-semibold text-white hover:bg-white/20"
                          >
                            {name}
                          </a>
                        ))}
                    </div>
                  )}
                </div>

                <button
                  onClick={() => void toggleFavorite(currentTrack)}
                  className={`rounded-full border border-white/10 p-3 transition ${
                    isFav ? 'bg-pink-neon/15 text-pink-neon border-pink-neon/40' : 'bg-white/5 text-slate-300'
                  }`}
                >
                  <Heart className={`h-5 w-5 ${isFav ? 'fill-current' : ''}`} />
                </button>
              </div>

              {/* Seek Bar */}
              <div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(duration, 1)}
                  step={0.5}
                  value={currentTime}
                  onChange={(e) => seekTo(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-pink-neon"
                />
                <div className="mt-1 flex justify-between font-mono text-xs text-slate-400">
                  <span>{formatDuration(currentTime)}</span>
                  <span>{formatDuration(duration)}</span>
                </div>
              </div>

              {/* Transport Controls */}
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={toggleShuffle}
                  className={`rounded-full p-2.5 transition ${
                    shuffle ? 'bg-purple-electric/20 text-purple-300' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Shuffle"
                >
                  <Shuffle className="h-5 w-5" />
                </button>

                <div className="flex items-center gap-4">
                  <button
                    onClick={() => void playPrev()}
                    className="rounded-full p-3 text-white hover:bg-white/10"
                  >
                    <SkipBack className="h-6 w-6" />
                  </button>
                  <button
                    onClick={() => void togglePlay()}
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-white hover:bg-zinc-200 text-zinc-950 transition active:scale-95"
                  >
                    {isPlaying ? <Pause className="h-7 w-7 fill-current" /> : <Play className="h-7 w-7 translate-x-0.5 fill-current" />}
                  </button>
                  <button
                    onClick={() => void playNext()}
                    className="rounded-full p-3 text-white hover:bg-white/10"
                  >
                    <SkipForward className="h-6 w-6" />
                  </button>
                </div>

                <button
                  onClick={cycleRepeat}
                  className={`rounded-full p-2.5 transition ${
                    repeat !== 'off' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
                  }`}
                  title={`Repeat: ${repeat}`}
                >
                  {repeat === 'one' ? <Repeat1 className="h-5 w-5" /> : <Repeat className="h-5 w-5" />}
                </button>
              </div>

              {/* Quality Selector (Strictly reflects actual track sources) & Volume */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-obsidian/80 px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Chất lượng:
                  </span>
                  {(['auto', 'standard', 'high', 'lossless', 'hi_res'] as QualityTier[]).map((tier) => {
                    const supported =
                      tier === 'auto' ||
                      currentTrack.sources.some((s) => s.qualityTier === tier) ||
                      (tier === 'standard' && currentTrack.sources.length > 0);
                    return (
                      <button
                        key={tier}
                        disabled={!supported}
                        onClick={() => setQualityPreference(tier)}
                        className={`rounded-lg px-2.5 py-1 font-mono text-[10px] font-bold transition ${
                          qualityPreference === tier
                            ? 'bg-white hover:bg-zinc-200 text-zinc-950'
                            : supported
                            ? 'bg-white/5 text-slate-300 hover:bg-white/15'
                            : 'cursor-not-allowed bg-white/[0.02] text-slate-600 line-through'
                        }`}
                        title={
                          supported
                            ? `Chọn ${qualityLabel(tier)}`
                            : 'Nguồn nhạc thực tế không hỗ trợ mức chất lượng này'
                        }
                      >
                        {qualityLabel(tier)}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <Volume2 className="h-4 w-4 text-slate-400" />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="h-1 w-24 cursor-pointer accent-cyan-prism"
                  />
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AudioLines,
  ChevronRight,
  Disc,
  Flame,
  Globe2,
  Play,
  Search,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest, qualityLabel } from '../api/client';
import { CopyrightReportModal } from '../components/CopyrightReportModal';
import { PlaylistPickerModal } from '../components/PlaylistPickerModal';
import { TrackCard } from '../components/TrackCard';
import { TrackRow } from '../components/TrackRow';
import { startOrResumeOfflineDownload } from '../audio/offlineStore';
import { usePlayer } from '../context/PlayerContext';
import type { Album, Artist, MoodHub, Playlist, QualityTier, Track } from '../types/music';

interface HomeData {
  vietnamCharts: Track[];
  topArtists: Artist[];
  featuredAlbums: Album[];
  newReleases: Track[];
  recommendedTracks: Track[];
  recentlyPlayed: Track[];
  featuredPlaylists: Playlist[];
  moodHubs: MoodHub[];
  internationalTracks: Track[];
  chartsUpdatedAt: string;
}

const SectionHeading: React.FC<{ title: string; subtitle?: string; to?: string }> = ({
  title,
  subtitle,
  to,
}) => (
  <div className="mb-4 flex items-end justify-between gap-2">
    <div>
      <h2 className="font-display text-lg font-extrabold tracking-tight text-white sm:text-xl">
        {title}
      </h2>
      {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
    </div>
    {to && (
      <Link
        to={to}
        className="flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-white"
      >
        Xem tất cả <ChevronRight className="h-3.5 w-3.5" />
      </Link>
    )}
  </div>
);

export const HomePage: React.FC = () => {
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [homeQuery, setHomeQuery] = useState('');
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [reportTrack, setReportTrack] = useState<Track | null>(null);
  const [toast, setToast] = useState('');

  const { playTrack, recentTracks, qualityPreference, setQualityPreference } = usePlayer();
  const navigate = useNavigate();

  useEffect(() => {
    apiRequest<HomeData>('/catalog/home')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  const handleDownload = async (track: Track) => {
    const tier =
      qualityPreference === 'auto'
        ? track.maxQuality
        : track.sources.some((s) => s.qualityTier === qualityPreference)
        ? qualityPreference
        : track.maxQuality;
    setToast(`Đang tải "${track.title}" (${qualityLabel(tier)}) về bộ nhớ Offline...`);
    try {
      await startOrResumeOfflineDownload(track, tier, () => {});
      setToast(`Đã lưu "${track.title}" để nghe Offline!`);
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'Tải thất bại');
    }
    setTimeout(() => setToast(''), 3000);
  };

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="h-56 animate-pulse rounded-3xl bg-obsidian" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-52 animate-pulse rounded-2xl bg-obsidian" />
          ))}
        </div>
      </div>
    );
  }

  const mergedRecent =
    data.recentlyPlayed.length > 0 ? data.recentlyPlayed : recentTracks;

  return (
    <div className="space-y-10">
      {toast && (
        <div className="fixed right-4 top-20 z-50 rounded-2xl border border-cyan-400/40 bg-obsidian/95 px-4 py-2.5 text-xs font-semibold text-cyan-200 shadow-2xl backdrop-blur">
          {toast}
        </div>
      )}

      {/* 1 & 2. Home Search + Audio Quality Selector Strip */}
      <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-obsidian/80 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigate(`/search?q=${encodeURIComponent(homeQuery.trim())}`);
          }}
          className="relative flex-1"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-purple-300" />
          <input
            type="search"
            value={homeQuery}
            onChange={(e) => setHomeQuery(e.target.value)}
            placeholder="Tìm bài hát, nghệ sĩ hoặc dán từ khóa CC để khám phá..."
            className="w-full rounded-xl border border-white/10 bg-amoled py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-prism"
          />
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Audio:
          </span>
          {(['auto', 'standard', 'high', 'lossless', 'hi_res'] as QualityTier[]).map((q) => (
            <button
              key={q}
              onClick={() => setQualityPreference(q)}
              className={`rounded-lg px-2.5 py-1.5 font-mono text-[10px] font-bold transition ${
                qualityPreference === q
                  ? 'bg-gradient-to-r from-purple-electric to-pink-neon text-white shadow-glow'
                  : 'bg-amoled text-slate-400 hover:text-white'
              }`}
            >
              {qualityLabel(q)}
            </button>
          ))}
        </div>
      </section>

      {/* 3. Hero Banner MUNICTRIS */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="neon-border-ring relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F091F] via-amoled to-[#061824] p-6 sm:p-9"
      >
        <div className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-purple-electric/25 blur-[90px]" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-64 w-64 rounded-full bg-pink-neon/20 blur-[90px]" />

        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[11px] font-bold tracking-widest text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" /> FOUNDED BY NM TRISTAN · FREE LICENSED STREAMING
            </div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-5xl">
              <span className="neon-gradient-text">MUNICTRIS</span>
              <span className="mt-1 block text-xl font-bold text-white/95 sm:text-2xl">
                Every Sound Has a Name.
              </span>
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Nền tảng streaming âm nhạc chuẩn lossless & Hi-Res 24-bit xác thực, tích hợp kho nhạc
              Creative Commons & nghệ sĩ độc lập minh bạch bản quyền, cùng công nghệ nhận diện âm
              thanh thông minh MUNICTRIS Identify.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              {data.recommendedTracks[0] && (
                <button
                  onClick={() => void playTrack(data.recommendedTracks[0], data.recommendedTracks, 0)}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-electric via-pink-neon to-cyan-prism px-5 py-2.5 text-sm font-bold text-white shadow-glow transition hover:scale-[1.02]"
                >
                  <Play className="h-4 w-4 fill-current" /> Phát ngay bản Master
                </button>
              )}
              <Link
                to="/identify"
                className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-bold text-white transition hover:border-cyan-400/50 hover:bg-white/10"
              >
                <AudioLines className="h-4 w-4 text-cyan-300" /> MUNICTRIS Identify
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:w-80">
            <div className="rounded-2xl border border-white/10 bg-amoled/75 p-4">
              <div className="font-mono text-xs text-cyan-300">HI-RES / FLAC</div>
              <div className="mt-1 font-display text-2xl font-extrabold text-white">24-bit</div>
              <div className="mt-0.5 text-[11px] text-slate-400">Chỉ gắn nhãn khi tệp nguồn thực đạt chuẩn</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-amoled/75 p-4">
              <div className="font-mono text-xs text-pink-neon">MOOD HUBS</div>
              <div className="mt-1 font-display text-2xl font-extrabold text-white">
                {data.moodHubs.length}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">Không gian âm nhạc chọn lọc</div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 4. Bảng xếp hạng âm nhạc Việt Nam */}
      <section>
        <SectionHeading
          title="Bảng xếp hạng âm nhạc Việt Nam"
          subtitle={`Cập nhật: ${new Date(data.chartsUpdatedAt).toLocaleString('vi-VN')} · Chỉ tính lượt nghe hợp lệ (>=15s)`}
          to="/charts"
        />
        <div className="grid gap-2.5 lg:grid-cols-2">
          {data.vietnamCharts.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              rank={idx + 1}
              queue={data.vietnamCharts}
              index={idx}
              onAddToPlaylist={setPickerTrack}
              onDownload={handleDownload}
              onReport={setReportTrack}
            />
          ))}
        </div>
      </section>

      {/* 5. Nghệ sĩ được nghe nhiều nhất */}
      <section>
        <SectionHeading
          title="Nghệ sĩ được nghe nhiều nhất"
          subtitle="Xếp hạng theo tổng lượt nghe hợp lệ và số lượng phát hành"
        />
        <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-3 lg:grid-cols-6 sm:overflow-visible">
          {data.topArtists.slice(0, 6).map((artist) => (
            <Link
              key={artist.id}
              to={`/artist/${artist.id}`}
              className="group flex w-40 shrink-0 snap-start flex-col items-center rounded-2xl border border-white/10 bg-obsidian/90 p-4 text-center transition hover:border-purple-electric/50 sm:w-auto"
            >
              <img
                src={artist.avatarUrl || '/covers/hub-indie.svg'}
                alt={artist.name}
                className="h-24 w-24 rounded-full border-2 border-purple-electric/40 object-cover transition group-hover:scale-105"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/covers/hub-indie.svg';
                }}
              />
              <div className="mt-3 flex items-center gap-1 max-w-full">
                <span className="truncate text-sm font-bold text-white">{artist.name}</span>
                {artist.verified && <UserCheck className="h-3.5 w-3.5 shrink-0 text-cyan-300" />}
              </div>
              <span className="mt-0.5 font-mono text-[11px] text-slate-400">
                {artist.validPlays ?? 0} plays · {artist.country}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 6. Album nổi bật */}
      <section>
        <SectionHeading title="Album nổi bật" subtitle="Tuyển tập album bản quyền mở & phát hành chọn lọc" />
        <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-3 lg:grid-cols-6 sm:overflow-visible">
          {data.featuredAlbums.slice(0, 6).map((album) => (
            <Link
              key={album.id}
              to={`/album/${album.id}`}
              className="group w-44 shrink-0 snap-start rounded-2xl border border-white/10 bg-obsidian/90 p-3 transition hover:border-cyan-400/50 sm:w-auto"
            >
              <div className="relative aspect-square overflow-hidden rounded-xl bg-surface">
                <img
                  src={album.coverUrl || '/covers/hub-indie.svg'}
                  alt={album.title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = '/covers/hub-indie.svg';
                  }}
                />
                <Disc className="absolute bottom-2 right-2 h-5 w-5 text-white/75 drop-shadow" />
              </div>
              <h4 className="mt-2.5 truncate text-sm font-bold text-white">{album.title}</h4>
              <p className="truncate text-xs text-slate-400">
                {album.artistName} {album.releaseYear ? `· ${album.releaseYear}` : ''}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* 7. Bài hát mới phát hành */}
      <section>
        <SectionHeading title="Bài hát mới phát hành" subtitle="Các bản thu mới nhất đã xác minh bản quyền" />
        <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-3 lg:grid-cols-5 sm:overflow-visible">
          {data.newReleases.map((track, idx) => (
            <TrackCard
              key={track.id}
              track={track}
              queue={data.newReleases}
              index={idx}
              onAddToPlaylist={setPickerTrack}
            />
          ))}
        </div>
      </section>

      {/* 8. Bài hát đề xuất */}
      <section>
        <SectionHeading
          title="Bài hát đề xuất"
          subtitle="Ưu tiên chất lượng Lossless / Hi-Res 24-bit nguyên bản"
        />
        <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-3 lg:grid-cols-5 sm:overflow-visible">
          {data.recommendedTracks.map((track, idx) => (
            <TrackCard
              key={track.id}
              track={track}
              queue={data.recommendedTracks}
              index={idx}
              onAddToPlaylist={setPickerTrack}
            />
          ))}
        </div>
      </section>

      {/* 9. Nghe gần đây */}
      <section>
        <SectionHeading
          title="Nghe gần đây"
          subtitle="Đồng bộ trạng thái nghe giữa các trang và tài khoản của bạn"
          to="/library"
        />
        {mergedRecent.length > 0 ? (
          <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-3 lg:grid-cols-5 sm:overflow-visible">
            {mergedRecent.slice(0, 5).map((track, idx) => (
              <TrackCard
                key={track.id}
                track={track}
                queue={mergedRecent}
                index={idx}
                onAddToPlaylist={setPickerTrack}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-white/15 bg-obsidian/50 p-6 text-center text-xs text-slate-400">
            Bạn chưa phát bài hát nào trong phiên này. Hãy chọn một bài ở trên để bắt đầu lịch sử nghe!
          </div>
        )}
      </section>

      {/* 10. Playlist nổi bật */}
      <section>
        <SectionHeading title="Playlist nổi bật" subtitle="Tổng hợp theo chuẩn âm thanh & tâm trạng" />
        <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:overflow-visible">
          {data.featuredPlaylists.map((pl) => (
            <Link
              key={pl.id}
              to={`/playlist/${pl.shareSlug || pl.id}`}
              className="group w-64 shrink-0 snap-start rounded-2xl border border-white/10 bg-obsidian/90 p-3.5 transition hover:border-pink-neon/50 sm:w-auto"
            >
              <img
                src={pl.coverUrl || '/covers/hub-edm.svg'}
                alt={pl.title}
                className="aspect-[16/10] w-full rounded-xl object-cover"
              />
              <h4 className="mt-3 truncate font-display text-base font-bold text-white group-hover:text-pink-200">
                {pl.title}
              </h4>
              <p className="mt-1 line-clamp-2 text-xs text-slate-400">{pl.description}</p>
              <div className="mt-2 font-mono text-[11px] text-cyan-300">
                {pl.trackCount ?? pl.track_count ?? 0} tracks
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 11. Mood Hubs */}
      <section>
        <SectionHeading
          title="Mood Hubs"
          subtitle="13 không gian âm nhạc chuyên biệt cho từng khoảnh khắc"
          to="/moods"
        />
        <div className="no-scrollbar flex gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-3 lg:grid-cols-5 sm:overflow-visible">
          {data.moodHubs.map((hub) => (
            <Link
              key={hub.id}
              to={`/moods/${hub.slug}`}
              className="group relative w-44 shrink-0 snap-start overflow-hidden rounded-2xl border border-white/10 bg-obsidian sm:w-auto"
            >
              <img
                src={hub.coverUrl || `/covers/hub-${hub.slug}.svg`}
                alt={hub.title}
                className="aspect-square w-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent p-3">
                <div className="font-display text-sm font-bold text-white">{hub.title}</div>
                <div className="text-[11px] text-slate-300">{hub.trackCount ?? 0} bài hát</div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 12. Khám phá âm nhạc quốc tế */}
      <section>
        <SectionHeading
          title="Khám phá âm nhạc quốc tế"
          subtitle="Kho nhạc Creative Commons & Public Domain đa quốc gia"
          to="/search"
        />
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <Globe2 className="h-4 w-4 text-cyan-300" />
          <span>Hỗ trợ tìm kiếm trực tiếp từ Internet Archive CC & Jamendo API (khi cấu hình key).</span>
          <Link to="/charts" className="inline-flex items-center gap-1 text-pink-neon hover:underline">
            <Flame className="h-3.5 w-3.5" /> Xem Top 100 Quốc Tế
          </Link>
        </div>
        <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-3 lg:grid-cols-5 sm:overflow-visible">
          {data.internationalTracks.slice(0, 10).map((track, idx) => (
            <TrackCard
              key={track.id}
              track={track}
              queue={data.internationalTracks}
              index={idx}
              onAddToPlaylist={setPickerTrack}
            />
          ))}
        </div>
      </section>

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
      <CopyrightReportModal track={reportTrack} onClose={() => setReportTrack(null)} />
    </div>
  );
};

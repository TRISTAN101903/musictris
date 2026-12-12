import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, Loader2, Play, UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { CopyrightReportModal } from '../components/CopyrightReportModal';
import { PlaylistPickerModal } from '../components/PlaylistPickerModal';
import { TrackCard } from '../components/TrackCard';
import { TrackRow } from '../components/TrackRow';
import { usePlayer } from '../context/PlayerContext';
import type { Album, Artist, MoodHub, Playlist, Track } from '../types/music';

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
  fullTracks?: Track[];
  sync?: { running: boolean; lastSyncAt: string | null; realTrackCount: number };
  chartsUpdatedAt: string;
}

const PLACEHOLDER = '/covers/placeholder.svg';

const Section: React.FC<{ title: string; subtitle?: string; to?: string; children: React.ReactNode }> = ({
  title,
  subtitle,
  to,
  children,
}) => (
  <section>
    <div className="mb-3 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-xl font-bold tracking-tight text-white">{title}</h2>
        {subtitle && <p className="mt-0.5 truncate text-xs text-zinc-500">{subtitle}</p>}
      </div>
      {to && (
        <Link to={to} className="flex shrink-0 items-center gap-0.5 text-xs font-semibold text-zinc-400 hover:text-white">
          Xem tất cả <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
    {children}
  </section>
);

const rail = 'no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0';
const railGrid5 = `${rail} sm:grid sm:grid-cols-3 sm:overflow-visible lg:grid-cols-5`;

export const HomePage: React.FC = () => {
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [heroPhoto, setHeroPhoto] = useState(true);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [reportTrack, setReportTrack] = useState<Track | null>(null);
  const { playTrack, recentTracks } = usePlayer();
  const timer = useRef<number | undefined>(undefined);

  const load = useCallback(() => {
    return apiRequest<HomeData>('/catalog/home')
      .then((d) => {
        setData(d);
        return d;
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load();
    return () => window.clearTimeout(timer.current);
  }, [load]);

  // Ghi công ảnh banner (nếu đã chạy: npm run promo:photos)
  const [credit, setCredit] = useState('');
  useEffect(() => {
    fetch('/promo/credits.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const c = j?.['hero.jpg'];
        if (c) setCredit(`Ảnh: ${c.creator} · ${c.license}`);
      })
      .catch(() => undefined);
  }, []);

  // Lần đầu chạy, app đang lấy nhạc thật ở nền -> tải lại trang chủ đến khi có dữ liệu
  const waiting = Boolean(data?.sync && (data.sync.running || data.sync.realTrackCount === 0));
  const tries = useRef(0);
  useEffect(() => {
    if (!data?.sync) return;
    // Đang đồng bộ: hỏi lại liên tục. Chưa có gì và không đồng bộ: thử vài lần rồi thôi (có thể đang offline)
    const keepPolling = data.sync.running || (data.sync.realTrackCount === 0 && tries.current < 8);
    if (!keepPolling) return;
    tries.current += 1;
    timer.current = window.setTimeout(() => void load(), 6000);
    return () => window.clearTimeout(timer.current);
  }, [data, load]);

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="h-52 animate-pulse rounded-2xl bg-obsidian" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="aspect-square animate-pulse rounded-xl bg-obsidian" />
          ))}
        </div>
      </div>
    );
  }

  const mergedRecent = data.recentlyPlayed.length > 0 ? data.recentlyPlayed : recentTracks;
  const topChart = data.vietnamCharts.length > 0 ? data.vietnamCharts : data.recommendedTracks;
  const mosaic = topChart.slice(0, 4);
  const updated = data.sync?.lastSyncAt || data.chartsUpdatedAt;

  return (
    <div className="space-y-10">
      {waiting && (
        <div className="flex items-center gap-3 rounded-xl bg-white/5 px-4 py-3 text-sm text-zinc-300">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          <span>
            {data.sync?.running
              ? 'Đang lấy bảng xếp hạng và ảnh bìa thật, khoảng một phút nữa là xong...'
              : 'Chưa có nhạc thật. Cần mạng để tải; app sẽ tự thử lại.'}
          </span>
        </div>
      )}

      {/* Banner: ảnh người thật (nếu có trong public/promo) hoặc mảnh ghép bìa album của bảng xếp hạng */}
      <section className="relative overflow-hidden rounded-2xl bg-obsidian">
        {heroPhoto && (
          <img
            src="/promo/hero.jpg"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-60"
            onError={() => setHeroPhoto(false)}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-amoled via-amoled/80 to-amoled/10" />
        {heroPhoto && credit && (
          <span className="absolute bottom-2 right-3 z-10 max-w-[60%] truncate text-[10px] text-white/50">{credit}</span>
        )}

        <div className="relative z-10 flex flex-col gap-6 p-6 sm:p-9 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">MUNICTRIS</p>
            <h1 className="mt-2 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
              Nghe những bài đang
              <br />
              được cả Việt Nam nghe
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">
              Bảng xếp hạng cập nhật từ Apple Music và Deezer, kèm ảnh bìa và ảnh nghệ sĩ thật. Mỗi bài phát
              bản nghe thử 30 giây ngay trong app.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              {topChart[0] && (
                <button
                  onClick={() => void playTrack(topChart[0], topChart, 0)}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-zinc-200"
                >
                  <Play className="h-4 w-4 fill-current" /> Phát Top Việt Nam
                </button>
              )}
              <Link
                to="/identify"
                className="inline-flex items-center rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                Nhận diện bài hát
              </Link>
            </div>
          </div>

          {mosaic.length === 4 && (
            <div className="grid w-44 shrink-0 grid-cols-2 gap-1.5 self-start sm:w-52 lg:self-auto">
              {mosaic.map((t) => (
                <img
                  key={t.id}
                  src={t.coverUrl || PLACEHOLDER}
                  alt={t.title}
                  className="aspect-square w-full rounded-lg object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = PLACEHOLDER;
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <Section
        title="Bảng xếp hạng Việt Nam"
        subtitle={`Cập nhật ${new Date(updated).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })} · nguồn Apple Music & Deezer`}
        to="/charts"
      >
        <div className="grid grid-cols-1 gap-x-4 lg:grid-cols-2">
          {topChart.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              rank={idx + 1}
              queue={topChart}
              index={idx}
              onAddToPlaylist={setPickerTrack}
              onReport={setReportTrack}
            />
          ))}
        </div>
      </Section>

      {(data.fullTracks?.length ?? 0) > 0 && (
        <Section title="Nghe trọn bài" subtitle="Nhạc của nghệ sĩ độc lập, phát đầy đủ không giới hạn 30 giây">
          <div className={railGrid5}>
            {data.fullTracks!.slice(0, 10).map((track, idx) => (
              <TrackCard key={track.id} track={track} queue={data.fullTracks!} index={idx} onAddToPlaylist={setPickerTrack} />
            ))}
          </div>
        </Section>
      )}

      {data.topArtists.length > 0 && (
        <Section title="Nghệ sĩ nổi bật">
          <div className={`${rail} sm:grid sm:grid-cols-4 sm:overflow-visible lg:grid-cols-7`}>
            {data.topArtists.slice(0, 7).map((artist) => (
              <Link
                key={artist.id}
                to={`/artist/${artist.id}`}
                className="group flex w-28 shrink-0 snap-start flex-col items-center text-center sm:w-auto"
              >
                <img
                  src={artist.avatarUrl || PLACEHOLDER}
                  alt={artist.name}
                  loading="lazy"
                  className="aspect-square w-full rounded-full bg-surface object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = PLACEHOLDER;
                  }}
                />
                <div className="mt-2 flex max-w-full items-center gap-1">
                  <span className="truncate text-sm font-semibold text-white group-hover:underline">{artist.name}</span>
                  {artist.verified && <UserCheck className="h-3.5 w-3.5 shrink-0 text-zinc-400" />}
                </div>
                <span className="text-[11px] text-zinc-500">Nghệ sĩ</span>
              </Link>
            ))}
          </div>
        </Section>
      )}

      {data.newReleases.length > 0 && (
        <Section title="Mới phát hành">
          <div className={railGrid5}>
            {data.newReleases.slice(0, 10).map((track, idx) => (
              <TrackCard key={track.id} track={track} queue={data.newReleases} index={idx} onAddToPlaylist={setPickerTrack} />
            ))}
          </div>
        </Section>
      )}

      {data.featuredAlbums.length > 0 && (
        <Section title="Album">
          <div className={`${rail} sm:grid sm:grid-cols-3 sm:overflow-visible lg:grid-cols-6`}>
            {data.featuredAlbums.slice(0, 6).map((album) => (
              <Link
                key={album.id}
                to={`/album/${album.id}`}
                className="group w-36 shrink-0 snap-start rounded-xl bg-obsidian p-3 transition hover:bg-surface sm:w-auto"
              >
                <img
                  src={album.coverUrl || PLACEHOLDER}
                  alt={album.title}
                  loading="lazy"
                  className="aspect-square w-full rounded-lg bg-surface object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = PLACEHOLDER;
                  }}
                />
                <h4 className="mt-2.5 truncate text-sm font-semibold text-white">{album.title}</h4>
                <p className="truncate text-xs text-zinc-500">
                  {album.artistName}
                  {album.releaseYear ? ` · ${album.releaseYear}` : ''}
                </p>
              </Link>
            ))}
          </div>
        </Section>
      )}

      <Section title="Chọn nhanh cho bạn">
        <div className={railGrid5}>
          {data.recommendedTracks.slice(0, 10).map((track, idx) => (
            <TrackCard key={track.id} track={track} queue={data.recommendedTracks} index={idx} onAddToPlaylist={setPickerTrack} />
          ))}
        </div>
      </Section>

      {mergedRecent.length > 0 && (
        <Section title="Nghe gần đây" to="/library">
          <div className={railGrid5}>
            {mergedRecent.slice(0, 5).map((track, idx) => (
              <TrackCard key={track.id} track={track} queue={mergedRecent} index={idx} onAddToPlaylist={setPickerTrack} />
            ))}
          </div>
        </Section>
      )}

      {data.moodHubs.length > 0 && (
        <Section title="Khám phá theo tâm trạng" to="/moods">
          <div className={`${rail} sm:grid sm:grid-cols-3 sm:overflow-visible lg:grid-cols-5`}>
            {data.moodHubs.map((hub) => (
              <Link
                key={hub.id}
                to={`/moods/${hub.slug}`}
                className="group relative w-40 shrink-0 snap-start overflow-hidden rounded-xl bg-obsidian sm:w-auto"
              >
                <img
                  src={hub.coverUrl || `/covers/hub-${hub.slug}.svg`}
                  alt=""
                  loading="lazy"
                  className="aspect-square w-full object-cover transition duration-500 group-hover:scale-105"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = PLACEHOLDER;
                  }}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-3 pt-10">
                  <div className="text-sm font-bold text-white">{hub.title}</div>
                  <div className="text-[11px] text-zinc-300">{hub.trackCount ?? 0} bài</div>
                </div>
              </Link>
            ))}
          </div>
        </Section>
      )}

      {data.featuredPlaylists.some((p) => (p.trackCount ?? 0) > 0) && (
        <Section title="Playlist">
          <div className={`${rail} sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4`}>
            {data.featuredPlaylists
              .filter((p) => (p.trackCount ?? 0) > 0)
              .map((pl) => (
                <Link
                  key={pl.id}
                  to={`/playlist/${pl.shareSlug || pl.id}`}
                  className="group w-56 shrink-0 snap-start rounded-xl bg-obsidian p-3 transition hover:bg-surface sm:w-auto"
                >
                  <img
                    src={pl.coverUrl || PLACEHOLDER}
                    alt=""
                    loading="lazy"
                    className="aspect-[16/10] w-full rounded-lg bg-surface object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = PLACEHOLDER;
                    }}
                  />
                  <h4 className="mt-2.5 truncate text-sm font-semibold text-white">{pl.title}</h4>
                  <p className="mt-0.5 line-clamp-2 text-xs text-zinc-500">{pl.description}</p>
                </Link>
              ))}
          </div>
        </Section>
      )}

      {data.internationalTracks.length > 0 && (
        <Section title="Quốc tế đang hot" subtitle="Bảng xếp hạng toàn cầu của Deezer" to="/charts">
          <div className={railGrid5}>
            {data.internationalTracks.slice(0, 10).map((track, idx) => (
              <TrackCard key={track.id} track={track} queue={data.internationalTracks} index={idx} onAddToPlaylist={setPickerTrack} />
            ))}
          </div>
        </Section>
      )}

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
      <CopyrightReportModal track={reportTrack} onClose={() => setReportTrack(null)} />
    </div>
  );
};

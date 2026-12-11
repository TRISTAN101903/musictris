import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface Stats {
  totalPlays: number;
  totalMinutes: number;
  uniqueTracks: number;
  uniqueArtists: number;
  topTracks: { trackId: string; title: string; coverUrl: string | null; artistName: string; plays: number }[];
  topArtists: { artistId: string; name: string; avatarUrl: string | null; plays: number }[];
  topGenres: { name: string; plays: number }[];
  byHour: number[];
  last30: { date: string; plays: number }[];
}

const FALLBACK = '/covers/placeholder.svg';

const Bars: React.FC<{ values: number[]; labels?: (i: number) => string }> = ({ values, labels }) => {
  const max = Math.max(1, ...values);
  return (
    <div className="flex h-28 items-end gap-[3px]">
      {values.map((v, i) => (
        <div key={i} className="group relative flex-1" title={`${labels ? labels(i) : i}: ${v} lượt`}>
          <div
            className="w-full rounded-sm bg-violet-400/80"
            style={{ height: `${Math.max(3, (v / max) * 100)}%`, opacity: v === 0 ? 0.25 : 1 }}
          />
        </div>
      ))}
    </div>
  );
};

export const StatsPage: React.FC = () => {
  const { user, openAuthModal } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!user) return;
    apiRequest<Stats>('/library/stats')
      .then(setStats)
      .catch(() => setError(true));
  }, [user]);

  if (!user) {
    return (
      <div className="py-16 text-center">
        <h1 className="text-2xl font-extrabold text-white">Thống kê nghe nhạc</h1>
        <p className="mt-2 text-sm text-zinc-400">Đăng nhập để xem bạn nghe gì nhiều nhất.</p>
        <button onClick={openAuthModal} className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-bold text-zinc-950">
          Đăng nhập
        </button>
      </div>
    );
  }
  if (error) return <div className="py-16 text-center text-sm text-zinc-400">Chưa tải được thống kê. Thử lại sau.</div>;
  if (!stats) return <div className="py-16 text-center text-sm text-zinc-400">Đang tính…</div>;
  if (stats.totalPlays === 0) {
    return (
      <div className="py-16 text-center">
        <h1 className="text-2xl font-extrabold text-white">Thống kê nghe nhạc</h1>
        <p className="mt-2 text-sm text-zinc-400">Chưa có lượt nghe nào. Nghe vài bài rồi quay lại nhé.</p>
        <Link to="/" className="mt-4 inline-block rounded-full bg-white px-5 py-2 text-sm font-bold text-zinc-950">
          Về trang chủ
        </Link>
      </div>
    );
  }

  const hours = Math.floor(stats.totalMinutes / 60);
  const mins = stats.totalMinutes % 60;
  const maxGenre = Math.max(1, ...stats.topGenres.map((g) => g.plays));
  const peakHour = stats.byHour.indexOf(Math.max(...stats.byHour));

  return (
    <div className="space-y-8 pb-8">
      <div>
        <h1 className="text-3xl font-extrabold text-white">Thống kê nghe nhạc</h1>
        <p className="mt-1 text-sm text-zinc-400">Tính từ các bài bạn đã nghe trong MUNICTRIS.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Lượt nghe', stats.totalPlays.toLocaleString('vi-VN')],
          ['Thời gian nghe', hours > 0 ? `${hours} giờ ${mins} phút` : `${mins} phút`],
          ['Bài khác nhau', stats.uniqueTracks.toLocaleString('vi-VN')],
          ['Nghệ sĩ', stats.uniqueArtists.toLocaleString('vi-VN')],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="text-xs text-zinc-400">{label}</div>
            <div className="mt-1 text-xl font-extrabold text-white">{value}</div>
          </div>
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-lg font-bold text-white">30 ngày gần đây</h2>
        <Bars values={stats.last30.map((d) => d.plays)} labels={(i) => stats.last30[i].date} />
      </section>

      <section>
        <h2 className="mb-1 text-lg font-bold text-white">Giờ bạn hay nghe nhạc</h2>
        <p className="mb-3 text-xs text-zinc-400">Nghe nhiều nhất lúc {peakHour}:00 (giờ Việt Nam)</p>
        <Bars values={stats.byHour} labels={(i) => `${i}:00`} />
        <div className="mt-1 flex justify-between text-[10px] text-zinc-500">
          <span>0h</span>
          <span>6h</span>
          <span>12h</span>
          <span>18h</span>
          <span>23h</span>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold text-white">Bài nghe nhiều nhất</h2>
        <div className="space-y-2">
          {stats.topTracks.map((t, i) => (
            <div key={t.trackId} className="flex items-center gap-3">
              <span className="w-5 text-right text-sm font-bold text-zinc-500">{i + 1}</span>
              <img src={t.coverUrl || FALLBACK} onError={(e) => ((e.target as HTMLImageElement).src = FALLBACK)} alt="" className="h-11 w-11 rounded-md object-cover" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-white">{t.title}</div>
                <div className="truncate text-xs text-zinc-400">{t.artistName}</div>
              </div>
              <span className="text-xs text-zinc-400">{t.plays} lượt</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold text-white">Nghệ sĩ nghe nhiều nhất</h2>
        <div className="space-y-2">
          {stats.topArtists.map((a, i) => (
            <Link key={a.artistId} to={`/artist/${a.artistId}`} className="flex items-center gap-3">
              <span className="w-5 text-right text-sm font-bold text-zinc-500">{i + 1}</span>
              <img src={a.avatarUrl || FALLBACK} onError={(e) => ((e.target as HTMLImageElement).src = FALLBACK)} alt="" className="h-11 w-11 rounded-full object-cover" />
              <div className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{a.name}</div>
              <span className="text-xs text-zinc-400">{a.plays} lượt</span>
            </Link>
          ))}
        </div>
      </section>

      {stats.topGenres.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold text-white">Thể loại</h2>
          <div className="space-y-2">
            {stats.topGenres.map((g) => (
              <div key={g.name}>
                <div className="mb-1 flex justify-between text-xs text-zinc-300">
                  <span>{g.name}</span>
                  <span>{g.plays}</span>
                </div>
                <div className="h-2 rounded-full bg-white/10">
                  <div className="h-2 rounded-full bg-violet-400/80" style={{ width: `${(g.plays / maxGenre) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { DownloadCloud, HardDrive, Pause, Play, RefreshCw, ShieldAlert, Trash2, WifiOff } from 'lucide-react';
import { apiRequest, formatBytes, qualityLabel } from '../api/client';
import {
  deleteOfflineDownload,
  getStorageEstimate,
  listOfflineDownloads,
  pauseOfflineDownload,
  startOrResumeOfflineDownload,
} from '../audio/offlineStore';
import { QualityBadge } from '../components/QualityBadge';
import { usePlayer } from '../context/PlayerContext';
import type { OfflineDownloadEntry, QualityTier, Track } from '../types/music';

export const OfflinePage: React.FC = () => {
  const [downloads, setDownloads] = useState<OfflineDownloadEntry[]>([]);
  const [catalogTracks, setCatalogTracks] = useState<Track[]>([]);
  const [storage, setStorage] = useState({ usedBytes: 0, quotaBytes: 0 });
  const [downloadQuality, setDownloadQuality] = useState<Exclude<QualityTier, 'auto'>>('high');
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const { playTrack } = usePlayer();

  const refresh = async () => {
    const [list, est] = await Promise.all([listOfflineDownloads(), getStorageEstimate()]);
    setDownloads(list);
    setStorage(est);
  };

  useEffect(() => {
    void refresh();
    apiRequest<{ tracks: Track[] }>('/tracks?limit=30')
      .then((r) => setCatalogTracks(r.tracks))
      .catch(() => {});

    const onNet = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    return () => {
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
    };
  }, []);

  const handleStart = async (track: Track) => {
    const tier = track.sources.some((s) => s.qualityTier === downloadQuality)
      ? downloadQuality
      : track.maxQuality;
    await startOrResumeOfflineDownload(track, tier, (entry) => {
      setDownloads((prev) => {
        const rest = prev.filter((x) => x.trackId !== entry.trackId);
        return [entry, ...rest];
      });
    });
    void refresh();
  };

  const handleDelete = async (trackId: string) => {
    await deleteOfflineDownload(trackId);
    await refresh();
  };

  const offlineReadyTracks = downloads
    .filter((d) => d.status === 'completed')
    .map((d) => d.track);

  const totalDownloadedBytes = downloads.reduce((acc, d) => acc + d.downloadedBytes, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-obsidian/90 p-6">
        <div>
          <div className="inline-flex items-center gap-2 font-mono text-xs font-bold text-cyan-300">
            {isOnline ? <DownloadCloud className="h-4 w-4" /> : <WifiOff className="h-4 w-4 text-amber-300" />}
            {isOnline ? 'ONLINE · OFFLINE CACHE SYNC' : 'OFFLINE MODE · ĐANG PHÁT TỪ CACHE CỤC BỘ'}
          </div>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-white">Nhạc Offline</h1>
          <p className="mt-1 text-xs text-slate-400">
            Chỉ cho phép tải những bài hát có giấy phép Creative Commons hoặc được nghệ sĩ cho phép tải xuống.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-2xl border border-white/10 bg-amoled px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <HardDrive className="h-4 w-4 text-purple-300" />
              <span>Đã dùng: {formatBytes(totalDownloadedBytes)}</span>
              {storage.quotaBytes > 0 && (
                <span className="font-mono text-[11px] text-slate-500">
                  (Khả dụng trình duyệt: {formatBytes(storage.quotaBytes)})
                </span>
              )}
            </div>
          </div>

          <select
            value={downloadQuality}
            onChange={(e) => setDownloadQuality(e.target.value as any)}
            className="rounded-xl border border-white/15 bg-amoled px-3 py-2.5 font-mono text-xs font-bold text-white outline-none"
          >
            <option value="standard">Tải Standard</option>
            <option value="high">Tải High Quality</option>
            <option value="lossless">Tải Lossless FLAC (nếu có)</option>
            <option value="hi_res">Tải Hi-Res 24-bit (nếu có)</option>
          </select>
        </div>
      </div>

      {/* Download Manager List */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-white">
          Trình quản lý tệp tải ({downloads.length})
        </h2>

        {downloads.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-obsidian/50 p-6 text-center text-xs text-slate-400">
            Chưa có bài hát nào được lưu offline. Chọn bài hát bên dưới để tải về nghe không cần mạng.
          </div>
        ) : (
          downloads.map((d) => (
            <div
              key={d.trackId}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-obsidian p-4"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <img
                  src={d.track.coverUrl || '/covers/hub-indie.svg'}
                  alt={d.track.title}
                  className="h-12 w-12 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-bold text-white">{d.track.title}</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                      {qualityLabel(d.qualityTier)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-3 text-xs text-slate-400">
                    <span>{d.track.artistName}</span>
                    <span className="font-mono">
                      {formatBytes(d.downloadedBytes)}
                      {d.totalBytes > 0 ? ` / ${formatBytes(d.totalBytes)}` : ''}
                    </span>
                    <span className="font-mono text-purple-300">{d.status.toUpperCase()}</span>
                  </div>
                  {d.status === 'downloading' && (
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full bg-gradient-to-r from-purple-electric to-cyan-prism transition-all"
                        style={{ width: `${d.progress}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {d.status === 'completed' && (
                  <button
                    onClick={() =>
                      void playTrack(
                        d.track,
                        offlineReadyTracks,
                        offlineReadyTracks.findIndex((t) => t.id === d.trackId),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-electric to-pink-neon px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" /> Phát Offline
                  </button>
                )}
                {d.status === 'downloading' && (
                  <button
                    onClick={() => pauseOfflineDownload(d.trackId)}
                    className="rounded-xl border border-white/15 p-2 text-amber-300 hover:bg-white/10"
                    title="Tạm dừng"
                  >
                    <Pause className="h-4 w-4" />
                  </button>
                )}
                {(d.status === 'paused' || d.status === 'error') && (
                  <button
                    onClick={() => void handleStart(d.track)}
                    className="rounded-xl border border-white/15 p-2 text-cyan-300 hover:bg-white/10"
                    title="Tiếp tục / Tải lại"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                )}
                <button
                  onClick={() => void handleDelete(d.trackId)}
                  className="rounded-xl border border-white/15 p-2 text-rose-400 hover:bg-rose-500/15"
                  title="Xóa tệp offline"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </section>

      {/* Catalog eligible for download */}
      {isOnline && catalogTracks.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-white">
            Kho nhạc sẵn sàng tải xuống hợp pháp
          </h2>
          <div className="grid gap-2.5 md:grid-cols-2">
            {catalogTracks.map((tr) => {
              const downloaded = downloads.some((d) => d.trackId === tr.id && d.status === 'completed');
              return (
                <div
                  key={tr.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-obsidian/80 p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={tr.coverUrl || '/covers/hub-indie.svg'}
                      alt={tr.title}
                      className="h-11 w-11 rounded-lg object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-white">{tr.title}</span>
                        <QualityBadge track={tr} />
                      </div>
                      <div className="truncate text-xs text-slate-400">
                        {tr.artistName} · {tr.licenseName}
                      </div>
                    </div>
                  </div>

                  {tr.allowDownload ? (
                    <button
                      disabled={downloaded}
                      onClick={() => void handleStart(tr)}
                      className={`shrink-0 rounded-xl px-3 py-2 text-xs font-bold ${
                        downloaded
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 hover:bg-cyan-500/30'
                      }`}
                    >
                      {downloaded ? 'Đã lưu' : 'Tải về'}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <ShieldAlert className="h-3.5 w-3.5" /> Chỉ stream
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

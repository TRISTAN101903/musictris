import React, { useEffect, useState } from 'react';
import { Globe2, Loader2, PlusCircle, Search, ShieldCheck } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest, formatDuration } from '../api/client';
import { CopyrightReportModal } from '../components/CopyrightReportModal';
import { PlaylistPickerModal } from '../components/PlaylistPickerModal';
import { TrackRow } from '../components/TrackRow';
import { usePlayer } from '../context/PlayerContext';
import type { Album, Artist, ProviderSearchResult, Track } from '../types/music';

export const SearchPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const initialQ = params.get('q') || '';
  const [query, setQuery] = useState(initialQ);
  const [includeExternal, setIncludeExternal] = useState(true);
  const [loading, setLoading] = useState(false);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [externalResults, setExternalResults] = useState<ProviderSearchResult[]>([]);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [reportTrack, setReportTrack] = useState<Track | null>(null);

  const { playTrack } = usePlayer();

  const runSearch = async (qStr: string, ext: boolean) => {
    setLoading(true);
    try {
      if (!qStr.trim()) {
        const res = await apiRequest<{ tracks: Track[] }>('/tracks?limit=30');
        setTracks(res.tracks);
        setArtists([]);
        setAlbums([]);
        setExternalResults([]);
      } else {
        const res = await apiRequest<{
          tracks: Track[];
          artists: Artist[];
          albums: Album[];
          externalResults: ProviderSearchResult[];
        }>(`/search?q=${encodeURIComponent(qStr.trim())}&external=${ext ? 'true' : 'false'}`);
        setTracks(res.tracks);
        setArtists(res.artists);
        setAlbums(res.albums);
        setExternalResults(res.externalResults);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const q = params.get('q') || '';
    setQuery(q);
    void runSearch(q, includeExternal);
  }, [params, includeExternal]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setParams(query.trim() ? { q: query.trim() } : {});
  };

  const handleImportAndPlay = async (item: ProviderSearchResult) => {
    setImportingId(item.providerTrackId);
    try {
      const res = await apiRequest<{ track: Track }>('/catalog/import-provider-track', {
        method: 'POST',
        body: JSON.stringify({
          providerId: item.providerId,
          providerTrackId: item.providerTrackId,
        }),
      });
      await playTrack(res.track, [res.track, ...tracks], 0);
    } finally {
      setImportingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="rounded-3xl border border-white/10 bg-obsidian/90 p-5 sm:p-6">
        <h1 className="font-display text-2xl font-extrabold text-white">
          Tìm kiếm kho nhạc MUNICTRIS
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Tìm kiếm bài hát, nghệ sĩ, album trong thư viện và truy vấn trực tiếp các nguồn bản quyền mở.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nhập tên bài hát, nghệ sĩ, thể loại (ví dụ: synthwave, acoustic, lofi, flac)..."
              className="w-full rounded-xl border border-white/10 bg-amoled py-2.5 pl-10 pr-4 text-sm text-white outline-none focus:border-purple-electric"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-gradient-to-r from-purple-electric to-pink-neon px-6 py-2.5 text-sm font-bold text-white shadow-glow"
          >
            Tìm kiếm
          </button>
        </form>

        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={includeExternal}
            onChange={(e) => setIncludeExternal(e.target.checked)}
            className="accent-cyan-prism"
          />
          <span>Mở rộng tìm kiếm trực tiếp qua Internet Archive CC & Jamendo Adapter</span>
        </label>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-cyan-300">
          <Loader2 className="h-5 w-5 animate-spin" /> Đang tìm kiếm dữ liệu thực tế...
        </div>
      )}

      {!loading && artists.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-lg font-bold text-white">Nghệ sĩ</h2>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {artists.map((a) => (
              <Link
                key={a.id}
                to={`/artist/${a.id}`}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-obsidian p-3 hover:border-purple-electric/50"
              >
                <img
                  src={a.avatarUrl || '/covers/hub-indie.svg'}
                  alt={a.name}
                  className="h-12 w-12 rounded-full object-cover"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-white">{a.name}</div>
                  <div className="text-xs text-slate-400">{a.country}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!loading && albums.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-lg font-bold text-white">Album</h2>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {albums.map((al) => (
              <Link
                key={al.id}
                to={`/album/${al.id}`}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-obsidian p-3 hover:border-cyan-400/50"
              >
                <img
                  src={al.coverUrl || '/covers/hub-indie.svg'}
                  alt={al.title}
                  className="h-12 w-12 rounded-lg object-cover"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-white">{al.title}</div>
                  <div className="truncate text-xs text-slate-400">{al.artistName}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!loading && (
        <section>
          <h2 className="mb-3 font-display text-lg font-bold text-white">
            {query.trim() ? `Kết quả trong Catalog (${tracks.length})` : `Toàn bộ Music Catalog (${tracks.length})`}
          </h2>
          <div className="space-y-2.5">
            {tracks.map((tr, idx) => (
              <TrackRow
                key={tr.id}
                track={tr}
                queue={tracks}
                index={idx}
                onAddToPlaylist={setPickerTrack}
                onReport={setReportTrack}
              />
            ))}
            {tracks.length === 0 && (
              <p className="rounded-2xl border border-white/10 bg-obsidian p-6 text-center text-sm text-slate-400">
                Không tìm thấy bài hát khớp trong Catalog nội bộ.
              </p>
            )}
          </div>
        </section>
      )}

      {!loading && externalResults.length > 0 && (
        <section>
          <div className="mb-3 flex items-center gap-2">
            <Globe2 className="h-5 w-5 text-cyan-300" />
            <h2 className="font-display text-lg font-bold text-white">
              Kết quả trực tiếp từ Provider ({externalResults.length})
            </h2>
          </div>
          <div className="space-y-2.5">
            {externalResults.map((item) => (
              <div
                key={`${item.providerId}-${item.providerTrackId}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/20 bg-obsidian/90 p-3.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <img
                    src={item.coverUrl || '/covers/hub-indie.svg'}
                    alt={item.title}
                    className="h-12 w-12 rounded-xl object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/covers/hub-indie.svg';
                    }}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">{item.title}</div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>{item.artistName}</span>
                      <span>·</span>
                      <span className="font-mono">{formatDuration(item.durationSec)}</span>
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <ShieldCheck className="h-3.5 w-3.5" /> {item.license.licenseName}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  disabled={importingId === item.providerTrackId}
                  onClick={() => void handleImportAndPlay(item)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-50"
                >
                  {importingId === item.providerTrackId ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <PlusCircle className="h-4 w-4" />
                  )}
                  Import & Phát ngay
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
      <CopyrightReportModal track={reportTrack} onClose={() => setReportTrack(null)} />
    </div>
  );
};

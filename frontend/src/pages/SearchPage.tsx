import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Loader2, Play, PlusCircle, Search, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest, displayDuration } from '../api/client';
import { CopyrightReportModal } from '../components/CopyrightReportModal';
import { PlaylistPickerModal } from '../components/PlaylistPickerModal';
import { TrackRow } from '../components/TrackRow';
import { usePlayer } from '../context/PlayerContext';
import type { Album, Artist, MoodHub, ProviderSearchResult, Track } from '../types/music';

type Filter = 'all' | 'tracks' | 'artists' | 'albums';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'tracks', label: 'Bài hát' },
  { id: 'artists', label: 'Nghệ sĩ' },
  { id: 'albums', label: 'Album' },
];

const PLACEHOLDER = '/covers/placeholder.svg';
const HISTORY_KEY = 'munictris.searchHistory';

function readHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}

function writeHistory(list: string[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {
    /* trình duyệt chặn lưu: bỏ qua */
  }
}

export const SearchPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const urlQ = params.get('q') || '';
  const [query, setQuery] = useState(urlQ);
  const [filter, setFilter] = useState<Filter>('all');
  const [includeExternal, setIncludeExternal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [externalResults, setExternalResults] = useState<ProviderSearchResult[]>([]);
  const [hubs, setHubs] = useState<MoodHub[]>([]);
  const [history, setHistory] = useState<string[]>(readHistory);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [reportTrack, setReportTrack] = useState<Track | null>(null);
  const reqId = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const { playTrack } = usePlayer();

  useEffect(() => {
    apiRequest<{ moodHubs: MoodHub[] }>('/mood-hubs')
      .then((r) => setHubs(r.moodHubs))
      .catch(() => undefined);
  }, []);

  // Gõ tới đâu tìm tới đó (chờ 350ms sau lần gõ cuối); bỏ qua kết quả cũ nếu đã có lần tìm mới hơn
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      reqId.current += 1;
      setTracks([]);
      setArtists([]);
      setAlbums([]);
      setExternalResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const id = ++reqId.current;
    const t = window.setTimeout(async () => {
      try {
        const res = await apiRequest<{
          tracks: Track[];
          artists: Artist[];
          albums: Album[];
          externalResults: ProviderSearchResult[];
        }>(`/search?q=${encodeURIComponent(q)}&external=${includeExternal ? 'true' : 'false'}`);
        if (id !== reqId.current) return;
        setTracks(res.tracks);
        setArtists(res.artists);
        setAlbums(res.albums);
        setExternalResults(res.externalResults);
        setParams({ q }, { replace: true });
      } catch {
        if (id === reqId.current) {
          setTracks([]);
          setArtists([]);
          setAlbums([]);
          setExternalResults([]);
        }
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    }, 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, includeExternal]);

  // Từ ô tìm kiếm trên thanh đầu trang (?q=...) vào trang này
  useEffect(() => {
    if (urlQ && urlQ !== query.trim()) setQuery(urlQ);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQ]);

  const remember = (q: string) => {
    const t = q.trim();
    if (!t) return;
    const next = [t, ...history.filter((h) => h.toLowerCase() !== t.toLowerCase())].slice(0, 8);
    setHistory(next);
    writeHistory(next);
  };

  const clear = () => {
    setQuery('');
    setParams({}, { replace: true });
    inputRef.current?.focus();
  };

  const handleImportAndPlay = async (item: ProviderSearchResult) => {
    setImportingId(item.providerTrackId);
    try {
      const res = await apiRequest<{ track: Track }>('/catalog/import-provider-track', {
        method: 'POST',
        body: JSON.stringify({ providerId: item.providerId, providerTrackId: item.providerTrackId }),
      });
      await playTrack(res.track, [res.track, ...tracks], 0);
    } finally {
      setImportingId(null);
    }
  };

  const hasQuery = query.trim().length > 0;
  const noResults = hasQuery && !loading && !tracks.length && !artists.length && !albums.length && !externalResults.length;

  // "Kết quả hàng đầu": nghệ sĩ trùng tên nhất, không thì bài đầu tiên
  const top = useMemo(() => {
    const q = query.trim().toLowerCase();
    const exact = artists.find((a) => a.name.toLowerCase() === q) || artists.find((a) => a.name.toLowerCase().startsWith(q));
    if (exact) return { kind: 'artist' as const, artist: exact };
    if (tracks[0]) return { kind: 'track' as const, track: tracks[0] };
    if (artists[0]) return { kind: 'artist' as const, artist: artists[0] };
    return null;
  }, [artists, tracks, query]);

  const showTracks = filter === 'all' || filter === 'tracks';
  const showArtists = filter === 'all' || filter === 'artists';
  const showAlbums = filter === 'all' || filter === 'albums';
  const trackList = filter === 'all' ? tracks.slice(0, 5) : tracks;

  return (
    <div className="space-y-6">
      {/* Ô tìm kiếm lớn */}
      <div className="sticky top-[57px] z-20 -mx-4 bg-amoled px-4 pb-3 pt-1 sm:mx-0 sm:px-0">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && remember(query)}
            placeholder="Bạn muốn nghe gì?"
            enterKeyHint="search"
            autoFocus
            className="w-full rounded-full bg-white/10 py-3 pl-12 pr-12 text-[15px] text-white placeholder-zinc-500 outline-none transition focus:bg-white/15 focus:ring-1 focus:ring-white/30 [&::-webkit-search-cancel-button]:hidden"
          />
          {hasQuery && (
            <button
              onClick={clear}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-zinc-400 hover:text-white"
              aria-label="Xoá"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {hasQuery && (
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  filter === f.id ? 'bg-white text-zinc-950' : 'bg-white/10 text-zinc-200 hover:bg-white/15'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Chưa gõ gì: lịch sử + duyệt theo chủ đề */}
      {!hasQuery && (
        <>
          {history.length > 0 && (
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-base font-bold text-white">Tìm gần đây</h2>
                <button
                  onClick={() => {
                    setHistory([]);
                    writeHistory([]);
                  }}
                  className="text-xs font-semibold text-zinc-400 hover:text-white"
                >
                  Xoá
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {history.map((h) => (
                  <button
                    key={h}
                    onClick={() => setQuery(h)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-sm text-zinc-200 hover:bg-white/15"
                  >
                    <Clock className="h-3.5 w-3.5 text-zinc-500" /> {h}
                  </button>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="mb-3 text-base font-bold text-white">Duyệt tất cả</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {hubs.map((hub) => (
                <Link
                  key={hub.id}
                  to={`/moods/${hub.slug}`}
                  className="relative h-24 overflow-hidden rounded-xl p-3 sm:h-28"
                  style={{ backgroundColor: hub.accentColor || '#2a2a33' }}
                >
                  <span className="relative z-10 text-base font-bold leading-tight text-white drop-shadow">{hub.title}</span>
                  <img
                    src={hub.coverUrl || `/covers/hub-${hub.slug}.svg`}
                    alt=""
                    loading="lazy"
                    className="absolute -bottom-2 -right-3 h-20 w-20 rotate-[22deg] rounded-md object-cover shadow-lg"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                </Link>
              ))}
            </div>
          </section>
        </>
      )}

      {hasQuery && loading && (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-400">
          <Loader2 className="h-5 w-5 animate-spin" /> Đang tìm...
        </div>
      )}

      {noResults && (
        <div className="py-12 text-center">
          <p className="text-lg font-bold text-white">Không tìm thấy “{query.trim()}”</p>
          <p className="mt-1 text-sm text-zinc-500">Kiểm tra chính tả, thử từ khoá khác, hoặc kiểm tra kết nối mạng.</p>
        </div>
      )}

      {hasQuery && !loading && (
        <>
          {filter === 'all' && top && (
            <section>
              <h2 className="mb-3 text-xl font-bold text-white">Kết quả hàng đầu</h2>
              {top.kind === 'artist' ? (
                <Link
                  to={`/artist/${top.artist.id}`}
                  className="flex max-w-md items-center gap-4 rounded-2xl bg-obsidian p-5 transition hover:bg-surface"
                >
                  <img
                    src={top.artist.avatarUrl || PLACEHOLDER}
                    alt={top.artist.name}
                    className="h-24 w-24 shrink-0 rounded-full bg-surface object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = PLACEHOLDER;
                    }}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-2xl font-extrabold text-white">{top.artist.name}</div>
                    <span className="mt-2 inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-zinc-200">
                      Nghệ sĩ
                    </span>
                  </div>
                </Link>
              ) : (
                <button
                  onClick={() => void playTrack(top.track, tracks, 0)}
                  className="group relative flex w-full max-w-md items-center gap-4 rounded-2xl bg-obsidian p-5 text-left transition hover:bg-surface"
                >
                  <img
                    src={top.track.coverUrl || PLACEHOLDER}
                    alt={top.track.title}
                    className="h-24 w-24 shrink-0 rounded-lg bg-surface object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = PLACEHOLDER;
                    }}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-2xl font-extrabold text-white">{top.track.title}</div>
                    <div className="mt-1 truncate text-sm text-zinc-400">
                      Bài hát · {top.track.artistName} · {displayDuration(top.track)}
                    </div>
                  </div>
                  <span className="absolute bottom-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-white text-zinc-950 md:opacity-0 md:transition md:group-hover:opacity-100">
                    <Play className="h-5 w-5 fill-current" />
                  </span>
                </button>
              )}
            </section>
          )}

          {showTracks && tracks.length > 0 && (
            <section>
              <h2 className="mb-2 text-xl font-bold text-white">Bài hát</h2>
              <div>
                {trackList.map((tr, idx) => (
                  <TrackRow
                    key={tr.id}
                    track={tr}
                    queue={tracks}
                    index={idx}
                    onAddToPlaylist={setPickerTrack}
                    onReport={setReportTrack}
                  />
                ))}
              </div>
              {filter === 'all' && tracks.length > 5 && (
                <button onClick={() => setFilter('tracks')} className="mt-2 text-sm font-semibold text-zinc-400 hover:text-white">
                  Xem thêm {tracks.length - 5} bài
                </button>
              )}
            </section>
          )}

          {showArtists && artists.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-bold text-white">Nghệ sĩ</h2>
              <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 lg:grid-cols-6">
                {artists.map((a) => (
                  <Link key={a.id} to={`/artist/${a.id}`} className="group w-28 shrink-0 text-center sm:w-auto">
                    <img
                      src={a.avatarUrl || PLACEHOLDER}
                      alt={a.name}
                      loading="lazy"
                      className="aspect-square w-full rounded-full bg-surface object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = PLACEHOLDER;
                      }}
                    />
                    <div className="mt-2 truncate text-sm font-semibold text-white group-hover:underline">{a.name}</div>
                    <div className="text-[11px] text-zinc-500">Nghệ sĩ</div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {showAlbums && albums.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-bold text-white">Album</h2>
              <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 lg:grid-cols-6">
                {albums.map((al) => (
                  <Link
                    key={al.id}
                    to={`/album/${al.id}`}
                    className="w-36 shrink-0 rounded-xl bg-obsidian p-3 transition hover:bg-surface sm:w-auto"
                  >
                    <img
                      src={al.coverUrl || PLACEHOLDER}
                      alt={al.title}
                      loading="lazy"
                      className="aspect-square w-full rounded-lg bg-surface object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = PLACEHOLDER;
                      }}
                    />
                    <div className="mt-2 truncate text-sm font-semibold text-white">{al.title}</div>
                    <div className="truncate text-xs text-zinc-500">
                      {al.releaseYear ? `${al.releaseYear} · ` : ''}
                      {al.artistName}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {externalResults.length > 0 && (
            <section>
              <h2 className="mb-2 text-xl font-bold text-white">Nhạc Creative Commons</h2>
              <div>
                {externalResults.map((item) => (
                  <div
                    key={`${item.providerId}-${item.providerTrackId}`}
                    className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 hover:bg-white/5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <img
                        src={item.coverUrl || PLACEHOLDER}
                        alt={item.title}
                        className="h-12 w-12 rounded-md bg-surface object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = PLACEHOLDER;
                        }}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-white">{item.title}</div>
                        <div className="truncate text-xs text-zinc-500">
                          {item.artistName} · {item.license.licenseName}
                        </div>
                      </div>
                    </div>
                    <button
                      disabled={importingId === item.providerTrackId}
                      onClick={() => void handleImportAndPlay(item)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-50"
                    >
                      {importingId === item.providerTrackId ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <PlusCircle className="h-4 w-4" />
                      )}
                      Thêm &amp; phát
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {hasQuery && (
        <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-500">
          <input
            type="checkbox"
            checked={includeExternal}
            onChange={(e) => setIncludeExternal(e.target.checked)}
            className="accent-white"
          />
          <span>Gồm cả nhạc Creative Commons (Internet Archive, Jamendo)</span>
        </label>
      )}

      <PlaylistPickerModal track={pickerTrack} onClose={() => setPickerTrack(null)} />
      <CopyrightReportModal track={reportTrack} onClose={() => setReportTrack(null)} />
    </div>
  );
};

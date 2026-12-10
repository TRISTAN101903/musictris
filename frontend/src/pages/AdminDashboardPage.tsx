import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Database,
  FileCheck2,
  FolderCog,
  RefreshCw,
  Shield,
  Trash2,
  UploadCloud,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { MoodHub, Track } from '../types/music';

export const AdminDashboardPage: React.FC = () => {
  const { user, openAuthModal } = useAuth();
  const [tab, setTab] = useState<'overview' | 'upload' | 'catalog' | 'hubs' | 'providers' | 'reports' | 'users' | 'logs'>('overview');
  const [overview, setOverview] = useState<any>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [hubs, setHubs] = useState<MoodHub[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [streamErrors, setStreamErrors] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  // Upload track form state
  const [title, setTitle] = useState('');
  const [artistName, setArtistName] = useState('');
  const [albumTitle, setAlbumTitle] = useState('');
  const [genre, setGenre] = useState('V-Pop');
  const [language, setLanguage] = useState('Vietnamese');
  const [chartRegion, setChartRegion] = useState('vn');
  const [licenseName, setLicenseName] = useState('Artist Direct Distribution License');
  const [allowDownload, setAllowDownload] = useState(true);
  const [rightsAttestation, setRightsAttestation] = useState(false);
  const [lyricsText, setLyricsText] = useState('');
  const [lyricsLicensed, setLyricsLicensed] = useState(false);
  const [hubSlugs, setHubSlugs] = useState('v-pop-hot');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Selected hub edit state
  const [selectedHub, setSelectedHub] = useState<string>('');
  const [hubTrackToAdd, setHubTrackToAdd] = useState<string>('');

  const loadAll = async () => {
    if (!user || !['admin', 'moderator', 'artist'].includes(user.role)) return;
    try {
      const [ov, tr, mh, pr, rp, se] = await Promise.all([
        apiRequest('/admin/overview'),
        apiRequest<{ tracks: Track[] }>('/tracks?limit=100'),
        apiRequest<{ moodHubs: MoodHub[] }>('/mood-hubs'),
        apiRequest<{ providers: any[] }>('/admin/providers'),
        apiRequest<{ reports: any[] }>('/admin/reports'),
        apiRequest<{ errors: any[] }>('/admin/stream-errors'),
      ]);
      setOverview(ov);
      setTracks(tr.tracks);
      setHubs(mh.moodHubs);
      if (mh.moodHubs[0] && !selectedHub) setSelectedHub(mh.moodHubs[0].id);
      if (tr.tracks[0] && !hubTrackToAdd) setHubTrackToAdd(tr.tracks[0].id);
      setProviders(pr.providers);
      setReports(rp.reports);
      setStreamErrors(se.errors);

      if (user.role === 'admin') {
        const [us, al] = await Promise.all([
          apiRequest<{ users: any[] }>('/admin/users'),
          apiRequest<{ logs: any[] }>('/admin/audit-logs'),
        ]);
        setUsersList(us.users);
        setAuditLogs(al.logs);
      }
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : 'Không tải được dữ liệu Admin');
    }
  };

  useEffect(() => {
    void loadAll();
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-white/10 bg-obsidian p-8 text-center">
        <Shield className="mx-auto h-10 w-10 text-cyan-300" />
        <h1 className="mt-3 font-display text-2xl font-bold text-white">Admin & Creator Studio</h1>
        <p className="mt-1 text-xs text-slate-400">Vui lòng đăng nhập bằng tài khoản Admin hoặc Artist.</p>
        <button
          onClick={openAuthModal}
          className="mt-4 rounded-full bg-purple-electric px-6 py-2.5 text-xs font-bold text-white"
        >
          Đăng nhập
        </button>
      </div>
    );
  }

  if (!['admin', 'moderator', 'artist'].includes(user.role)) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-rose-500/30 bg-obsidian p-8 text-center">
        <h1 className="font-display text-xl font-bold text-white">Không đủ quyền truy cập</h1>
        <p className="mt-2 text-xs text-slate-400">
          Tài khoản hiện tại có vai trò <code className="text-cyan-300">{user.role}</code>. Chỉ Admin, Moderator hoặc Artist mới có quyền vào Studio.
        </p>
      </div>
    );
  }

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!audioFile) {
      setErrMsg('Vui lòng chọn file nhạc để tải lên.');
      return;
    }
    setUploading(true);
    setErrMsg('');
    setStatusMsg('');
    try {
      const form = new FormData();
      form.append('audio', audioFile);
      if (coverFile) form.append('cover', coverFile);
      form.append('title', title);
      form.append('artistName', artistName);
      form.append('albumTitle', albumTitle);
      form.append('genre', genre);
      form.append('language', language);
      form.append('chartRegion', chartRegion);
      form.append('licenseName', licenseName);
      form.append('allowDownload', String(allowDownload));
      form.append('rightsAttestation', String(rightsAttestation));
      form.append('lyricsText', lyricsText);
      form.append('lyricsLicensed', String(lyricsLicensed));
      form.append('moodHubSlugs', hubSlugs);

      const res = await apiRequest<any>('/admin/tracks/upload', {
        method: 'POST',
        body: form,
      });
      setStatusMsg(
        `Đã tải lên thành công! Phát hiện chất lượng thật: ${res.inspected.maxQuality.toUpperCase()} (${res.inspected.codec}, ${
          res.inspected.bitDepth ? `${res.inspected.bitDepth}-bit/` : ''
        }${res.inspected.sampleRateHz || 44100}Hz). Fingerprinted: ${res.fingerprinted ? 'Có' : 'Chưa'}.`,
      );
      setTitle('');
      setAudioFile(null);
      setCoverFile(null);
      await loadAll();
    } catch (e2) {
      setErrMsg(e2 instanceof Error ? e2.message : 'Upload thất bại');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-cyan-500/30 bg-obsidian/95 p-6">
        <div>
          <span className="font-mono text-xs font-bold text-cyan-300">
            MUNICTRIS CONTROL PLANE · ROLE: {user.role.toUpperCase()}
          </span>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-white">Admin Dashboard</h1>
        </div>

        <button
          onClick={async () => {
            const res = await apiRequest<any>('/admin/identify/index', { method: 'POST' });
            setStatusMsg(`Đã lập chỉ mục fingerprint cho ${res.indexed}/${res.attempted} bài.`);
            await loadAll();
          }}
          className="inline-flex items-center gap-2 rounded-xl border border-purple-electric/40 bg-purple-electric/20 px-4 py-2 text-xs font-bold text-white hover:bg-purple-electric/30"
        >
          <Database className="h-4 w-4" /> Index Audio Fingerprints
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 p-3 text-xs text-emerald-200">
          {statusMsg}
        </div>
      )}
      {errMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs text-rose-200">
          {errMsg}
        </div>
      )}

      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {[
          { id: 'overview', label: 'Tổng quan', icon: Activity },
          { id: 'upload', label: 'Tải nhạc lên', icon: UploadCloud },
          { id: 'catalog', label: 'Kho nhạc', icon: FileCheck2 },
          { id: 'hubs', label: 'Mood Hubs', icon: FolderCog },
          { id: 'providers', label: 'Providers', icon: RefreshCw },
          { id: 'reports', label: `Báo cáo (${reports.filter((r) => r.status === 'open').length})`, icon: AlertTriangle },
          ...(user.role === 'admin'
            ? [
                { id: 'users', label: 'Người dùng', icon: Users },
                { id: 'logs', label: 'Nhật ký & Lỗi', icon: Shield },
              ]
            : []),
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id as any)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
              tab === id
                ? 'bg-gradient-to-r from-purple-electric to-cyan-prism text-white'
                : 'border border-white/10 bg-obsidian text-slate-300'
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && overview && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Bài hát Catalog', val: overview.counts.tracks },
              { label: 'Nghệ sĩ', val: overview.counts.artists },
              { label: 'Lượt nghe hợp lệ', val: overview.counts.validPlays },
              { label: 'Fingerprints đã index', val: overview.counts.indexedFingerprints },
              { label: 'Người dùng', val: overview.counts.users },
              { label: 'Albums', val: overview.counts.albums },
              { label: 'Báo cáo bản quyền mở', val: overview.counts.openReports },
              { label: 'Lỗi Streaming', val: overview.counts.streamErrors },
            ].map((c) => (
              <div key={c.label} className="rounded-2xl border border-white/10 bg-obsidian p-4">
                <div className="text-xs text-slate-400">{c.label}</div>
                <div className="mt-1 font-display text-2xl font-extrabold text-white">{c.val}</div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-white/10 bg-obsidian p-4 text-xs text-slate-300 space-y-1">
            <div>
              <strong>Database Driver:</strong> <code className="text-cyan-300">{overview.capabilities.dbClient}</code> ·{' '}
              <strong>Storage:</strong> <code className="text-cyan-300">{overview.capabilities.storageDriver}</code>
            </div>
            <div>
              <strong>FFmpeg Status:</strong>{' '}
              {overview.capabilities.ffmpeg.available ? (
                <span className="text-emerald-400">{overview.capabilities.ffmpeg.version}</span>
              ) : (
                <span className="text-amber-300">
                  Chưa cài FFmpeg (đang dùng pure-JS codec inspector + WASM MP3 decoder + Web Audio API fallback).
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'upload' && (
        <form onSubmit={handleUpload} className="max-w-2xl space-y-4 rounded-3xl border border-white/10 bg-obsidian p-6">
          <h2 className="font-display text-xl font-bold text-white">Tải bài hát mới (Kiểm tra chuẩn âm thanh thật)</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tên bài hát *"
              className="rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
            />
            <input
              required
              value={artistName}
              onChange={(e) => setArtistName(e.target.value)}
              placeholder="Nghệ sĩ *"
              className="rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
            />
            <input
              value={albumTitle}
              onChange={(e) => setAlbumTitle(e.target.value)}
              placeholder="Album (không bắt buộc)"
              className="rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
            />
            <input
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder="Thể loại (VD: V-Pop, Indie)"
              className="rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
            />
            <input
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder="Ngôn ngữ"
              className="rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
            />
            <select
              value={chartRegion}
              onChange={(e) => setChartRegion(e.target.value)}
              className="rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none"
            >
              <option value="vn">Việt Nam (V-Pop / VN Chart)</option>
              <option value="rap_viet">Rap Việt</option>
              <option value="kpop">K-Pop</option>
              <option value="global">Quốc tế (Global)</option>
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-300">File Audio (MP3, FLAC, WAV, OGG) *</label>
              <input
                type="file"
                required
                accept="audio/*"
                onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                className="mt-1 block w-full text-xs text-slate-300"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">Ảnh bìa (PNG, JPG)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setCoverFile(e.target.files?.[0] || null)}
                className="mt-1 block w-full text-xs text-slate-300"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={licenseName}
              onChange={(e) => setLicenseName(e.target.value)}
              placeholder="Tên giấy phép (VD: CC BY 4.0 / Artist Direct)"
              className="rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none"
            />
            <input
              value={hubSlugs}
              onChange={(e) => setHubSlugs(e.target.value)}
              placeholder="Mood Hub slugs (cách nhau dấu phẩy)"
              className="rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none"
            />
          </div>

          <textarea
            rows={3}
            value={lyricsText}
            onChange={(e) => setLyricsText(e.target.value)}
            placeholder="Lyrics (chỉ hiển thị nếu được cấp phép bên dưới)..."
            className="w-full rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none"
          />

          <div className="space-y-2 text-xs text-slate-300">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={allowDownload} onChange={(e) => setAllowDownload(e.target.checked)} className="accent-cyan-prism" />
              Cho phép người dùng tải xuống nghe Offline
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={lyricsLicensed} onChange={(e) => setLyricsLicensed(e.target.checked)} className="accent-cyan-prism" />
              Xác nhận lời bài hát có bản quyền hiển thị
            </label>
            <label className="flex items-center gap-2 font-semibold text-cyan-200">
              <input type="checkbox" required checked={rightsAttestation} onChange={(e) => setRightsAttestation(e.target.checked)} className="accent-pink-neon" />
              Tôi xác nhận có đầy đủ quyền sở hữu hoặc giấy phép phân phối hợp pháp cho bản thu này.
            </label>
          </div>

          <button
            disabled={uploading}
            type="submit"
            className="rounded-xl bg-gradient-to-r from-purple-electric via-pink-neon to-cyan-prism px-6 py-3 text-sm font-bold text-white shadow-glow disabled:opacity-60"
          >
            {uploading ? 'Đang kiểm tra codec & tải lên...' : 'Tải lên & Kiểm tra Audio Header'}
          </button>
        </form>
      )}

      {tab === 'catalog' && (
        <div className="space-y-2.5">
          {tracks.map((tr) => (
            <div key={tr.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-obsidian p-3.5">
              <div>
                <div className="font-bold text-white text-sm">{tr.title} — {tr.artistName}</div>
                <div className="font-mono text-[11px] text-slate-400">
                  {tr.maxQuality.toUpperCase()} ({tr.audioFormat} {tr.bitDepth ? `${tr.bitDepth}B` : `${tr.bitrateKbps || ''}k`}) · {tr.providerId} · {tr.copyrightStatus} · Plays: {tr.validPlays}
                </div>
              </div>
              {user.role === 'admin' && (
                <button
                  onClick={async () => {
                    await apiRequest(`/admin/tracks/${tr.id}`, { method: 'DELETE' });
                    await loadAll();
                  }}
                  className="rounded-lg border border-rose-500/30 p-2 text-rose-400 hover:bg-rose-500/15"
                  title="Xóa bài hát"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'hubs' && (
        <div className="space-y-4 rounded-2xl border border-white/10 bg-obsidian p-5">
          <h2 className="font-display text-lg font-bold text-white">Gán bài hát vào Mood Hubs</h2>
          <div className="flex flex-wrap gap-3">
            <select
              value={selectedHub}
              onChange={(e) => setSelectedHub(e.target.value)}
              className="rounded-xl border border-white/15 bg-amoled px-3 py-2 text-sm text-white"
            >
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.title} ({h.trackCount ?? 0} bài)
                </option>
              ))}
            </select>
            <select
              value={hubTrackToAdd}
              onChange={(e) => setHubTrackToAdd(e.target.value)}
              className="flex-1 rounded-xl border border-white/15 bg-amoled px-3 py-2 text-sm text-white"
            >
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} — {t.artistName}
                </option>
              ))}
            </select>
            <button
              onClick={async () => {
                if (!selectedHub || !hubTrackToAdd) return;
                await apiRequest(`/admin/mood-hubs/${selectedHub}/tracks`, {
                  method: 'POST',
                  body: JSON.stringify({ trackId: hubTrackToAdd }),
                });
                setStatusMsg('Đã thêm bài hát vào Mood Hub.');
                await loadAll();
              }}
              className="rounded-xl bg-purple-electric px-4 py-2 text-xs font-bold text-white"
            >
              Thêm vào Hub
            </button>
          </div>
        </div>
      )}

      {tab === 'providers' && (
        <div className="space-y-3">
          {user.role === 'admin' && (
            <button
              onClick={async () => {
                await apiRequest('/admin/providers/check', { method: 'POST' });
                setStatusMsg('Đã kiểm tra kết nối tất cả Music Providers.');
                await loadAll();
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-bold text-white"
            >
              <RefreshCw className="h-4 w-4" /> Kiểm tra trạng thái Providers
            </button>
          )}
          {providers.map((p) => (
            <div key={p.id} className="rounded-2xl border border-white/10 bg-obsidian p-4">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">{p.name}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                    p.config_status === 'active'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {String(p.config_status).toUpperCase()}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">{p.license_policy}</p>
              {p.last_error && <p className="mt-1 font-mono text-xs text-amber-300">{p.last_error}</p>}
            </div>
          ))}
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 && (
            <p className="rounded-2xl border border-white/10 bg-obsidian p-6 text-center text-xs text-slate-400">
              Không có báo cáo bản quyền nào.
            </p>
          )}
          {reports.map((r) => (
            <div key={r.id} className="rounded-2xl border border-white/10 bg-obsidian p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">{r.track_title}</span>
                <span className="font-mono text-xs text-cyan-300">{r.status}</span>
              </div>
              <p className="text-xs text-slate-300">{r.reason}</p>
              <div className="flex gap-2">
                <button
                  onClick={async () => {
                    await apiRequest(`/admin/reports/${r.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status: 'resolved_removed', resolutionNotes: 'Suspended by Admin' }),
                    });
                    await loadAll();
                  }}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white"
                >
                  Gỡ / Tạm ngưng bài hát
                </button>
                <button
                  onClick={async () => {
                    await apiRequest(`/admin/reports/${r.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status: 'rejected', resolutionNotes: 'Verified valid CC license' }),
                    });
                    await loadAll();
                  }}
                  className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white"
                >
                  Từ chối báo cáo
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && user.role === 'admin' && (
        <div className="space-y-2.5">
          {usersList.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-obsidian p-4">
              <div>
                <div className="font-bold text-white text-sm">{u.displayName} (@{u.username})</div>
                <div className="text-xs text-slate-400">{u.email}</div>
              </div>
              <select
                value={u.role}
                onChange={async (e) => {
                  await apiRequest(`/admin/users/${u.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ role: e.target.value }),
                  });
                  await loadAll();
                }}
                className="rounded-xl border border-white/15 bg-amoled px-3 py-1.5 font-mono text-xs text-white"
              >
                <option value="user">user</option>
                <option value="artist">artist</option>
                <option value="moderator">moderator</option>
                <option value="admin">admin</option>
              </select>
            </div>
          ))}
        </div>
      )}

      {tab === 'logs' && user.role === 'admin' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-2">
            <h3 className="font-display text-base font-bold text-white">Nhật ký quản trị (Audit Log)</h3>
            {auditLogs.map((l) => (
              <div key={l.id} className="rounded-xl border border-white/10 bg-obsidian p-3 text-xs">
                <div className="font-mono text-cyan-300">
                  {l.action} · @{l.actor_username || 'system'}
                </div>
                <div className="mt-1 text-slate-400 truncate">{l.details_json}</div>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <h3 className="font-display text-base font-bold text-white">Lỗi Streaming ({streamErrors.length})</h3>
            {streamErrors.map((er) => (
              <div key={er.id} className="rounded-xl border border-rose-500/20 bg-obsidian p-3 text-xs">
                <div className="font-mono text-rose-300">{er.error_code} · {er.track_title || er.track_id}</div>
                <div className="mt-1 text-slate-400">{er.message}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

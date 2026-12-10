import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { Track } from '../types/music';

export const CopyrightReportModal: React.FC<{
  track: Track | null;
  onClose: () => void;
}> = ({ track, onClose }) => {
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  if (!track) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiRequest('/reports/copyright', {
        method: 'POST',
        body: JSON.stringify({
          trackId: track.id,
          reporterEmail: email,
          reason,
          evidenceUrl: evidenceUrl || undefined,
        }),
      });
      setDone(true);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Gửi báo cáo thất bại');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur">
      <div className="relative w-full max-w-md rounded-3xl border border-white/15 bg-obsidian p-6 shadow-2xl">
        <button onClick={onClose} className="absolute right-4 top-4 text-slate-400 hover:text-white">
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-rose-400">
          <Flag className="h-5 w-5" />
          <h3 className="font-display text-lg font-bold text-white">Báo cáo bản quyền</h3>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Bài hát: <strong className="text-white">{track.title}</strong> ({track.licenseName})
        </p>

        {done ? (
          <div className="mt-5 space-y-4">
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              Báo cáo của bạn đã được ghi nhận. Đội ngũ kiểm duyệt MUNICTRIS sẽ xem xét và xử lý trong Admin Dashboard.
            </p>
            <button onClick={onClose} className="w-full rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white">
              Đóng
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email liên hệ của bạn"
              className="w-full rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
            />
            <textarea
              required
              minLength={10}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Mô tả chi tiết quyền sở hữu hoặc lý do yêu cầu gỡ bỏ..."
              className="w-full rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
            />
            <input
              type="url"
              value={evidenceUrl}
              onChange={(e) => setEvidenceUrl(e.target.value)}
              placeholder="Liên kết bằng chứng (không bắt buộc)"
              className="w-full rounded-xl border border-white/10 bg-amoled px-3.5 py-2.5 text-sm text-white outline-none focus:border-purple-electric"
            />
            {err && <p className="text-xs text-rose-400">{err}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-500"
            >
              Gửi báo cáo bản quyền
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

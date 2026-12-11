import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';

/**
 * Khung nghe đầy đủ cho bài chỉ có bản nghe thử 30 giây. Tự hiện khi mở màn hình phát, không có nút phụ.
 * Ưu tiên video nhạc chính thức qua khung nhúng; không có thì dùng khung nhúng nhà cung cấp khác.
 * Không tìm được (hoặc chưa cấu hình khoá) thì tự ẩn. Khung do nhà cung cấp quyết định nội dung/quảng cáo.
 */
export const SpotifyEmbed: React.FC<{ trackId: string }> = ({ trackId }) => {
  const [embed, setEmbed] = useState<{ url: string; kind: 'video' | 'audio' } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setEmbed(null);
    (async () => {
      try {
        const yt = await apiRequest<{ embedUrl: string | null }>(`/tracks/${trackId}/youtube`);
        if (yt.embedUrl) {
          if (!cancelled) setEmbed({ url: yt.embedUrl, kind: 'video' });
          return;
        }
      } catch {
        /* thử nguồn khác */
      }
      try {
        const d = await apiRequest<{ spotify: { embedUrl: string } | null }>(`/tracks/${trackId}/links`);
        if (!cancelled && d.spotify?.embedUrl) setEmbed({ url: d.spotify.embedUrl, kind: 'audio' });
      } catch {
        /* ẩn */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  if (!embed) return null;
  return (
    <div className="mt-3">
      <p className="mb-1 text-[11px] text-slate-400">Nghe đầy đủ: chạm ▶ trong khung (nhớ tạm dừng player phía trên)</p>
      <iframe
        title="Nghe đầy đủ"
        src={embed.url}
        width="100%"
        height={embed.kind === 'video' ? 220 : 152}
        className="rounded-xl border-0"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        allowFullScreen
        loading="lazy"
      />
    </div>
  );
};

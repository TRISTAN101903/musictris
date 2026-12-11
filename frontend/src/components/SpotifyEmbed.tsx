import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';

interface Links {
  spotify: { url: string; embedUrl: string } | null;
}

/**
 * Khung nghe đầy đủ cho bài chỉ có bản nghe thử 30 giây. Tự hiện khi mở màn hình phát,
 * không có nút phụ. Không tìm được bài (hoặc chưa cấu hình khoá) thì tự ẩn.
 * Khung phát do nhà cung cấp quyết định nghe trọn bài hay không, tuỳ tài khoản đăng nhập trong trình duyệt.
 */
export const SpotifyEmbed: React.FC<{ trackId: string }> = ({ trackId }) => {
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setEmbedUrl(null);
    apiRequest<Links>(`/tracks/${trackId}/links`)
      .then((d) => {
        if (!cancelled) setEmbedUrl(d.spotify?.embedUrl ?? null);
      })
      .catch(() => {
        if (!cancelled) setEmbedUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  if (!embedUrl) return null;
  return (
    <div className="mt-3">
      <p className="mb-1 text-[11px] text-slate-400">Nghe đầy đủ: chạm ▶ trong khung (nhớ tạm dừng player phía trên)</p>
      <iframe
        title="Nghe đầy đủ"
        src={embedUrl}
        width="100%"
        height="152"
        className="rounded-xl border-0"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        loading="lazy"
      />
    </div>
  );
};

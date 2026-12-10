import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { usePlayer } from '../context/PlayerContext';

interface LyricsData {
  plain: string | null;
  synced: string | null;
}

interface Line {
  t: number;
  text: string;
}

function parseLrc(lrc: string): Line[] {
  const out: Line[] = [];
  for (const raw of lrc.split('\n')) {
    const m = /^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/.exec(raw.trim());
    if (m) out.push({ t: Number(m[1]) * 60 + Number(m[2]), text: m[3].trim() });
  }
  return out;
}

/** Lời bài hát (LRCLIB). Bài phát trọn bài + có lời đồng bộ -> dòng đang hát sáng lên và tự cuộn. */
export const LyricsPanel: React.FC<{ trackId: string; previewOnly: boolean }> = ({ trackId, previewOnly }) => {
  const { currentTime } = usePlayer();
  const [data, setData] = useState<LyricsData | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const activeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setState('loading');
    setData(null);
    apiRequest<LyricsData>(`/tracks/${trackId}/lyrics`)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setState('ready');
      })
      .catch(() => {
        if (!cancelled) setState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  const lines = useMemo(() => (data?.synced ? parseLrc(data.synced) : []), [data]);
  // Bản nghe thử 30s thường cắt từ giữa bài nên không thể đồng bộ theo giờ
  const canSync = !previewOnly && lines.length > 0;
  let active = -1;
  if (canSync) {
    for (let i = 0; i < lines.length; i++) if (lines[i].t <= currentTime + 0.2) active = i;
  }

  useEffect(() => {
    if (canSync) activeRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [active, canSync]);

  const plain = data?.plain || (lines.length ? lines.map((l) => l.text).join('\n') : null);

  if (state === 'loading') {
    return <div className="py-10 text-center text-sm text-zinc-400">Đang tìm lời bài hát…</div>;
  }
  if (!plain && !canSync) {
    return (
      <div className="space-y-2 py-10 text-center text-zinc-400">
        <Mic2 className="mx-auto h-8 w-8 text-zinc-500" />
        <p className="text-sm font-semibold text-white">Chưa tìm thấy lời bài hát này</p>
        <p className="text-xs">Lời lấy từ cộng đồng LRCLIB, bài mới hoặc bài ít người nghe có thể chưa có.</p>
      </div>
    );
  }
  return (
    <div>
      {canSync ? (
        <div className="space-y-3 py-6 text-center">
          {lines.map((l, i) => (
            <div
              key={i}
              ref={i === active ? activeRef : undefined}
              className={`text-lg font-bold leading-snug transition ${
                i === active ? 'text-white' : 'text-zinc-500'
              }`}
            >
              {l.text || '♪'}
            </div>
          ))}
        </div>
      ) : (
        <pre className="whitespace-pre-wrap py-2 font-sans text-base leading-relaxed text-zinc-100">{plain}</pre>
      )}
      <p className="mt-4 text-center text-[11px] text-zinc-500">Lời bài hát: LRCLIB</p>
    </div>
  );
};

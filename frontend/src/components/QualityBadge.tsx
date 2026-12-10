import React from 'react';
import type { Track } from '../types/music';

type BadgeTrack = Pick<Track, 'maxQuality' | 'audioFormat' | 'bitDepth' | 'sampleRateHz' | 'bitrateKbps'> & {
  previewOnly?: boolean;
};

const base = 'inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none';

/** Huy hiệu nhỏ, trung thực: bản nghe thử 30s thì ghi rõ, không gắn nhãn chất lượng không có thật. */
export const QualityBadge: React.FC<{ track: BadgeTrack }> = ({ track }) => {
  if (track.previewOnly) {
    return <span className={`${base} bg-white/10 text-zinc-200`}>Nghe thử 30s</span>;
  }
  if (track.maxQuality === 'hi_res') {
    return <span className={`${base} bg-white text-zinc-950`}>Hi-Res{track.bitDepth ? ` ${track.bitDepth}-bit` : ''}</span>;
  }
  if (track.maxQuality === 'lossless') {
    return <span className={`${base} bg-white/90 text-zinc-950`}>Lossless</span>;
  }
  return (
    <span className={`${base} bg-white/10 text-zinc-300`}>
      {track.audioFormat}
      {track.bitrateKbps ? ` ${track.bitrateKbps}k` : ''}
    </span>
  );
};

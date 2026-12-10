import React from 'react';
import type { Track } from '../types/music';

export const QualityBadge: React.FC<{ track: Pick<Track, 'maxQuality' | 'audioFormat' | 'bitDepth' | 'sampleRateHz' | 'bitrateKbps'> }> = ({
  track,
}) => {
  if (track.maxQuality === 'hi_res') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-cyan-300">
        HI-RES {track.bitDepth ? `${track.bitDepth}B` : ''}
      </span>
    );
  }
  if (track.maxQuality === 'lossless') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-purple-400/40 bg-purple-electric/15 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-purple-200">
        FLAC LOSSLESS
      </span>
    );
  }
  if (track.maxQuality === 'high') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-pink-neon/35 bg-pink-neon/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-pink-200">
        HQ {track.bitrateKbps ? `${track.bitrateKbps}K` : track.audioFormat}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
      {track.audioFormat} {track.bitrateKbps ? `${track.bitrateKbps}K` : ''}
    </span>
  );
};

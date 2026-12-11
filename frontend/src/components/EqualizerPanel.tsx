import React from 'react';
import { EQ_LABELS, usePlayer, type EqPreset } from '../context/PlayerContext';

/** Chỉnh âm nhanh: chọn kiểu âm thanh (bass, giọng hát, rock…). Lưu lại cho lần sau. */
export const EqualizerPanel: React.FC = () => {
  const { eqPreset, setEqPreset } = usePlayer();
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
      <span className="text-slate-400">Âm thanh:</span>
      {(Object.keys(EQ_LABELS) as EqPreset[]).map((p) => (
        <button
          key={p}
          onClick={() => setEqPreset(p)}
          className={`rounded-full px-3 py-1 font-semibold transition ${
            eqPreset === p ? 'bg-white text-zinc-950' : 'bg-white/10 text-white hover:bg-white/20'
          }`}
        >
          {EQ_LABELS[p]}
        </button>
      ))}
    </div>
  );
};

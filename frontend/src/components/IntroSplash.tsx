import React, { useEffect, useState } from 'react';
import { FlameMark } from './FlameMark';

const SEEN_KEY = 'munictris.introSeen';
const WORD = 'MUNICTRIS'.split('');

function alreadySeen(): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

/** Màn mở đầu ~2,4 giây: lửa bùng lên, vạch nhạc nhảy, chữ hiện dần. Chạm để bỏ qua. */
export const IntroSplash: React.FC = () => {
  const [visible, setVisible] = useState(() => !alreadySeen());
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* bỏ qua */
    }
    const t1 = window.setTimeout(() => setLeaving(true), 2300);
    const t2 = window.setTimeout(() => setVisible(false), 2800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [visible]);

  if (!visible) return null;

  const skip = () => {
    setLeaving(true);
    window.setTimeout(() => setVisible(false), 300);
  };

  return (
    <div
      role="presentation"
      onClick={skip}
      className={`mt-intro fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0b0b0e] ${
        leaving ? 'mt-intro-out' : ''
      }`}
    >
      <div className="mt-glow" />
      <div className="mt-flame">
        <FlameMark className="h-28 w-28 sm:h-36 sm:w-36" animateBars />
      </div>
      <div className="mt-word mt-6 flex text-[26px] font-black tracking-[0.2em] text-white sm:text-3xl" aria-label="MUNICTRIS">
        {WORD.map((ch, i) => (
          <span key={i} style={{ animationDelay: `${0.9 + i * 0.07}s` }} aria-hidden="true">
            {ch}
          </span>
        ))}
      </div>
      <div className="mt-tag mt-3 text-xs font-medium uppercase tracking-[0.35em] text-zinc-500">Nghe nhạc · Bùng cháy</div>
    </div>
  );
};

import React from 'react';

/**
 * Biểu tượng MUNICTRIS: ngọn lửa có 3 vạch âm thanh (equalizer) khoét bên trong.
 * Vẽ riêng cho app, không phỏng theo logo của hãng nào.
 */
export const FLAME_PATH =
  'M64 8C71 29 98 43 98 76C98 98 83 117 64 117C45 117 30 98 30 76C30 61 38 51 45 42C46 53 51 58 56 58C53 39 57 23 64 8Z';

export const FlameMark: React.FC<{
  className?: string;
  flame?: string;
  bars?: string;
  animateBars?: boolean;
}> = ({ className = 'h-7 w-7', flame = '#ff5a1f', bars = '#0b0b0e', animateBars = false }) => (
  <svg viewBox="0 0 128 128" className={className} fill="none" aria-hidden="true">
    <path d={FLAME_PATH} fill={flame} />
    <rect className={animateBars ? 'mt-bar mt-bar-1' : undefined} x="47" y="80" width="9" height="22" rx="4.5" fill={bars} />
    <rect className={animateBars ? 'mt-bar mt-bar-2' : undefined} x="59.5" y="62" width="9" height="40" rx="4.5" fill={bars} />
    <rect className={animateBars ? 'mt-bar mt-bar-3' : undefined} x="72" y="73" width="9" height="29" rx="4.5" fill={bars} />
  </svg>
);

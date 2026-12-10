import React from 'react';

/** Logo phẳng một màu: chữ M gồm hai cột và nét V ở giữa. */
export const BrandLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div className="flex select-none items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white">
        <svg viewBox="0 0 128 128" className="h-7 w-7" fill="none" aria-hidden="true">
          <rect x="26" y="34" width="12" height="60" rx="6" fill="#0b0b0e" />
          <path d="M34 40L64 76L94 40" stroke="#0b0b0e" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="90" y="34" width="12" height="60" rx="6" fill="#0b0b0e" />
        </svg>
      </div>
      {!compact && (
        <div className="text-[17px] font-extrabold leading-none tracking-[0.14em] text-white">MUNICTRIS</div>
      )}
    </div>
  );
};

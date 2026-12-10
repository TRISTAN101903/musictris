import React from 'react';

export const BrandLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-amoled border border-purple-electric/40 shadow-glow overflow-hidden">
        <svg viewBox="0 0 128 128" className="h-9 w-9" fill="none">
          <defs>
            <linearGradient id="mlogo" x1="12" y1="16" x2="116" y2="112" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#8B5CF6" />
              <stop offset="52%" stopColor="#EC4899" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
          </defs>
          <rect x="26" y="34" width="12" height="60" rx="6" fill="url(#mlogo)" />
          <path
            d="M34 40L64 76L94 40"
            stroke="#FFFFFF"
            strokeWidth="10"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M47 68L64 88L81 68"
            stroke="url(#mlogo)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="90" y="34" width="12" height="60" rx="6" fill="url(#mlogo)" />
          <circle cx="64" cy="31" r="6" fill="#06B6D4" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-none">
          <div className="font-display text-lg font-extrabold tracking-[0.18em] text-white">
            MUNICTRIS
          </div>
          <div className="mt-0.5 font-mono text-[9.5px] font-semibold tracking-[0.2em] text-cyan-300/80 uppercase">
            Every Sound Has a Name
          </div>
        </div>
      )}
    </div>
  );
};

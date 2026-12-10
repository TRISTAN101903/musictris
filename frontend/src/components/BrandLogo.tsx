import React from 'react';
import { FlameMark } from './FlameMark';

/** Logo: ngọn lửa + vạch âm thanh, chữ MUNICTRIS đậm. */
export const BrandLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div className="flex select-none items-center gap-2">
      <FlameMark className="h-9 w-9" />
      {!compact && (
        <div className="text-[17px] font-black leading-none tracking-[0.12em] text-white">MUNICTRIS</div>
      )}
    </div>
  );
};

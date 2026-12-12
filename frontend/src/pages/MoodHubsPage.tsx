import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import type { MoodHub } from '../types/music';

// Màu phẳng cho từng ô (xoay vòng), chữ trắng đọc rõ trên cả 10 màu
const TILE_COLORS = ['#3b6fe0', '#d98a1f', '#e0457b', '#1f9d6b', '#7a4fd6', '#d9482f', '#2a8fa8', '#8a8f2a', '#b13fb8', '#4a5568'];

export const MoodHubsPage: React.FC = () => {
  const [hubs, setHubs] = useState<MoodHub[]>([]);

  useEffect(() => {
    apiRequest<{ moodHubs: MoodHub[] }>('/mood-hubs').then((r) => setHubs(r.moodHubs));
  }, []);

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-extrabold tracking-tight text-white">Khám phá</h1>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {hubs.map((hub, i) => (
          <Link
            key={hub.id}
            to={`/moods/${hub.slug}`}
            style={{ backgroundColor: TILE_COLORS[i % TILE_COLORS.length] }}
            className="group relative h-24 overflow-hidden rounded-xl p-3 transition active:scale-[0.98] sm:h-28"
          >
            <h2 className="relative z-10 max-w-[70%] break-words text-[15px] font-extrabold leading-tight text-white">
              {hub.title}
            </h2>
            <img
              src={hub.coverUrl || `/covers/hub-${hub.slug}.svg`}
              alt=""
              loading="lazy"
              className="absolute -bottom-2 -right-3 h-16 w-16 rotate-[22deg] rounded-md object-cover shadow-[0_4px_12px_rgba(0,0,0,0.35)] transition group-hover:rotate-[16deg] sm:h-20 sm:w-20"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = '/covers/placeholder.svg';
              }}
            />
          </Link>
        ))}
      </div>
    </div>
  );
};

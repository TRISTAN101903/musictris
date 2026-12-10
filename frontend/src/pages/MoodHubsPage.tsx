import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import type { MoodHub } from '../types/music';

export const MoodHubsPage: React.FC = () => {
  const [hubs, setHubs] = useState<MoodHub[]>([]);

  useEffect(() => {
    apiRequest<{ moodHubs: MoodHub[] }>('/mood-hubs').then((r) => setHubs(r.moodHubs));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-white">Chủ đề &amp; tâm trạng</h1>
        <p className="mt-1 text-sm text-zinc-500">Chọn theo cảm xúc hoặc hoàn cảnh nghe nhạc.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {hubs.map((hub) => (
          <Link key={hub.id} to={`/moods/${hub.slug}`} className="group overflow-hidden rounded-xl bg-obsidian transition hover:bg-surface">
            <img
              src={hub.coverUrl || `/covers/hub-${hub.slug}.svg`}
              alt={hub.title}
              loading="lazy"
              className="aspect-square w-full object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = '/covers/placeholder.svg';
              }}
            />
            <div className="p-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="truncate text-sm font-bold text-white">{hub.title}</h2>
                <span className="shrink-0 text-xs text-zinc-500">{hub.trackCount ?? 0} bài</span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-zinc-500">{hub.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
};

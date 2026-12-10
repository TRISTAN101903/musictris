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
        <h1 className="font-display text-3xl font-extrabold text-white">Mood Hubs</h1>
        <p className="mt-1 text-sm text-slate-400">
          13 không gian âm nhạc được tinh chỉnh theo cảm xúc, thể loại và ngữ cảnh nghe nhạc.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {hubs.map((hub) => (
          <Link
            key={hub.id}
            to={`/moods/${hub.slug}`}
            className="group relative overflow-hidden rounded-3xl border border-white/10 bg-obsidian transition hover:border-purple-electric/60"
          >
            <img
              src={hub.coverUrl || `/covers/hub-${hub.slug}.svg`}
              alt={hub.title}
              className="aspect-square w-full object-cover transition duration-500 group-hover:scale-105"
            />
            <div className="p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold text-white">{hub.title}</h2>
                <span className="font-mono text-xs text-cyan-300">{hub.trackCount ?? 0}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-slate-400">{hub.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
};

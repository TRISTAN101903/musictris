import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api/client';
import { getOfflinePlaybackUrl } from '../audio/offlineStore';
import type { QualityTier, Track } from '../types/music';

export type RepeatMode = 'off' | 'all' | 'one';
export type SleepTimerMode = null | { endsAt: number; label: string } | { endOfTrack: true; label: string };

interface PersistedPlayerState {
  currentTrack: Track | null;
  queue: Track[];
  queueIndex: number;
  currentTime: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  qualityPreference: QualityTier;
  recentTracks: Track[];
}

const STORAGE_KEY = 'munictris_player_state_v1';
const SESSION_KEY = 'munictris_play_session_id';

function getSessionId(): string {
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id = `sess_${Math.random().toString(36).slice(2)}_${Date.now()}`;
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

function loadSavedState(): Partial<PersistedPlayerState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export type EqPreset = 'flat' | 'bass' | 'vocal' | 'treble' | 'pop' | 'rock';
export const EQ_LABELS: Record<EqPreset, string> = {
  flat: 'Gốc',
  bass: 'Bass mạnh',
  vocal: 'Giọng hát',
  treble: 'Âm cao',
  pop: 'Pop',
  rock: 'Rock',
};
// [bass, mid, treble] tính bằng dB
const EQ_GAINS: Record<EqPreset, [number, number, number]> = {
  flat: [0, 0, 0],
  bass: [7, 0, -2],
  vocal: [-2, 4, 2],
  treble: [-2, 0, 7],
  pop: [3, 2, 3],
  rock: [5, -2, 4],
};
const EQ_KEY = 'munictris.eq';
function readEq(): EqPreset {
  try {
    const v = localStorage.getItem(EQ_KEY) as EqPreset | null;
    return v && v in EQ_GAINS ? v : 'flat';
  } catch {
    return 'flat';
  }
}

interface PlayerContextValue {
  currentTrack: Track | null;
  queue: Track[];
  queueIndex: number;
  isPlaying: boolean;
  isBuffering: boolean;
  isOfflinePlayback: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  qualityPreference: QualityTier;
  activeQualityLabel: string;
  fullPlayerOpen: boolean;
  sleepTimer: SleepTimerMode;
  recentTracks: Track[];
  playbackError: string | null;
  frequencyData: Uint8Array;
  eqPreset: EqPreset;
  setEqPreset: (p: EqPreset) => void;
  playTrack: (track: Track, newQueue?: Track[], startIndex?: number) => Promise<void>;
  togglePlay: () => Promise<void>;
  playNext: () => Promise<void>;
  playPrev: () => Promise<void>;
  seekTo: (sec: number) => void;
  setVolume: (vol: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setQualityPreference: (q: QualityTier) => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (idx: number) => void;
  setFullPlayerOpen: (open: boolean) => void;
  setSleepTimerMinutes: (mins: number | 'end_of_track' | null) => void;
  clearError: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

// Singleton audio element prevents overlapping dual-track playback across re-renders
let singletonAudio: HTMLAudioElement | null = null;
function getAudio(): HTMLAudioElement {
  if (!singletonAudio) {
    singletonAudio = new Audio();
    singletonAudio.crossOrigin = 'anonymous';
    singletonAudio.preload = 'metadata';
  }
  return singletonAudio;
}

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const saved = useRef(loadSavedState()).current;

  const [currentTrack, setCurrentTrack] = useState<Track | null>(saved.currentTrack || null);
  const [queue, setQueue] = useState<Track[]>(saved.queue || []);
  const [queueIndex, setQueueIndex] = useState<number>(saved.queueIndex ?? -1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isOfflinePlayback, setIsOfflinePlayback] = useState(false);
  const [currentTime, setCurrentTime] = useState<number>(saved.currentTime || 0);
  const [duration, setDuration] = useState<number>(saved.currentTrack?.durationSec || 0);
  const [volume, setVolumeState] = useState<number>(saved.volume ?? 0.85);
  const [shuffle, setShuffle] = useState<boolean>(saved.shuffle ?? false);
  const [repeat, setRepeat] = useState<RepeatMode>(saved.repeat ?? 'off');
  const [qualityPreference, setQualityPreferenceState] = useState<QualityTier>(
    saved.qualityPreference ?? 'auto',
  );
  const [fullPlayerOpen, setFullPlayerOpen] = useState(false);
  const [sleepTimer, setSleepTimer] = useState<SleepTimerMode>(null);
  const [recentTracks, setRecentTracks] = useState<Track[]>(saved.recentTracks || []);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const failCountRef = useRef(0);
  const playNextRef = useRef<(() => Promise<void>) | null>(null);
  const [frequencyData, setFrequencyData] = useState<Uint8Array>(new Uint8Array(32));

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const eqNodesRef = useRef<BiquadFilterNode[]>([]);
  const [eqPreset, setEqPresetState] = useState<EqPreset>(readEq);
  const eqPresetRef = useRef<EqPreset>(eqPreset);
  const applyEq = useCallback((p: EqPreset) => {
    EQ_GAINS[p].forEach((g, i) => {
      if (eqNodesRef.current[i]) eqNodesRef.current[i].gain.value = g;
    });
  }, []);
  const setEqPreset = useCallback(
    (p: EqPreset) => {
      eqPresetRef.current = p;
      setEqPresetState(p);
      applyEq(p);
      try {
        localStorage.setItem(EQ_KEY, p);
      } catch {
        /* bỏ qua */
      }
    },
    [applyEq],
  );
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const listenAccumulatedMsRef = useRef<number>(0);
  const reportedPlayForTrackRef = useRef<string | null>(null);
  const lastTickRef = useRef<number>(Date.now());

  // Persist player state cleanly
  useEffect(() => {
    const snapshot: PersistedPlayerState = {
      currentTrack,
      queue,
      queueIndex,
      currentTime,
      volume,
      shuffle,
      repeat,
      qualityPreference,
      recentTracks: recentTracks.slice(0, 15),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  }, [currentTrack, queue, queueIndex, currentTime, volume, shuffle, repeat, qualityPreference, recentTracks]);

  const ensureAnalyser = useCallback(() => {
    try {
      const audio = getAudio();
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        const source = ctx.createMediaElementSource(audio);
        const low = ctx.createBiquadFilter();
        low.type = 'lowshelf';
        low.frequency.value = 150;
        const mid = ctx.createBiquadFilter();
        mid.type = 'peaking';
        mid.frequency.value = 1000;
        mid.Q.value = 1;
        const high = ctx.createBiquadFilter();
        high.type = 'highshelf';
        high.frequency.value = 4000;
        eqNodesRef.current = [low, mid, high];
        EQ_GAINS[eqPresetRef.current].forEach((g, i) => {
          eqNodesRef.current[i].gain.value = g;
        });
        source.connect(low);
        low.connect(mid);
        mid.connect(high);
        high.connect(analyser);
        analyser.connect(ctx.destination);
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
        sourceNodeRef.current = source;
      }
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume();
      }
    } catch {
      // Safe fallback if browser blocks AudioContext until next gesture
    }
  }, []);

  // Live audio frequency polling for reactive UI visualizer
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    const data = new Uint8Array(32);
    const tick = () => {
      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(data);
        setFrequencyData(new Uint8Array(data));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  const resolveActualQuality = useCallback(
    (track: Track | null): string => {
      if (!track) return 'AUTO';
      if (track.previewOnly) return 'Nghe thử 30 giây';
      const sources = track.sources || [];
      if (qualityPreference === 'auto') {
        const chosen =
          sources.find((s) => s.qualityTier === 'high') ||
          sources.find((s) => s.qualityTier === 'lossless') ||
          sources[0];
        if (!chosen) return track.audioFormat;
        return `${chosen.format}${chosen.bitDepth ? ` ${chosen.bitDepth}-bit` : chosen.bitrateKbps ? ` ${chosen.bitrateKbps}k` : ''}`;
      }
      const match =
        sources.find((s) => s.qualityTier === qualityPreference) ||
        sources[0];
      if (!match) return track.audioFormat;
      return `${match.format}${match.bitDepth ? ` ${match.bitDepth}-bit/${Math.round((match.sampleRateHz || 44100) / 1000)}kHz` : match.bitrateKbps ? ` ${match.bitrateKbps}kbps` : ''}`;
    },
    [qualityPreference],
  );

  const loadAndPlay = useCallback(
    async (track: Track, resumeOffsetSec = 0) => {
      const audio = getAudio();
      // Hard-stop previous audio to prevent any dual-track overlap
      audio.pause();
      audio.removeAttribute('src');
      audio.load();

      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }

      setPlaybackError(null);
      setIsBuffering(true);
      setCurrentTrack(track);
      setDuration(track.durationSec || 0);
      listenAccumulatedMsRef.current = 0;
      reportedPlayForTrackRef.current = null;
      lastTickRef.current = Date.now();

      setRecentTracks((prev) => [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 15));

      const offlineUrl = await getOfflinePlaybackUrl(track.id);
      if (offlineUrl) {
        activeObjectUrlRef.current = offlineUrl;
        audio.src = offlineUrl;
        setIsOfflinePlayback(true);
      } else {
        audio.src = `${track.streamEndpoint}?quality=${qualityPreference}`;
        setIsOfflinePlayback(false);
      }

      audio.volume = volume;
      if (resumeOffsetSec > 0) {
        audio.currentTime = resumeOffsetSec;
      }

      ensureAnalyser();
      try {
        await audio.play();
        setIsPlaying(true);
      } catch (err) {
        setIsPlaying(false);
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          setPlaybackError('Trình duyệt chặn tự phát. Hãy chạm nút Phát.');
        } else if (err instanceof DOMException && err.name === 'AbortError') {
          // đổi bài giữa chừng: bỏ qua
        } else {
          setPlaybackError('Bài này đang không phát được, tự chuyển sang bài kế tiếp…');
          failCountRef.current += 1;
          if (failCountRef.current <= 3) window.setTimeout(() => void playNextRef.current?.(), 900);
        }
      } finally {
        setIsBuffering(false);
      }
    },
    [ensureAnalyser, qualityPreference, volume],
  );

  const playTrack = useCallback(
    async (track: Track, newQueue?: Track[], startIndex?: number) => {
      const q = newQueue && newQueue.length > 0 ? newQueue : queue.length > 0 ? queue : [track];
      const idx =
        typeof startIndex === 'number'
          ? startIndex
          : Math.max(
              0,
              q.findIndex((t) => t.id === track.id),
            );
      setQueue(q);
      setQueueIndex(idx);
      await loadAndPlay(track, 0);
    },
    [loadAndPlay, queue],
  );

  const playNext = useCallback(async () => {
    if (queue.length === 0) return;
    if (repeat === 'one' && currentTrack) {
      await loadAndPlay(currentTrack, 0);
      return;
    }
    let nextIdx = queueIndex + 1;
    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length);
      } while (nextIdx === queueIndex);
    } else if (nextIdx >= queue.length) {
      if (repeat === 'all') nextIdx = 0;
      else {
        setIsPlaying(false);
        return;
      }
    }
    setQueueIndex(nextIdx);
    await loadAndPlay(queue[nextIdx], 0);
  }, [currentTrack, loadAndPlay, queue, queueIndex, repeat, shuffle]);
  playNextRef.current = playNext;

  const playPrev = useCallback(async () => {
    const audio = getAudio();
    if (audio.currentTime > 4) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (queue.length === 0) return;
    const prevIdx = queueIndex - 1 < 0 ? queue.length - 1 : queueIndex - 1;
    setQueueIndex(prevIdx);
    await loadAndPlay(queue[prevIdx], 0);
  }, [loadAndPlay, queue, queueIndex]);

  const togglePlay = useCallback(async () => {
    const audio = getAudio();
    if (!currentTrack) return;
    if (!audio.src) {
      await loadAndPlay(currentTrack, currentTime);
      return;
    }
    if (audio.paused) {
      ensureAnalyser();
      try {
        await audio.play();
        setIsPlaying(true);
      } catch (err) {
        setPlaybackError(err instanceof Error ? err.message : 'Playback failed');
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [currentTime, currentTrack, ensureAnalyser, loadAndPlay]);

  const seekTo = useCallback((sec: number) => {
    const audio = getAudio();
    if (Number.isFinite(sec)) {
      audio.currentTime = Math.max(0, sec);
      setCurrentTime(sec);
    }
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    getAudio().volume = clamped;
    setVolumeState(clamped);
  }, []);

  const setQualityPreference = useCallback(
    (q: QualityTier) => {
      setQualityPreferenceState(q);
      if (currentTrack && !isOfflinePlayback) {
        const audio = getAudio();
        const wasPlaying = !audio.paused;
        const pos = audio.currentTime;
        audio.src = `${currentTrack.streamEndpoint}?quality=${q}`;
        audio.currentTime = pos;
        if (wasPlaying) void audio.play();
      }
    },
    [currentTrack, isOfflinePlayback],
  );

  // Audio element listeners + valid-play telemetry + sleep timer
  useEffect(() => {
    const audio = getAudio();
    audio.volume = volume;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }

      // Nhỏ dần ở 1,5 giây cuối và to dần ở 0,6 giây đầu để chuyển bài êm tai
      {
        const t = audio.currentTime;
        const d = audio.duration;
        let f = 1;
        if (Number.isFinite(d) && d > 4 && d - t < 1.5) f = Math.max(0, (d - t) / 1.5);
        else if (t < 0.6) f = Math.max(0.3, t / 0.6);
        audio.volume = Math.min(1, Math.max(0, volume * f));
      }

      if (!audio.paused && currentTrack) {
        const now = Date.now();
        const delta = Math.min(2000, now - lastTickRef.current);
        lastTickRef.current = now;
        listenAccumulatedMsRef.current += delta;

        const thresholdMs = Math.min(15000, Math.max(5000, (currentTrack.durationSec || 60) * 300));
        if (
          listenAccumulatedMsRef.current >= thresholdMs &&
          reportedPlayForTrackRef.current !== currentTrack.id
        ) {
          reportedPlayForTrackRef.current = currentTrack.id;
          void apiRequest('/analytics/play', {
            method: 'POST',
            body: JSON.stringify({
              trackId: currentTrack.id,
              sessionId: getSessionId(),
              playedMs: Math.round(listenAccumulatedMsRef.current),
              qualityUsed: qualityPreference,
              progressSec: Math.round(audio.currentTime),
            }),
          }).catch(() => {});
        }
      }
    };

    const onWaiting = () => setIsBuffering(true);
    const onPlaying = () => {
      failCountRef.current = 0;
      lastTickRef.current = Date.now();
      setIsBuffering(false);
      setIsPlaying(true);
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      if (sleepTimer && 'endOfTrack' in sleepTimer) {
        setSleepTimer(null);
        setIsPlaying(false);
        return;
      }
      void playNext();
    };
    const onError = () => {
      setIsBuffering(false);
      setIsPlaying(false);
      setPlaybackError('Bài này đang không phát được, tự chuyển sang bài kế tiếp…');
      failCountRef.current += 1;
      if (failCountRef.current <= 3) window.setTimeout(() => void playNextRef.current?.(), 900);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [currentTrack, playNext, qualityPreference, sleepTimer, volume]);

  // Sleep timer interval
  useEffect(() => {
    if (!sleepTimer || !('endsAt' in sleepTimer)) return;
    const id = setInterval(() => {
      if (Date.now() >= sleepTimer.endsAt) {
        getAudio().pause();
        setIsPlaying(false);
        setSleepTimer(null);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [sleepTimer]);

  const setSleepTimerMinutes = (mins: number | 'end_of_track' | null) => {
    if (mins === null) setSleepTimer(null);
    else if (mins === 'end_of_track') setSleepTimer({ endOfTrack: true, label: 'End of track' });
    else setSleepTimer({ endsAt: Date.now() + mins * 60000, label: `${mins} min` });
  };

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        queue,
        queueIndex,
        isPlaying,
        isBuffering,
        isOfflinePlayback,
        currentTime,
        duration,
        volume,
        shuffle,
        repeat,
        qualityPreference,
        activeQualityLabel: resolveActualQuality(currentTrack),
        fullPlayerOpen,
        sleepTimer,
        recentTracks,
        playbackError,
        frequencyData,
        eqPreset,
        setEqPreset,
        playTrack,
        togglePlay,
        playNext,
        playPrev,
        seekTo,
        setVolume,
        toggleShuffle: () => setShuffle((s) => !s),
        cycleRepeat: () =>
          setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off')),
        setQualityPreference,
        addToQueue: (track) =>
          setQueue((prev) => (prev.some((t) => t.id === track.id) ? prev : [...prev, track])),
        removeFromQueue: (idx) =>
          setQueue((prev) => prev.filter((_, i) => i !== idx)),
        setFullPlayerOpen,
        setSleepTimerMinutes,
        clearError: () => setPlaybackError(null),
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
};

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used within PlayerProvider');
  return ctx;
}

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  Database,
  FileAudio,
  FileVideo,
  Loader2,
  Mic,
  MicOff,
  Music2,
  Play,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { extractClientFingerprintFromBlob } from '../audio/clientFingerprint';
import { QualityBadge } from '../components/QualityBadge';
import { usePlayer } from '../context/PlayerContext';
import type { IdentifyMatch } from '../types/music';

interface IdentifyStatus {
  engine: string;
  indexedTracks: number;
  totalTracks: number;
  externalRecognition: {
    acoustidConfigured: boolean;
    auddConfigured: boolean;
  };
}

export const IdentifyPage: React.FC = () => {
  const [status, setStatus] = useState<IdentifyStatus | null>(null);
  const [mode, setMode] = useState<'hybrid' | 'melody' | 'vocal'>('hybrid');
  const [recording, setRecording] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [indexing, setIndexing] = useState(false);
  const [matches, setMatches] = useState<IdentifyMatch[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [waveformBars, setWaveformBars] = useState<number[]>(new Array(28).fill(12));

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number>(0);
  const { playTrack } = usePlayer();

  const loadStatus = () => {
    apiRequest<IdentifyStatus>('/identify/status').then(setStatus).catch(() => {});
  };

  useEffect(() => {
    loadStatus();
    return () => {
      cancelAnimationFrame(rafRef.current);
      mediaRecorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const submitBlobForIdentify = async (blob: Blob, filename?: string) => {
    setAnalyzing(true);
    setError('');
    setMessage('');
    setMatches([]);

    try {
      // 1. Try browser Web Audio API decoding first (works on Mic WebM, MP3, WAV, FLAC, OGG, MP4 Video!)
      try {
        const fp = await extractClientFingerprintFromBlob(blob);
        if (fp.landmarkHashes.length >= 4 || fp.pitchContour.length >= 4) {
          const res = await apiRequest<{
            matched: boolean;
            matches: IdentifyMatch[];
            message?: string;
          }>('/identify', {
            method: 'POST',
            body: JSON.stringify({ fingerprint: fp, mode }),
          });
          setMatches(res.matches || []);
          setMessage(
            res.matched
              ? `Tìm thấy ${res.matches.length} kết quả khớp từ ${fp.landmarkHashes.length} spectral landmarks.`
              : res.message || 'Không tìm thấy bài hát khớp trong kho đã index.',
          );
          return;
        }
      } catch {
        // Fallback to backend decoding (e.g. if server has FFmpeg or MP3 WASM decoder)
      }

      // 2. Fallback: upload media directly to backend /api/identify
      const form = new FormData();
      form.append('media', blob, filename || 'sample.audio');
      form.append('mode', mode);
      const res = await apiRequest<{
        matched: boolean;
        matches: IdentifyMatch[];
        message?: string;
      }>('/identify', {
        method: 'POST',
        body: form,
      });
      setMatches(res.matches || []);
      setMessage(
        res.matched
          ? `Tìm thấy ${res.matches.length} kết quả khớp.`
          : res.message || 'Không tìm thấy bài hát khớp trong kho đã index.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể phân tích âm thanh');
    } finally {
      setAnalyzing(false);
    }
  };

  const toggleRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      cancelAnimationFrame(rafRef.current);
      return;
    }

    setError('');
    setMessage('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);

      const animateWave = () => {
        analyser.getByteFrequencyData(buf);
        setWaveformBars(
          Array.from(buf.slice(0, 28)).map((v) => Math.max(10, Math.round((v / 255) * 100))),
        );
        rafRef.current = requestAnimationFrame(animateWave);
      };
      animateWave();

      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        void audioCtx.close();
        setWaveformBars(new Array(28).fill(12));
        const recorded = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        void submitBlobForIdentify(recorded, 'mic-recording.webm');
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setMessage('Đang thu âm... Hãy phát nhạc, hát hoặc ngân nga giai điệu trong 5–12 giây rồi nhấn Dừng.');
    } catch {
      setError('Không truy cập được Microphone. Hãy cấp quyền Micro trong trình duyệt hoặc tải file lên.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void submitBlobForIdentify(file, file.name);
  };

  const handleIndexCatalog = async () => {
    setIndexing(true);
    setError('');
    try {
      const res = await apiRequest<{ indexed: number; attempted: number; indexedTracks: number }>(
        '/identify/index-catalog',
        { method: 'POST' },
      );
      setMessage(
        `Đã lập chỉ mục vân tay âm thanh cho thêm ${res.indexed}/${res.attempted} bài (Tổng ${res.indexedTracks} bài sẵn sàng nhận diện).`,
      );
      loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Lỗi lập chỉ mục');
    } finally {
      setIndexing(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="neon-border-ring rounded-3xl bg-gradient-to-br from-[#120A24] via-amoled to-[#061A26] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-pink-neon/40 bg-pink-neon/15 px-3 py-1 font-mono text-[11px] font-bold text-pink-200">
              <Sparkles className="h-3.5 w-3.5" /> MUNICTRIS IDENTIFY ENGINE
            </div>
            <h1 className="mt-2 font-display text-3xl font-extrabold text-white">
              Nhận diện âm thanh thông minh
            </h1>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-300">
              Phân tích phổ tần số (Spectral Constellation Landmarks) & đường nét cao độ (Melody
              Pitch Contour) từ Microphone, file âm thanh, đoạn nhạc bị cắt ngắn hoặc video.
            </p>
          </div>

          {status && (
            <div className="rounded-2xl border border-white/10 bg-amoled/80 px-4 py-3 text-right">
              <div className="font-mono text-xs text-cyan-300">ĐÃ INDEX FINGERPRINT</div>
              <div className="font-display text-2xl font-extrabold text-white">
                {status.indexedTracks} / {status.totalTracks}
              </div>
              <button
                disabled={indexing}
                onClick={() => void handleIndexCatalog()}
                className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-purple-300 hover:text-white disabled:opacity-50"
              >
                <Database className="h-3 w-3" />
                {indexing ? 'Đang lập chỉ mục...' : 'Index thêm từ Catalog'}
              </button>
            </div>
          )}
        </div>

        {/* Mode Selector */}
        <div className="mt-6 flex flex-wrap gap-2">
          {[
            { id: 'hybrid', label: 'Đầy đủ (Đoạn nhạc / Video / Bị cắt)' },
            { id: 'melody', label: 'Tìm bằng giai điệu / Ngân nga' },
            { id: 'vocal', label: 'Phân tích đoạn có giọng hát' },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id as any)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                mode === m.id
                  ? 'bg-gradient-to-r from-purple-electric to-cyan-prism text-white'
                  : 'border border-white/15 bg-amoled text-slate-300 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Live Mic Trigger + Waveform */}
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-white/10 bg-amoled/80 p-6">
          <button
            onClick={() => void toggleRecording()}
            disabled={analyzing}
            className={`relative flex h-24 w-24 items-center justify-center rounded-full text-white transition ${
              recording
                ? 'bg-rose-600 shadow-pinkGlow animate-pulse'
                : 'bg-gradient-to-tr from-purple-electric via-pink-neon to-cyan-prism shadow-glow hover:scale-105'
            }`}
          >
            {analyzing ? (
              <Loader2 className="h-9 w-9 animate-spin" />
            ) : recording ? (
              <MicOff className="h-9 w-9" />
            ) : (
              <Mic className="h-9 w-9" />
            )}
          </button>

          <p className="mt-3 text-sm font-bold text-white">
            {analyzing
              ? 'Đang trích xuất vân tay âm thanh & đối chiếu...'
              : recording
              ? 'Nhấn để dừng và nhận diện ngay'
              : 'Nhấn để nghe qua Microphone'}
          </p>

          <div className="mt-4 flex h-12 items-end gap-1">
            {waveformBars.map((h, i) => (
              <div
                key={i}
                className="w-1.5 rounded-full bg-gradient-to-t from-purple-electric to-cyan-prism transition-all duration-100"
                style={{ height: `${h}%`, opacity: recording ? 1 : 0.3 }}
              />
            ))}
          </div>

          {/* Upload Audio / Video */}
          <div className="mt-6 grid w-full gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-obsidian px-4 py-3 text-xs font-bold text-slate-200 transition hover:border-purple-electric/60">
              <FileAudio className="h-4 w-4 text-purple-300" />
              <span>Tải file Âm thanh (MP3, WAV, FLAC, OGG)</span>
              <input type="file" accept="audio/*" onChange={handleFileUpload} className="hidden" />
            </label>

            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-obsidian px-4 py-3 text-xs font-bold text-slate-200 transition hover:border-cyan-400/60">
              <FileVideo className="h-4 w-4 text-cyan-300" />
              <span>Tải Video trích xuất âm thanh (MP4, WebM)</span>
              <input type="file" accept="video/*" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-950/60 p-4 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="flex items-center gap-2 rounded-2xl border border-cyan-500/30 bg-obsidian p-4 text-xs text-cyan-200">
          <AudioLines className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {matches.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display text-xl font-bold text-white">Kết quả nhận diện</h2>
          {matches.map((m) => (
            <div
              key={m.trackId}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-purple-electric/40 bg-obsidian p-4 shadow-glow"
            >
              <div className="flex min-w-0 flex-1 items-center gap-4">
                <img
                  src={m.track.coverUrl || '/covers/hub-indie.svg'}
                  alt={m.track.title}
                  className="h-16 w-16 rounded-xl object-cover"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-lg font-extrabold text-white">{m.track.title}</h3>
                    <QualityBadge track={m.track} />
                  </div>
                  <p className="text-sm text-slate-300">{m.track.artistName}</p>
                  <div className="mt-1 flex flex-wrap gap-3 font-mono text-[11px] text-cyan-300">
                    <span>Độ tin cậy: {Math.round(m.confidence * 100)}%</span>
                    <span>Landmarks khớp: {m.matchedLandmarks}</span>
                    <span>Vị trí khớp: {m.offsetSec}s</span>
                    <span>Phương pháp: {m.matchMethod}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => void playTrack(m.track, [m.track], 0)}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-electric to-pink-neon px-5 py-2.5 text-xs font-bold text-white"
              >
                <Play className="h-4 w-4 fill-current" /> Nghe ngay
              </button>
            </div>
          ))}
        </div>
      )}

      {!status?.externalRecognition.acoustidConfigured && !status?.externalRecognition.auddConfigured && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-obsidian/60 p-4 text-xs text-slate-400">
          <Music2 className="h-4 w-4 shrink-0 text-purple-300 mt-0.5" />
          <span>
            Nhận diện ngoại tuyến nội bộ đang chạy trực tiếp bằng bộ phân tích DSP của MUNICTRIS.
            Để mở rộng nhận diện bài hát bên ngoài kho nội bộ, quản trị viên có thể cấu hình{' '}
            <code className="text-cyan-300">ACOUSTID_API_KEY</code> hoặc{' '}
            <code className="text-cyan-300">AUDD_API_TOKEN</code> trong <code className="text-cyan-300">.env</code>.
          </span>
        </div>
      )}
    </div>
  );
};

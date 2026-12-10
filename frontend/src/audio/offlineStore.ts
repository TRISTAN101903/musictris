import type { OfflineDownloadEntry, QualityTier, Track } from '../types/music';

const DB_NAME = 'munictris-offline-db';
const STORE_NAME = 'downloads';
const CACHE_NAME = 'munictris-offline-audio-v1';

const activeControllers = new Map<string, AbortController>();

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'trackId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listOfflineDownloads(): Promise<OfflineDownloadEntry[]> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as OfflineDownloadEntry[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function saveEntry(entry: OfflineDownloadEntry): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getOfflineEntry(trackId: string): Promise<OfflineDownloadEntry | undefined> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(trackId);
    req.onsuccess = () => resolve(req.result as OfflineDownloadEntry | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function getOfflinePlaybackUrl(trackId: string): Promise<string | null> {
  try {
    const entry = await getOfflineEntry(trackId);
    if (!entry || entry.status !== 'completed') return null;
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(entry.cacheKey);
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function deleteOfflineDownload(trackId: string): Promise<void> {
  activeControllers.get(trackId)?.abort();
  activeControllers.delete(trackId);
  const entry = await getOfflineEntry(trackId);
  if (entry) {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.delete(entry.cacheKey);
    } catch {
      // ignore cache cleanup errors
    }
  }
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function pauseOfflineDownload(trackId: string): void {
  const ctrl = activeControllers.get(trackId);
  if (ctrl) {
    ctrl.abort();
    activeControllers.delete(trackId);
  }
}

export async function startOrResumeOfflineDownload(
  track: Track,
  requestedQuality: Exclude<QualityTier, 'auto'>,
  onUpdate: (entry: OfflineDownloadEntry) => void,
): Promise<void> {
  if (!track.allowDownload || !track.downloadEndpoint) {
    throw new Error(`License "${track.licenseName}" does not allow offline downloading.`);
  }

  const cacheKey = `/api/tracks/${track.id}/download?quality=${requestedQuality}`;
  const controller = new AbortController();
  activeControllers.set(track.id, controller);

  let entry: OfflineDownloadEntry = {
    trackId: track.id,
    track,
    qualityTier: requestedQuality,
    status: 'downloading',
    downloadedBytes: 0,
    totalBytes: 0,
    progress: 0,
    mimeType: 'audio/mpeg',
    cacheKey,
    createdAt: new Date().toISOString(),
  };
  await saveEntry(entry);
  onUpdate(entry);

  try {
    const resp = await fetch(cacheKey, { signal: controller.signal });
    if (!resp.ok) {
      const msg = await resp.text();
      throw new Error(msg || `Download failed (${resp.status})`);
    }

    const totalBytes = Number(resp.headers.get('content-length') || 0);
    const mimeType = resp.headers.get('content-type') || 'audio/mpeg';
    entry = { ...entry, totalBytes, mimeType };

    if (!resp.body) {
      const blob = await resp.blob();
      const cache = await caches.open(CACHE_NAME);
      await cache.put(cacheKey, new Response(blob, { headers: { 'Content-Type': mimeType } }));
      entry = {
        ...entry,
        status: 'completed',
        downloadedBytes: blob.size,
        totalBytes: blob.size,
        progress: 100,
      };
      await saveEntry(entry);
      onUpdate(entry);
      return;
    }

    const reader = resp.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        const progress = totalBytes > 0 ? Math.min(99, Math.round((received / totalBytes) * 100)) : 50;
        entry = { ...entry, downloadedBytes: received, progress };
        await saveEntry(entry);
        onUpdate(entry);
      }
    }

    const combined = new Blob(chunks as BlobPart[], { type: mimeType });
    const cache = await caches.open(CACHE_NAME);
    await cache.put(cacheKey, new Response(combined, { headers: { 'Content-Type': mimeType } }));

    entry = {
      ...entry,
      status: 'completed',
      downloadedBytes: combined.size,
      totalBytes: combined.size,
      progress: 100,
    };
    await saveEntry(entry);
    onUpdate(entry);
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      entry = { ...entry, status: 'paused' };
      await saveEntry(entry);
      onUpdate(entry);
      return;
    }
    entry = {
      ...entry,
      status: 'error',
      error: err instanceof Error ? err.message : 'Download failed',
    };
    await saveEntry(entry);
    onUpdate(entry);
    throw err;
  } finally {
    activeControllers.delete(track.id);
  }
}

export async function getStorageEstimate(): Promise<{ usedBytes: number; quotaBytes: number }> {
  if (navigator.storage?.estimate) {
    const est = await navigator.storage.estimate();
    return {
      usedBytes: est.usage || 0,
      quotaBytes: est.quota || 0,
    };
  }
  return { usedBytes: 0, quotaBytes: 0 };
}

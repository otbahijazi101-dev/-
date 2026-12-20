'use client';

import { library, recordDownload, setDownloadProgress } from './library';
import type { Track } from './types';

export const MEDIA_CACHE = 'radio-offline-media-v1';

export function streamUrl(id: string) {
  return `/api/tracks/${encodeURIComponent(id)}/stream`;
}

export function offlineUrl(id: string) {
  return `/offline-media/${encodeURIComponent(id)}`;
}

export function canSaveOffline() {
  return typeof window !== 'undefined' && 'caches' in window && 'serviceWorker' in navigator;
}

// Saves one track on the device. Resolves to true when the file is stored.
export async function downloadTrack(track: Track) {
  const state = library.get();
  if (state.downloads[track.id]) return true;
  if (track.id in state.downloading) return false;
  if (!canSaveOffline()) return false;

  setDownloadProgress(track.id, 0);
  try {
    // `direct` tells the service worker to stay out of the way: this copy is kept by the page itself.
    const response = await fetch(`${streamUrl(track.id)}?direct=1`);
    if (!response.ok || !response.body) throw new Error('download_failed');
    const total = Number(response.headers.get('content-length') || 0);
    const type = response.headers.get('content-type') || 'audio/mpeg';
    const reader = response.body.getReader();
    const chunks: BlobPart[] = [];
    let received = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        if (total > 0) setDownloadProgress(track.id, Math.min(99, Math.round((received / total) * 100)));
      }
    }
    if (!received) throw new Error('empty_file');
    const blob = new Blob(chunks, { type });
    const cache = await caches.open(MEDIA_CACHE);
    await cache.put(offlineUrl(track.id), new Response(blob, {
      headers: { 'Content-Type': type, 'Content-Length': String(blob.size) },
    }));
    recordDownload({
      id: track.id, title: track.title, creator: track.artist ?? '', mimeType: type, savedAt: Date.now(), size: blob.size,
    });
    if (navigator.storage?.persist) void navigator.storage.persist().catch(() => false);
    return true;
  } catch {
    return false;
  } finally {
    setDownloadProgress(track.id, null);
  }
}

export async function removeDownload(id: string) {
  try {
    const cache = await caches.open(MEDIA_CACHE);
    await cache.delete(offlineUrl(id));
  } catch {
    // The cache is unavailable: the entry is still dropped from the list below.
  }
  recordDownload(null, id);
}

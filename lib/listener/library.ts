'use client';

import { createStore } from './store';

export type Playlist = { id: string; name: string; ids: string[] };
export type DownloadInfo = { size: number; savedAt: number };

type LibraryState = {
  ready: boolean;
  favs: string[];
  playlists: Playlist[];
  recent: string[];
  downloads: Record<string, DownloadInfo>;
  // Download progress per track id, 0 to 100.
  downloading: Record<string, number>;
};

// The offline keys keep their old names so files saved with the previous version stay playable.
const KEYS = {
  favs: 'sama3ni-favs-v1',
  playlists: 'sama3ni-playlists-v1',
  recent: 'sama3ni-recent-v1',
  downloads: 'radio-offline-tracks-v1',
};

type StoredDownload = { id: string; title: string; creator: string; mimeType: string; savedAt: number; size?: number | null };

export const library = createStore<LibraryState>({
  ready: false, favs: [], playlists: [], recent: [], downloads: {}, downloading: {},
});

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked: the change still applies for this visit.
  }
}

export function hydrateLibrary() {
  if (library.get().ready) return;
  const stored = read<StoredDownload[]>(KEYS.downloads, []);
  const downloads: Record<string, DownloadInfo> = {};
  if (Array.isArray(stored)) {
    for (const entry of stored) {
      if (entry?.id) downloads[entry.id] = { size: entry.size ?? 0, savedAt: entry.savedAt ?? 0 };
    }
  }
  const favs = read<string[]>(KEYS.favs, []);
  const playlists = read<Playlist[]>(KEYS.playlists, []);
  const recent = read<string[]>(KEYS.recent, []);
  library.set({
    ready: true,
    favs: Array.isArray(favs) ? favs : [],
    playlists: Array.isArray(playlists) ? playlists : [],
    recent: Array.isArray(recent) ? recent : [],
    downloads,
  });
}

export function toggleFav(id: string) {
  const { favs } = library.get();
  const next = favs.includes(id) ? favs.filter((fav) => fav !== id) : [id, ...favs];
  library.set({ favs: next });
  write(KEYS.favs, next);
  return next.includes(id);
}

function savePlaylists(playlists: Playlist[]) {
  library.set({ playlists });
  write(KEYS.playlists, playlists);
}

export function createPlaylist(name: string) {
  const clean = name.trim().slice(0, 60);
  if (!clean) return null;
  const playlist: Playlist = { id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: clean, ids: [] };
  savePlaylists([playlist, ...library.get().playlists]);
  return playlist.id;
}

// Returns false when the track was already in the playlist.
export function addToPlaylist(playlistId: string, trackId: string) {
  let added = false;
  savePlaylists(library.get().playlists.map((playlist) => {
    if (playlist.id !== playlistId || playlist.ids.includes(trackId)) return playlist;
    added = true;
    return { ...playlist, ids: [...playlist.ids, trackId] };
  }));
  return added;
}

export function removeFromPlaylist(playlistId: string, trackId: string) {
  savePlaylists(library.get().playlists.map((playlist) => (
    playlist.id === playlistId ? { ...playlist, ids: playlist.ids.filter((id) => id !== trackId) } : playlist
  )));
}

export function deletePlaylist(playlistId: string) {
  savePlaylists(library.get().playlists.filter((playlist) => playlist.id !== playlistId));
}

export function pushRecent(id: string) {
  const next = [id, ...library.get().recent.filter((item) => item !== id)].slice(0, 30);
  library.set({ recent: next });
  write(KEYS.recent, next);
}

export function setDownloadProgress(id: string, progress: number | null) {
  const downloading = { ...library.get().downloading };
  if (progress === null) delete downloading[id];
  else downloading[id] = progress;
  library.set({ downloading });
}

export function recordDownload(entry: StoredDownload | null, removeId?: string) {
  const stored = read<StoredDownload[]>(KEYS.downloads, []);
  const list = Array.isArray(stored) ? stored : [];
  const targetId = entry?.id ?? removeId;
  const next = list.filter((item) => item.id !== targetId);
  if (entry) next.unshift(entry);
  write(KEYS.downloads, next);
  const downloads = { ...library.get().downloads };
  if (entry) downloads[entry.id] = { size: entry.size ?? 0, savedAt: entry.savedAt };
  else if (removeId) delete downloads[removeId];
  library.set({ downloads });
}

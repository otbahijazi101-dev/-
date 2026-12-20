'use client';

import { createStore } from './store';
import { library, pushRecent } from './library';
import { addListening, saveListening } from './listening';
import { offlineUrl, streamUrl } from './offline';
import { afterLoadFailure, countsAsPlay, nextIndex, pickRandom, sleepMinutesLeft, type Repeat } from './queue';
import type { Track } from './types';

export type { Repeat };

export type PlayerState = {
  queue: Track[];
  index: number;
  // Name of the list the queue came from, shown on the player screen.
  source: string;
  playing: boolean;
  buffering: boolean;
  pos: number;
  dur: number;
  shuffle: boolean;
  repeat: Repeat;
  // 'offline' when the track needs a connection, 'failed' when the file could not be played.
  error: 'offline' | 'failed' | null;
  // Time in milliseconds at which playback stops by itself, or null when the sleep timer is off.
  sleepAt: number | null;
  // Whole minutes left on the sleep timer, refreshed while playing; 0 when it is off.
  sleepLeft: number;
  // True when playback should stop at the end of the current track.
  sleepAfterTrack: boolean;
};

export type Resume = { id: string; pos: number; ids: string[]; source: string };

const RESUME_KEY = 'sama3ni-resume-v1';
const SETTINGS_KEY = 'sama3ni-player-v1';

export const player = createStore<PlayerState>({
  queue: [], index: -1, source: '', playing: false, buffering: false, pos: 0, dur: 0,
  shuffle: false, repeat: 'off', error: null, sleepAt: null, sleepLeft: 0, sleepAfterTrack: false,
});

let audio: HTMLAudioElement | null = null;
let played: number[] = [];
let lastResumeSave = 0;
let lastPositionState = 0;
let albumName = 'سمّعني';
// Seconds actually heard of the current track, used to count a play once.
let listened = 0;
let lastTime = 0;
let counted = false;
// Seconds heard of the track `heardId` that the server has not been told about yet.
let unreported = 0;
let heardId = '';
// True when the current track started by itself after the one before it, not from a tap.
let cameByItself = false;
// Fresh attempts made at loading the current track, and tracks in a row that would not load.
let attempts = 0;
let failedInRow = 0;

export function currentTrack(state: PlayerState = player.get()) {
  return state.index >= 0 ? state.queue[state.index] ?? null : null;
}

function isDownloaded(id: string) {
  return Boolean(library.get().downloads[id]);
}

function sourceFor(track: Track) {
  const controlled = typeof navigator !== 'undefined' && Boolean(navigator.serviceWorker?.controller);
  return isDownloaded(track.id) && controlled ? offlineUrl(track.id) : streamUrl(track.id);
}

function saveResume(force = false) {
  const state = player.get();
  const track = currentTrack(state);
  if (!track) return;
  const now = Date.now();
  if (!force && now - lastResumeSave < 5000) return;
  lastResumeSave = now;
  const resume: Resume = {
    id: track.id,
    pos: Math.floor(audio?.currentTime ?? state.pos),
    ids: state.queue.slice(0, 500).map((item) => item.id),
    source: state.source,
  };
  try {
    localStorage.setItem(RESUME_KEY, JSON.stringify(resume));
  } catch {
    // Storage is blocked: resuming is simply unavailable.
  }
}

export function readResume(): Resume | null {
  try {
    const raw = localStorage.getItem(RESUME_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Resume;
    return value && typeof value.id === 'string' && Array.isArray(value.ids) ? value : null;
  } catch {
    return null;
  }
}

function saveSettings() {
  const { shuffle, repeat } = player.get();
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ shuffle, repeat }));
  } catch {
    // Storage is blocked: the choice lasts for this visit only.
  }
}

export function hydratePlayer(siteName: string) {
  albumName = siteName;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return;
    const value = JSON.parse(raw) as { shuffle?: boolean; repeat?: Repeat };
    player.set({
      shuffle: Boolean(value.shuffle),
      repeat: value.repeat === 'all' || value.repeat === 'one' ? value.repeat : 'off',
    });
  } catch {
    // Keep the defaults.
  }
}

function updateMediaSession(track: Track) {
  if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
  const artwork = track.cover
    ? [{ src: `/api/tracks/${track.id}/cover`, sizes: '512x512' }]
    : [{ src: '/api/branding/icon/512', sizes: '512x512', type: 'image/png' }];
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: track.artist ?? albumName,
    album: albumName,
    artwork,
  });
}

function updatePositionState(media: HTMLAudioElement) {
  if (!('mediaSession' in navigator) || !Number.isFinite(media.duration) || media.duration <= 0) return;
  const now = Date.now();
  if (now - lastPositionState < 1000) return;
  lastPositionState = now;
  try {
    navigator.mediaSession.setPositionState({
      duration: media.duration,
      playbackRate: media.playbackRate || 1,
      position: Math.max(0, Math.min(media.currentTime, media.duration)),
    });
  } catch {
    // Some browsers reject the state while the media is still loading.
  }
}

function element() {
  if (audio) return audio;
  const media = new Audio();
  media.preload = 'auto';
  audio = media;

  media.addEventListener('playing', () => { failedInRow = 0; player.set({ playing: true, buffering: false, error: null }); });
  media.addEventListener('pause', () => { player.set({ playing: false }); saveResume(true); reportListening(false); });
  media.addEventListener('waiting', () => player.set({ buffering: true }));
  media.addEventListener('canplay', () => player.set({ buffering: false }));
  media.addEventListener('durationchange', () => {
    if (Number.isFinite(media.duration) && media.duration > 0) player.set({ dur: media.duration });
  });
  media.addEventListener('timeupdate', () => {
    if (Math.abs(media.currentTime - player.get().pos) >= 0.25) player.set({ pos: media.currentTime });
    updatePositionState(media);
    saveResume();
    countPlay(media);
    const { sleepAt, sleepLeft } = player.get();
    if (sleepAt) {
      const left = sleepMinutesLeft(sleepAt, Date.now());
      if (left === 0) { player.set({ sleepAt: null, sleepLeft: 0 }); media.pause(); }
      else if (left !== sleepLeft) player.set({ sleepLeft: left });
    }
  });
  media.addEventListener('ended', () => {
    if (player.get().sleepAfterTrack) {
      player.set({ sleepAfterTrack: false, playing: false });
      saveResume(true);
      return;
    }
    next(true);
  });
  media.addEventListener('error', () => {
    if (!media.getAttribute('src')) return;
    const state = player.get();
    const step = afterLoadFailure(attempts, navigator.onLine, cameByItself, failedInRow);
    if (step === 'retry') {
      attempts += 1;
      load(state.index, state.pos, true);
      return;
    }
    if (step === 'skip') {
      failedInRow += 1;
      advance(true, true);
      return;
    }
    player.set({ playing: false, buffering: false, error: navigator.onLine ? 'failed' : 'offline' });
  });

  if ('mediaSession' in navigator) {
    const handle = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // This browser does not support the action.
      }
    };
    handle('play', () => toggle(true));
    handle('pause', () => toggle(false));
    handle('previoustrack', () => previous());
    handle('nexttrack', () => next(false));
    handle('seekto', (details) => { if (details.seekTime != null) seek(details.seekTime); });
  }

  window.addEventListener('pagehide', () => { saveResume(true); reportListening(false); });
  return media;
}

// `fresh` asks the server again for the file's address instead of using the one this browser remembers.
function load(index: number, startAt = 0, fresh = false) {
  const state = player.get();
  const track = state.queue[index];
  if (!track) return;
  const media = element();
  if (!fresh) attempts = 0;
  reportListening(true);
  heardId = track.id;
  player.set({ index, pos: startAt, dur: track.dur || 0, error: null, buffering: true });
  listened = 0;
  lastTime = startAt;
  counted = false;
  clearDueSleep();

  if (!navigator.onLine && !isDownloaded(track.id)) {
    media.pause();
    player.set({ playing: false, buffering: false, error: 'offline' });
    return;
  }

  media.src = fresh ? `${streamUrl(track.id)}?fresh=${Date.now()}` : sourceFor(track);
  if (startAt > 0) {
    media.addEventListener('loadedmetadata', () => {
      try {
        media.currentTime = startAt;
      } catch {
        // Not seekable yet: playback starts from the beginning.
      }
    }, { once: true });
  }
  // play() stays in the same call stack as the tap: iOS refuses playback started later.
  const started = media.play();
  if (started) started.catch(() => player.set({ playing: false, buffering: false }));
  updateMediaSession(track);
  pushRecent(track.id);
  saveResume(true);
}

// Starts a list from the given position. Call it directly from a tap handler.
export function playList(tracks: Track[], index: number, source: string, startAt = 0) {
  if (!tracks.length) return;
  played = [];
  cameByItself = false;
  failedInRow = 0;
  player.set({ queue: tracks, source });
  load(Math.max(0, Math.min(index, tracks.length - 1)), startAt);
}

export function toggle(force?: boolean) {
  const state = player.get();
  if (!currentTrack(state)) return;
  const media = element();
  const shouldPlay = force ?? media.paused;
  if (!shouldPlay) { media.pause(); return; }
  clearDueSleep();
  if (!media.getAttribute('src') || state.error) { cameByItself = false; failedInRow = 0; load(state.index, state.pos); return; }
  const started = media.play();
  if (started) started.catch(() => player.set({ playing: false }));
}

// Counts one anonymous play after enough of the track was really heard.
function countPlay(media: HTMLAudioElement) {
  const delta = media.currentTime - lastTime;
  lastTime = media.currentTime;
  if (delta > 0 && delta < 2) {
    listened += delta;
    unreported += delta;
    addListening(delta);
  }
  if (counted || !navigator.onLine) return;
  const track = currentTrack();
  if (!track || !countsAsPlay(listened, media.duration)) return;
  counted = true;
  void fetch(`/api/tracks/${encodeURIComponent(track.id)}/played`, { method: 'POST', keepalive: true }).catch(() => undefined);
}

// Saves the listening time on this device and adds it to the track's total on the server.
// `leaving` is true when playback is moving to another track, so a few leftover seconds are dropped.
function reportListening(leaving: boolean) {
  saveListening();
  const seconds = Math.round(unreported);
  if (seconds < 5 || !navigator.onLine) {
    if (leaving) unreported = 0;
    return;
  }
  unreported = 0;
  if (!heardId) return;
  void fetch(`/api/tracks/${encodeURIComponent(heardId)}/listened`, {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ seconds }),
  }).catch(() => undefined);
}

// A timer that ran out while playback was paused must not stop the next play.
function clearDueSleep() {
  const { sleepAt } = player.get();
  if (sleepAt && Date.now() >= sleepAt) player.set({ sleepAt: null, sleepLeft: 0 });
}

// Stops playback after the given minutes, or at the end of the current track; null turns the timer off.
export function setSleep(choice: number | 'track' | null) {
  if (choice === 'track') player.set({ sleepAt: null, sleepLeft: 0, sleepAfterTrack: true });
  else if (choice === null) player.set({ sleepAt: null, sleepLeft: 0, sleepAfterTrack: false });
  else player.set({ sleepAt: Date.now() + choice * 60000, sleepLeft: choice, sleepAfterTrack: false });
}

// `auto` is true when the previous track finished by itself.
export function next(auto = false) {
  advance(auto, false);
}

// `passing` is true when the current track would not load and is being passed over.
function advance(auto: boolean, passing: boolean) {
  const state = player.get();
  if (state.index < 0 || !state.queue.length) return;
  cameByItself = auto;
  if (!auto) failedInRow = 0;
  // Repeating one track makes no sense for a track that cannot be played.
  const repeat = passing && state.repeat === 'one' ? 'off' : state.repeat;
  if (auto && repeat === 'one') { load(state.index); return; }

  let target: number | null;
  if (state.shuffle && state.queue.length > 1) {
    const pick = pickRandom(state.index, state.queue.length, played);
    if (pick.reset) played = [];
    target = pick.target;
  } else {
    target = nextIndex(state.index, state.queue.length, repeat, auto);
  }
  if (target === null || (passing && target === state.index)) {
    audio?.pause();
    player.set({ playing: false, buffering: false, pos: 0, error: passing ? 'failed' : null });
    return;
  }
  played.push(state.index);
  load(target);
}

export function previous() {
  const state = player.get();
  if (state.index < 0) return;
  if ((audio?.currentTime ?? 0) > 3) { seek(0); return; }
  cameByItself = false;
  failedInRow = 0;
  const last = played.pop();
  load(last ?? Math.max(0, state.index - 1));
}

export function seek(seconds: number) {
  const media = audio;
  const state = player.get();
  const limit = media && Number.isFinite(media.duration) && media.duration > 0 ? media.duration : state.dur;
  const target = Math.max(0, limit ? Math.min(seconds, limit - 0.25) : seconds);
  player.set({ pos: target });
  if (media?.getAttribute('src')) {
    try {
      media.currentTime = target;
    } catch {
      // Not seekable yet.
    }
  }
}

export function toggleShuffle() {
  played = [];
  player.set({ shuffle: !player.get().shuffle });
  saveSettings();
}

export function cycleRepeat() {
  const order: Repeat[] = ['off', 'all', 'one'];
  player.set({ repeat: order[(order.indexOf(player.get().repeat) + 1) % order.length] });
  saveSettings();
}

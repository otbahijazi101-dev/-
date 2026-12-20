// Pure playback rules, kept free of browser APIs so they can be tested on their own.
export type Repeat = 'off' | 'all' | 'one';

// Index to play after `index`, or null when playback should stop at the end of the list.
// `auto` is true when the previous track finished by itself.
export function nextIndex(index: number, total: number, repeat: Repeat, auto: boolean): number | null {
  if (total <= 0) return null;
  if (auto && repeat === 'one') return index;
  if (index + 1 < total) return index + 1;
  return auto && repeat === 'off' ? null : 0;
}

// Picks a track that has not played in this shuffle round. `reset` is true when a new round starts.
export function pickRandom(index: number, total: number, played: number[], random: () => number = Math.random) {
  if (total <= 1) return { target: index, reset: false };
  let seen = new Set([...played, index]);
  let reset = false;
  if (seen.size >= total) { seen = new Set([index]); reset = true; }
  const remaining: number[] = [];
  for (let i = 0; i < total; i++) if (!seen.has(i)) remaining.push(i);
  return { target: remaining[Math.floor(random() * remaining.length)], reset };
}

// Whole minutes left on the sleep timer, rounded up; 0 when it is off or already due.
export function sleepMinutesLeft(sleepAt: number | null, now: number) {
  if (!sleepAt || sleepAt <= now) return 0;
  return Math.ceil((sleepAt - now) / 60000);
}

// A play counts once the listener has heard 30 seconds, or half of a shorter track.
export function countsAsPlay(listened: number, duration: number) {
  if (!(listened > 0)) return false;
  const threshold = duration > 0 ? Math.min(30, duration / 2) : 30;
  return listened >= threshold;
}

// What to do when a track cannot be loaded. First one more try with a fresh address, because a saved
// link to the file goes out of date when the file is replaced. After that, a track that was reached by
// itself is passed over so the listener is not left in silence; a few failures in a row stop playback.
export function afterLoadFailure(attempts: number, online: boolean, auto: boolean, failedInRow: number): 'retry' | 'skip' | 'stop' {
  if (!online) return 'stop';
  if (attempts < 1) return 'retry';
  return auto && failedInRow < 3 ? 'skip' : 'stop';
}

// The list to play when a track is picked from search results: the results first, then everything else,
// so playback carries on after the last result.
export function queueFromSearch<T>(results: T[], all: T[]) {
  if (results.length === all.length) return all;
  const found = new Set(results);
  return [...results, ...all.filter((item) => !found.has(item))];
}

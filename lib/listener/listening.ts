'use client';

import { createStore } from './store';

const KEY = 'sama3ni-listened-v1';

// Seconds this listener has heard on this device, across all visits.
export const listening = createStore<{ seconds: number }>({ seconds: 0 });

// Heard since the last save. Kept apart so two open tabs add to the stored total instead of overwriting it.
let unsaved = 0;

function stored() {
  try {
    const value = Number(localStorage.getItem(KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function hydrateListening() {
  listening.set({ seconds: stored() + unsaved });
}

export function saveListening() {
  if (!unsaved) return;
  const total = stored() + unsaved;
  unsaved = 0;
  try {
    localStorage.setItem(KEY, String(Math.round(total)));
  } catch {
    // Storage is blocked: the total lasts for this visit only.
  }
  listening.set({ seconds: total });
}

export function addListening(seconds: number) {
  unsaved += seconds;
  listening.set({ seconds: listening.get().seconds + seconds });
  if (unsaved >= 10) saveListening();
}

'use client';

import { createStore } from './store';

// Black and gold is the app's own look. The light one is there for whoever asks for it.
export type Look = 'dark' | 'light';

const KEY = 'sama3ni-look-v2';
const BAR_COLOR: Record<Look, string> = { dark: '#0A0805', light: '#FAF5E8' };

export const theme = createStore<{ look: Look }>({ look: 'dark' });

function apply(look: Look) {
  const root = document.documentElement;
  if (look === 'light') root.setAttribute('data-theme', 'light');
  else root.removeAttribute('data-theme');

  // Keep the browser's own bar in the same colour.
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = BAR_COLOR[look];
}

export function hydrateTheme() {
  let look: Look = 'dark';
  try {
    if (localStorage.getItem(KEY) === 'light') look = 'light';
  } catch {
    // Storage is blocked: stay on the app's own look.
  }
  theme.set({ look });
  apply(look);
}

export function setTheme(look: Look) {
  theme.set({ look });
  apply(look);
  try {
    if (look === 'light') localStorage.setItem(KEY, look);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked: the choice lasts for this visit only.
  }
}

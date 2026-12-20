'use client';

import { createStore } from './store';

export type ThemeChoice = 'auto' | 'dark' | 'light';

const KEY = 'sama3ni-theme-v1';
const BAR_COLOR = { dark: '#0E1A1B', light: '#F4F7F6' };

export const theme = createStore<{ choice: ThemeChoice }>({ choice: 'auto' });

let originalBars: Array<[HTMLMetaElement, string]> | null = null;

function apply(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', choice);

  // Keep the browser's own bar in the chosen colour too.
  if (!originalBars) {
    originalBars = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((meta) => [meta, meta.content]);
  }
  for (const [meta, content] of originalBars) meta.content = choice === 'auto' ? content : BAR_COLOR[choice];
}

export function hydrateTheme() {
  let choice: ThemeChoice = 'auto';
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'dark' || saved === 'light') choice = saved;
  } catch {
    // Storage is blocked: follow the device setting.
  }
  theme.set({ choice });
  apply(choice);
}

export function setTheme(choice: ThemeChoice) {
  theme.set({ choice });
  apply(choice);
  try {
    if (choice === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Storage is blocked: the choice lasts for this visit only.
  }
}

// The look on screen right now, whether chosen here or taken from the device.
export function currentLook(): 'dark' | 'light' {
  const { choice } = theme.get();
  if (choice !== 'auto') return choice;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

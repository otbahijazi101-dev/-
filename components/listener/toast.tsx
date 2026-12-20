'use client';

import { createStore, useStore } from '@/lib/listener/store';

const toastStore = createStore<{ message: string | null }>({ message: null });
let timer: number | undefined;

export function toast(message: string) {
  window.clearTimeout(timer);
  toastStore.set({ message });
  timer = window.setTimeout(() => toastStore.set({ message: null }), 2600);
}

export function Toast() {
  const message = useStore(toastStore, (state) => state.message);
  return (
    <div className="toast-zone" role="status" aria-live="polite">
      {message ? <div className="toast">{message}</div> : null}
    </div>
  );
}

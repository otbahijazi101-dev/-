'use client';

import { useEffect, useRef } from 'react';

// Open sheets and screens, innermost last. The phone's back button closes the top one.
const stack: Array<() => void> = [];
let ignorePops = 0;
let listening = false;

function onPopState() {
  if (ignorePops > 0) { ignorePops--; return; }
  const close = stack.pop();
  if (close) close();
}

// Lets the back button (and Escape) close an overlay instead of leaving the app.
// To close an open layer from code, call window.history.back().
export function useBackLayer(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; });

  useEffect(() => {
    if (!open) return;
    if (!listening) { window.addEventListener('popstate', onPopState); listening = true; }
    const entry = () => closeRef.current();
    stack.push(entry);
    window.history.pushState(window.history.state, '');
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && stack[stack.length - 1] === entry) window.history.back();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      const index = stack.indexOf(entry);
      if (index === -1) return;
      // Closed from code rather than by the back button: drop the history entry we added.
      stack.splice(index, 1);
      ignorePops++;
      window.history.back();
    };
  }, [open]);
}

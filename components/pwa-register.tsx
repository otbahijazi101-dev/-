'use client';

import { useEffect } from 'react';

export function PwaRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    // Scripts and styles loaded before the worker took control are handed to it,
    // so the app can open offline after the first visit.
    const shareLoadedFiles = () => {
      const urls = performance.getEntriesByType('resource')
        .map((entry) => entry.name)
        .filter((name) => name.startsWith(`${window.location.origin}/_next/static/`));
      void navigator.serviceWorker.ready
        .then((registration) => registration.active?.postMessage({ type: 'CACHE_STATIC', urls }))
        .catch(() => undefined);
    };

    const register = () => {
      void navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(shareLoadedFiles).catch(() => undefined);
    };

    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);

  return null;
}

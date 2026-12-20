'use client';

import { useEffect } from 'react';

// Pages that still use the older stylesheets leave them on the document after an in-app
// navigation. A reload drops them, so the two looks never mix.
export function StaleStyleGuard() {
  useEffect(() => {
    if (getComputedStyle(document.documentElement).getPropertyValue('--sc-orange').trim()) window.location.reload();
  }, []);

  return null;
}

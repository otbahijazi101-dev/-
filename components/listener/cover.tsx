import type { Track } from '@/lib/listener/types';

const TINTS = ['#2B4A4E', '#4A3F2B', '#3A3350', '#2F4A38', '#4A2F36', '#2B3F52', '#4A442B'];

export function tintFor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return TINTS[hash % TINTS.length];
}

// A track's own artwork when it has one, otherwise a tinted tile with the title's first letter.
export function Cover({ track, className = '' }: { track: Track; className?: string }) {
  return (
    <span className={`cover ${className}`} style={{ background: tintFor(track.id) }} aria-hidden="true">
      {track.cover
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={`/api/tracks/${track.id}/cover`} alt="" loading="lazy" decoding="async" />
        : track.title.trim().charAt(0).replace(/[أإآٱ]/, 'ا') || '♪'}
    </span>
  );
}

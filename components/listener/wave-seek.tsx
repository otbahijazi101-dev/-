'use client';

import { useMemo, useState } from 'react';
import { formatTime } from '@/lib/listener/text';
import type { Track } from '@/lib/listener/types';

const BARS = 48;

function fallbackWave(seed: string) {
  let hash = 7;
  for (let i = 0; i < seed.length; i++) hash = (hash * 33 + seed.charCodeAt(i)) >>> 0;
  return Array.from({ length: BARS }, (_, i) => {
    const edge = Math.min(1, i / 5, (BARS - 1 - i) / 5);
    const value = Math.abs(Math.sin(i * 0.71 + (hash % 13)) * 0.6 + Math.sin(i * 0.23 + (hash % 7)) * 0.4);
    return value * (0.45 + 0.55 * edge);
  });
}

// The track's waveform doubles as the seek bar. A range input on top keeps it draggable and accessible.
export function WaveSeek({ track, pos, dur, onSeek }: { track: Track; pos: number; dur: number; onSeek: (seconds: number) => void }) {
  const [drag, setDrag] = useState<number | null>(null);
  const bars = useMemo(() => track.wave ?? fallbackWave(track.id), [track.id, track.wave]);
  const shown = drag ?? pos;
  const ratio = dur > 0 ? Math.min(1, shown / dur) : 0;

  const commit = () => {
    if (drag === null) return;
    onSeek(drag);
    setDrag(null);
  };

  return (
    <div className="wave" dir="ltr">
      <div className="wave-bars">
        {bars.map((value, index) => (
          <span
            key={index}
            className={(index + 0.5) / bars.length <= ratio ? 'is-played' : ''}
            style={{ height: `${Math.round(14 + 86 * Math.min(1, value))}%` }}
          />
        ))}
        <input
          type="range"
          min={0}
          max={Math.max(1, Math.floor(dur))}
          step={1}
          value={Math.floor(shown)}
          disabled={dur <= 0}
          onChange={(event) => setDrag(Number(event.target.value))}
          onPointerUp={commit}
          onTouchEnd={commit}
          onKeyUp={commit}
          onBlur={commit}
          aria-label="موضع التشغيل داخل النشيد"
          aria-valuetext={`${formatTime(shown)} من ${formatTime(dur)}`}
        />
      </div>
      <div className="wave-times">
        <span>{formatTime(shown)}</span>
        <span>{dur > 0 ? formatTime(dur) : '--:--'}</span>
      </div>
    </div>
  );
}

'use client';

import { currentTrack, next, player, toggle } from '@/lib/listener/player';
import { useStore } from '@/lib/listener/store';
import { Cover } from './cover';
import { NextIcon, PauseIcon, PlayIcon } from './icons';

export function MiniPlayer({ onOpen }: { onOpen: () => void }) {
  const track = useStore(player, (state) => currentTrack(state));
  const playing = useStore(player, (state) => state.playing);
  const buffering = useStore(player, (state) => state.buffering);
  const error = useStore(player, (state) => state.error);
  const percent = useStore(player, (state) => (state.dur > 0 ? Math.min(100, Math.round((state.pos / state.dur) * 200) / 2) : 0));

  if (!track) return null;

  const status = error === 'offline'
    ? 'يحتاج اتصالًا بالإنترنت'
    : error === 'failed'
      ? 'تعذّر التشغيل، حاول مرة أخرى'
      : buffering && !playing ? 'جارٍ التحميل…' : track.artist ?? 'اضغط لفتح شاشة التشغيل';

  return (
    <div className="mini">
      <div className="mini-progress" dir="ltr"><span style={{ width: `${percent}%` }} /></div>
      <div className="mini-body">
        <button type="button" className="mini-open" onClick={onOpen} aria-label={`فتح شاشة التشغيل: ${track.title}`}>
          <Cover track={track} />
          <span className="row-text">
            <span className="mini-title">{track.title}</span>
            <span className={`row-sub${error ? ' is-warn' : ''}`}>{status}</span>
          </span>
        </button>
        <button type="button" className="icon-btn" onClick={() => toggle()} aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}>
          {playing ? <PauseIcon size={26} /> : <PlayIcon size={26} />}
        </button>
        <button type="button" className="icon-btn" onClick={() => next(false)} aria-label="النشيد التالي">
          <NextIcon size={22} />
        </button>
      </div>
    </div>
  );
}

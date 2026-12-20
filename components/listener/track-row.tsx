'use client';

import { memo } from 'react';
import { library, toggleFav } from '@/lib/listener/library';
import { currentTrack, player } from '@/lib/listener/player';
import { useStore } from '@/lib/listener/store';
import { formatTime } from '@/lib/listener/text';
import type { Track } from '@/lib/listener/types';
import { Cover } from './cover';
import { BarsIcon, CheckIcon, HeartIcon, MoreIcon } from './icons';

type Props = {
  track: Track;
  onPlay: (track: Track) => void;
  onMore: (track: Track) => void;
};

export const TrackRow = memo(function TrackRow({ track, onPlay, onMore }: Props) {
  const isCurrent = useStore(player, (state) => currentTrack(state)?.id === track.id);
  const isPlaying = useStore(player, (state) => state.playing && currentTrack(state)?.id === track.id);
  const liked = useStore(library, (state) => state.favs.includes(track.id));
  const saved = useStore(library, (state) => Boolean(state.downloads[track.id]));
  const progress = useStore(library, (state) => state.downloading[track.id] ?? -1);

  const details = [track.artist, track.dur ? formatTime(track.dur) : null].filter(Boolean).join(' · ');

  return (
    <li className={`row${isCurrent ? ' is-current' : ''}`}>
      <button type="button" className="row-main" onClick={() => onPlay(track)} aria-label={`تشغيل ${track.title}`}>
        <span className="row-cover">
          <Cover track={track} />
          {isCurrent ? <span className={`row-eq${isPlaying ? ' is-playing' : ''}`}><BarsIcon /></span> : null}
        </span>
        <span className="row-text">
          <span className="row-title">{track.title}</span>
          <span className="row-sub">
            {progress >= 0 ? <span className="row-flag">جارٍ التحميل {progress}%</span> : null}
            {progress < 0 && saved ? <span className="row-flag" title="محفوظ على الجهاز"><CheckIcon size={12} /></span> : null}
            {details}
          </span>
        </span>
      </button>
      <button
        type="button"
        className={`icon-btn row-heart${liked ? ' is-on' : ''}`}
        onClick={() => toggleFav(track.id)}
        aria-label={liked ? 'إزالة من المفضلة' : 'أضف إلى المفضلة'}
        aria-pressed={liked}
      >
        <HeartIcon size={20} filled={liked} />
      </button>
      <button type="button" className="icon-btn row-more" onClick={() => onMore(track)} aria-label={`خيارات ${track.title}`}>
        <MoreIcon size={18} />
      </button>
    </li>
  );
});

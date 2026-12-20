'use client';

import { library, toggleFav } from '@/lib/listener/library';
import { downloadTrack } from '@/lib/listener/offline';
import { currentTrack, cycleRepeat, next, player, previous, seek, toggle, toggleShuffle } from '@/lib/listener/player';
import { useStore } from '@/lib/listener/store';
import type { Track } from '@/lib/listener/types';
import { Cover } from './cover';
import {
  CheckIcon, ChevronDownIcon, DownloadIcon, HeartIcon, ListAddIcon, MoreIcon, NextIcon, PauseIcon, PlayIcon,
  PrevIcon, RepeatIcon, ShareIcon, ShuffleIcon,
} from './icons';
import { useBackLayer } from './layers';
import { toast } from './toast';
import { WaveSeek } from './wave-seek';

type Props = {
  open: boolean;
  onClose: () => void;
  onMore: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onShare: (track: Track) => void;
};

const REPEAT_LABEL = { off: 'التكرار متوقف', all: 'تكرار القائمة', one: 'تكرار النشيد' } as const;

export function NowPlaying({ open, onClose, onMore, onAddToPlaylist, onShare }: Props) {
  const track = useStore(player, (state) => currentTrack(state));
  const source = useStore(player, (state) => state.source);
  const playing = useStore(player, (state) => state.playing);
  const pos = useStore(player, (state) => state.pos);
  const dur = useStore(player, (state) => state.dur);
  const shuffle = useStore(player, (state) => state.shuffle);
  const repeat = useStore(player, (state) => state.repeat);
  const error = useStore(player, (state) => state.error);
  const trackId = track?.id ?? '';
  const liked = useStore(library, (state) => state.favs.includes(trackId));
  const saved = useStore(library, (state) => Boolean(state.downloads[trackId]));
  const progress = useStore(library, (state) => state.downloading[trackId] ?? -1);

  const visible = open && Boolean(track);
  useBackLayer(visible, onClose);

  if (!track) return null;

  const save = async () => {
    if (saved) { toast('محفوظ على جهازك بالفعل'); return; }
    if (progress >= 0) return;
    const done = await downloadTrack(track);
    toast(done ? 'تم الحفظ، يعمل الآن بدون إنترنت' : 'تعذّر الحفظ، حاول مع اتصال أفضل');
  };

  const note = error === 'offline'
    ? 'هذا النشيد غير محفوظ، ويحتاج اتصالًا بالإنترنت'
    : error === 'failed' ? 'تعذّر التشغيل، اضغط تشغيل للمحاولة مرة أخرى' : track.artist ?? '\u00A0';

  return (
    <section className={`np${visible ? ' is-open' : ''}`} aria-label="شاشة التشغيل" aria-hidden={!visible} inert={!visible}>
      <header className="np-top">
        <button type="button" className="icon-btn" onClick={() => window.history.back()} aria-label="تصغير شاشة التشغيل">
          <ChevronDownIcon size={26} />
        </button>
        <p className="np-source">يُشغَّل من <strong>{source}</strong></p>
        <button type="button" className="icon-btn" onClick={() => onMore(track)} aria-label="خيارات النشيد">
          <MoreIcon size={20} />
        </button>
      </header>

      <div className={`np-art${playing ? ' is-playing' : ''}`}>
        <Cover track={track} className="np-cover" />
      </div>

      <div className="np-info">
        <div className="np-heading">
          <div className="row-text">
            <h2 className="np-title">{track.title}</h2>
            <p className={`np-artist${error ? ' is-warn' : ''}`}>{note}</p>
          </div>
          <button
            type="button"
            className={`icon-btn np-heart${liked ? ' is-on' : ''}`}
            onClick={() => toggleFav(track.id)}
            aria-label={liked ? 'إزالة من المفضلة' : 'أضف إلى المفضلة'}
            aria-pressed={liked}
          >
            <HeartIcon size={26} filled={liked} />
          </button>
        </div>
        <WaveSeek track={track} pos={pos} dur={dur} onSeek={seek} />
      </div>

      <div className="np-controls" dir="ltr">
        <button type="button" className={`icon-btn np-toggle${shuffle ? ' is-on' : ''}`} onClick={toggleShuffle} aria-label="تشغيل عشوائي" aria-pressed={shuffle}>
          <ShuffleIcon size={22} />
        </button>
        <button type="button" className="icon-btn np-skip" onClick={previous} aria-label="النشيد السابق"><PrevIcon size={30} /></button>
        <button type="button" className="np-play" onClick={() => toggle()} aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}>
          {playing ? <PauseIcon size={34} /> : <PlayIcon size={34} />}
        </button>
        <button type="button" className="icon-btn np-skip" onClick={() => next(false)} aria-label="النشيد التالي"><NextIcon size={30} /></button>
        <button type="button" className={`icon-btn np-toggle${repeat !== 'off' ? ' is-on' : ''}`} onClick={cycleRepeat} aria-label={REPEAT_LABEL[repeat]}>
          <RepeatIcon size={22} />
          {repeat === 'one' ? <span className="np-badge">1</span> : null}
        </button>
      </div>

      <div className="np-actions">
        <button type="button" className="np-action" onClick={save}>
          {saved ? <CheckIcon size={18} /> : <DownloadIcon size={18} />}
          <span>{progress >= 0 ? `${progress}%` : saved ? 'محفوظ' : 'تحميل'}</span>
        </button>
        <button type="button" className="np-action" onClick={() => onAddToPlaylist(track)}>
          <ListAddIcon size={18} /><span>إلى قائمة</span>
        </button>
        <button type="button" className="np-action" onClick={() => onShare(track)}>
          <ShareIcon size={18} /><span>مشاركة</span>
        </button>
      </div>
    </section>
  );
}

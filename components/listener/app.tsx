'use client';

import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@/app/listener.css';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { PwaRegister } from '@/components/pwa-register';
import { hydrateLibrary } from '@/lib/listener/library';
import { hydrateListening } from '@/lib/listener/listening';
import { hydratePlayer, playList, player, readResume, toggleShuffle, type Resume } from '@/lib/listener/player';
import { hydrateTheme, setTheme, theme } from '@/lib/listener/theme';
import { queueFromSearch } from '@/lib/listener/queue';
import { useStore } from '@/lib/listener/store';
import { foldArabic, formatTime } from '@/lib/listener/text';
import type { Catalog, Track } from '@/lib/listener/types';
import { BrandMark, ContrastIcon, HeartIcon, MusicIcon, PlayIcon, SearchIcon, ShuffleIcon } from './icons';
import { useBackLayer } from './layers';
import { LibraryView, ListView, type InstallEvent, type View } from './library-view';
import { MiniPlayer } from './mini-player';
import { NowPlaying } from './now-playing';
import { Toast, toast } from './toast';
import { TrackRow } from './track-row';
import { TrackSheet, type SheetTarget } from './track-sheet';

const ALL = 'كل الأناشيد';

type Props = {
  catalog: Catalog;
  // Set when the app opens from a shared track link.
  focusId?: string;
};

export function ListenerApp({ catalog, focusId }: Props) {
  const [tab, setTab] = useState<'home' | 'library'>('home');
  const [view, setView] = useState<View | null>(null);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [query, setQuery] = useState('');
  const [resume, setResume] = useState<Resume | null>(null);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const started = useStore(player, (state) => state.index >= 0);

  const { tracks, lists, siteName, logo } = catalog;
  const byId = useMemo(() => new Map(tracks.map((track) => [track.id, track])), [tracks]);
  const folded = useMemo(
    () => new Map(tracks.map((track) => [track.id, foldArabic(`${track.title} ${track.artist ?? ''}`)])),
    [tracks],
  );

  useEffect(() => {
    // Arriving from a studio page without a full reload would leave its stylesheets on the page.
    if (getComputedStyle(document.documentElement).getPropertyValue('--sc-orange').trim()) {
      window.location.reload();
      return;
    }

    hydrateTheme();
    hydrateLibrary();
    hydrateListening();
    hydratePlayer(siteName);
    setResume(readResume());

    const list = new URLSearchParams(window.location.search).get('list');
    if (list && lists.some((item) => item.id === list)) {
      setTab('library');
      setView({ kind: 'ready', id: list });
    }

    const onPrompt = (event: Event) => { event.preventDefault(); setInstallEvent(event as InstallEvent); };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [siteName, lists]);

  useBackLayer(view !== null, () => setView(null));

  const results = useMemo(() => {
    const wanted = foldArabic(query);
    return wanted ? tracks.filter((track) => folded.get(track.id)?.includes(wanted)) : tracks;
  }, [query, tracks, folded]);

  const playHome = useCallback((track: Track) => {
    const list = queueFromSearch(results, tracks);
    playList(list, list.indexOf(track), ALL);
  }, [results, tracks]);
  const openMore = useCallback((track: Track, playlistId?: string) => setSheet({ track, mode: 'actions', playlistId }), []);
  const moreHome = useCallback((track: Track) => openMore(track), [openMore]);
  const openPicker = useCallback((track: Track) => setSheet({ track, mode: 'picker' }), []);

  const share = useCallback(async (track: Track) => {
    const url = `${window.location.origin}/track/${track.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: track.title, text: track.title, url });
      } catch {
        // The share sheet was dismissed.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast('تم نسخ الرابط');
    } catch {
      toast('تعذّر نسخ الرابط');
    }
  }, []);

  const shuffleAll = () => {
    if (!results.length) return;
    if (!player.get().shuffle) toggleShuffle();
    playList(results, Math.floor(Math.random() * results.length), ALL);
  };

  const flipLook = () => {
    const next = theme.get().look === 'dark' ? 'light' : 'dark';
    setTheme(next);
    toast(next === 'dark' ? 'المظهر الغامق' : 'المظهر الفاتح');
  };

  const goTab = (next: 'home' | 'library') => {
    setView(null);
    setTab(next);
  };

  const focus = focusId ? byId.get(focusId) : undefined;
  const resumeTrack = resume ? byId.get(resume.id) : undefined;
  let hero: { track: Track; label: string; sub: string; play: () => void } | null = null;
  if (!started && focus) {
    hero = {
      track: focus,
      label: 'وصلك هذا النشيد',
      sub: focus.dur ? formatTime(focus.dur) : '',
      play: () => playList(tracks, tracks.indexOf(focus), ALL),
    };
  } else if (!started && resume && resumeTrack) {
    hero = {
      track: resumeTrack,
      label: 'كمّل الاستماع',
      sub: resumeTrack.dur ? `${formatTime(resume.pos)} من ${formatTime(resumeTrack.dur)}` : formatTime(resume.pos),
      play: () => {
        const queue = resume.ids.map((id) => byId.get(id)).filter((track): track is Track => Boolean(track));
        const list = queue.includes(resumeTrack) ? queue : tracks;
        playList(list, list.indexOf(resumeTrack), resume.source || ALL, resume.pos);
      },
    };
  }

  return (
    <div className="app">
      <main className="screens">
        <div className="screen" hidden={tab !== 'home'}>
          <div className="page">
            <header className="brand">
              <span className="brand-mark"><BrandMark logo={logo} size={logo ? 40 : 26} /></span>
              <h1>{siteName}</h1>
              <button type="button" className="icon-btn" onClick={flipLook} aria-label="تبديل المظهر بين الغامق والفاتح">
                <ContrastIcon size={22} />
              </button>
            </header>
            <label className="search">
              <SearchIcon size={18} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="ابحث عن نشيد"
                aria-label="ابحث عن نشيد"
                enterKeyHint="search"
              />
            </label>
            {hero && !query ? (
              <div className="hero">
                <div className="row-text">
                  <span className="hero-label">{hero.label}</span>
                  <span className="hero-title">{hero.track.title}</span>
                </div>
                {hero.sub ? <span className="hero-sub">{hero.sub}</span> : null}
                <button type="button" className="hero-play" onClick={hero.play} aria-label={`تشغيل ${hero.track.title}`}>
                  <PlayIcon size={20} />
                </button>
              </div>
            ) : null}
            <div className="section-head">
              <h2>{query ? `نتائج البحث · ${results.length}` : `${ALL} · ${tracks.length}`}</h2>
              {results.length > 1 ? (
                <button type="button" className="text-btn" onClick={shuffleAll}><ShuffleIcon size={16} />تشغيل عشوائي</button>
              ) : null}
            </div>
            {results.length ? (
              <ul className="rows">
                {results.map((track) => <TrackRow key={track.id} track={track} onPlay={playHome} onMore={moreHome} />)}
              </ul>
            ) : (
              <p className="empty">{query ? `لا توجد نتائج لـ «${query}»` : 'لا توجد أناشيد منشورة بعد.'}</p>
            )}
          </div>
        </div>

        <div className="screen" hidden={tab !== 'library'} key={view ? JSON.stringify(view) : 'library'}>
          {view ? (
            <ListView view={view} catalog={catalog} byId={byId} onMore={openMore} />
          ) : (
            <LibraryView
              catalog={catalog}
              byId={byId}
              onOpen={setView}
              installEvent={installEvent}
              onInstalled={() => setInstallEvent(null)}
            />
          )}
        </div>
      </main>

      <MiniPlayer onOpen={() => setPlayerOpen(true)} />

      <nav className="tabs" aria-label="التنقل الرئيسي">
        <button type="button" className={tab === 'home' ? 'is-active' : ''} onClick={() => goTab('home')} aria-current={tab === 'home' ? 'page' : undefined}>
          <MusicIcon size={22} />الأناشيد
        </button>
        <button type="button" className={tab === 'library' ? 'is-active' : ''} onClick={() => goTab('library')} aria-current={tab === 'library' ? 'page' : undefined}>
          <HeartIcon size={22} />مكتبتي
        </button>
      </nav>

      <NowPlaying
        open={playerOpen}
        onClose={() => setPlayerOpen(false)}
        onMore={openMore}
        onAddToPlaylist={openPicker}
        onShare={share}
      />
      <TrackSheet target={sheet} onClose={() => setSheet(null)} onShare={share} />
      <Toast />
      <PwaRegister />
    </div>
  );
}

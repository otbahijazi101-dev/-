'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPlaylist, deletePlaylist, library } from '@/lib/listener/library';
import { listening } from '@/lib/listener/listening';
import { canSaveOffline, downloadTrack } from '@/lib/listener/offline';
import { playList, player, toggleShuffle } from '@/lib/listener/player';
import { useStore } from '@/lib/listener/store';
import { countLabel, formatBytes, formatListened } from '@/lib/listener/text';
import { setTheme, theme, type ThemeChoice } from '@/lib/listener/theme';
import type { Catalog, Track } from '@/lib/listener/types';
import { tintFor } from './cover';
import { BackIcon, ChevronEndIcon, ClockIcon, DownloadIcon, HeartIcon, PlayIcon, PlusIcon, ShuffleIcon, TrashIcon } from './icons';
import { toast } from './toast';
import { TrackRow } from './track-row';

export type View =
  | { kind: 'favs' | 'downloads' | 'recent' }
  | { kind: 'playlist'; id: string }
  | { kind: 'ready'; id: string };

export type InstallEvent = Event & { prompt: () => Promise<void> };

const LOOKS: Array<[ThemeChoice, string]> = [['auto', 'تلقائي'], ['light', 'فاتح'], ['dark', 'غامق']];

function Mosaic({ ids }: { ids: string[] }) {
  const tiles = [0, 1, 2, 3].map((index) => ids[index] ?? `tile-${index}`);
  return (
    <span className="mosaic" aria-hidden="true">
      {tiles.map((id, index) => <span key={index} style={{ background: tintFor(id) }} />)}
    </span>
  );
}

type LibraryProps = {
  catalog: Catalog;
  byId: Map<string, Track>;
  onOpen: (view: View) => void;
  installEvent: InstallEvent | null;
  onInstalled: () => void;
};

export function LibraryView({ catalog, byId, onOpen, installEvent, onInstalled }: LibraryProps) {
  const favs = useStore(library, (state) => state.favs);
  const downloads = useStore(library, (state) => state.downloads);
  const recent = useStore(library, (state) => state.recent);
  const playlists = useStore(library, (state) => state.playlists);
  const look = useStore(theme, (state) => state.choice);
  // Whole minutes, so the screen is redrawn once a minute and not on every tick of the player.
  const heardMinutes = useStore(listening, (state) => Math.floor(state.seconds / 60));
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const [iosHint, setIosHint] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIosHint(/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone);
  }, []);

  const favCount = favs.filter((id) => byId.has(id)).length;
  const savedIds = Object.keys(downloads).filter((id) => byId.has(id));
  const savedBytes = savedIds.reduce((sum, id) => sum + (downloads[id]?.size ?? 0), 0);
  const recentCount = recent.filter((id) => byId.has(id)).length;
  const pending = favs.filter((id) => byId.has(id) && !downloads[id]);

  const addPlaylist = (event: FormEvent) => {
    event.preventDefault();
    const id = createPlaylist(name);
    if (!id) return;
    setName('');
    setAdding(false);
    onOpen({ kind: 'playlist', id });
  };

  const saveFavs = async () => {
    if (!pending.length || bulk) return;
    if (!canSaveOffline()) { toast('الحفظ بدون إنترنت غير مدعوم في هذا المتصفح'); return; }
    const queue = pending.map((id) => byId.get(id)).filter((track): track is Track => Boolean(track));
    let saved = 0;
    setBulk({ done: 0, total: queue.length });
    for (let i = 0; i < queue.length; i++) {
      if (await downloadTrack(queue[i])) saved++;
      setBulk({ done: i + 1, total: queue.length });
    }
    setBulk(null);
    toast(saved === queue.length ? `تم حفظ ${countLabel(saved)}` : `حُفظ ${saved} من ${queue.length}، حاول مرة أخرى للباقي`);
  };

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt().catch(() => undefined);
    onInstalled();
  };

  const bulkLabel = bulk
    ? `جارٍ التحميل ${bulk.done} من ${bulk.total}`
    : pending.length ? 'حمّل كل المفضلة' : favCount ? 'كل المفضلة محفوظة' : 'أضف أناشيد إلى المفضلة أولًا';

  return (
    <div className="page">
      <header className="page-head">
        <h1>مكتبتي</h1>
        <p>محفوظة على هذا الجهاز، من غير حساب</p>
        {heardMinutes ? <p className="heard">مدة استماعك على هذا الجهاز: <strong>{formatListened(heardMinutes * 60)}</strong></p> : null}
      </header>

      <div className="tiles">
        <button type="button" className="tile" onClick={() => onOpen({ kind: 'favs' })}>
          <HeartIcon size={22} filled />
          <span><strong>المفضلة</strong><small>{favCount ? countLabel(favCount) : 'لا شيء بعد'}</small></span>
        </button>
        <button type="button" className="tile" onClick={() => onOpen({ kind: 'downloads' })}>
          <DownloadIcon size={22} />
          <span><strong>المحمّلة</strong><small>{savedIds.length ? `${savedIds.length} · بدون نت` : 'لا شيء بعد'}</small></span>
        </button>
        <button type="button" className="tile" onClick={() => onOpen({ kind: 'recent' })}>
          <ClockIcon size={22} />
          <span><strong>مؤخرًا</strong><small>{recentCount ? `آخر ${recentCount}` : 'لا شيء بعد'}</small></span>
        </button>
      </div>

      <section>
        <div className="section-head">
          <h2>قوائمي</h2>
          <button type="button" className="text-btn" onClick={() => setAdding(true)}><PlusIcon size={16} />قائمة جديدة</button>
        </div>
        {adding ? (
          <form className="sheet-new" onSubmit={addPlaylist}>
            <input
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="اسم القائمة"
              aria-label="اسم القائمة"
              maxLength={60}
              enterKeyHint="done"
            />
            <button type="submit" className="btn-accent" disabled={!name.trim()}>حفظ</button>
          </form>
        ) : null}
        {playlists.length ? (
          <ul className="plain">
            {playlists.map((playlist) => (
              <li key={playlist.id}>
                <button type="button" className="list-row" onClick={() => onOpen({ kind: 'playlist', id: playlist.id })}>
                  <Mosaic ids={playlist.ids} />
                  <span className="row-text">
                    <span className="row-title">{playlist.name}</span>
                    <span className="row-sub">{countLabel(playlist.ids.filter((id) => byId.has(id)).length)}</span>
                  </span>
                  <ChevronEndIcon size={18} />
                </button>
              </li>
            ))}
          </ul>
        ) : !adding ? <p className="hint">أنشئ قائمة، ثم أضف إليها الأناشيد من زر الخيارات بجانب كل نشيد.</p> : null}
      </section>

      {catalog.lists.length ? (
        <section>
          <div className="section-head"><h2>قوائم جاهزة</h2></div>
          <ul className="plain">
            {catalog.lists.map((list) => (
              <li key={list.id}>
                <button type="button" className="list-row" onClick={() => onOpen({ kind: 'ready', id: list.id })}>
                  <Mosaic ids={list.ids} />
                  <span className="row-text">
                    <span className="row-title">{list.title}</span>
                    <span className="row-sub">{countLabel(list.ids.length)}</span>
                  </span>
                  <ChevronEndIcon size={18} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="card">
        <div className="card-head">
          <strong>الاستماع بدون نت</strong>
          <small>{savedIds.length ? `${countLabel(savedIds.length)} · ${formatBytes(savedBytes)}` : 'لم تحفظ شيئًا بعد'}</small>
        </div>
        <button type="button" className="btn-accent wide" onClick={saveFavs} disabled={!pending.length || Boolean(bulk)}>
          <DownloadIcon size={18} />{bulkLabel}
        </button>
        {installEvent ? <button type="button" className="btn-ghost wide" onClick={install}>ثبّت التطبيق على الهاتف</button> : null}
        {iosHint ? <p className="hint">على الآيفون: اضغط زر المشاركة في المتصفح ثم «إضافة إلى الشاشة الرئيسية»، حتى تبقى الأناشيد المحفوظة على جهازك.</p> : null}
      </section>

      <section className="card">
        <div className="card-head">
          <strong>المظهر</strong>
          <small>{look === 'auto' ? 'يتبع إعداد الهاتف' : 'اختيارك محفوظ على هذا الجهاز'}</small>
        </div>
        <div className="segmented" role="group" aria-label="المظهر">
          {LOOKS.map(([value, label]) => (
            <button key={value} type="button" className={look === value ? 'is-active' : ''} aria-pressed={look === value} onClick={() => setTheme(value)}>
              {label}
            </button>
          ))}
        </div>
      </section>

      <a className="studio-link" href="/my-tracks">عندك نشيد تحب تنشره؟ <strong>ادخل الاستوديو</strong></a>
    </div>
  );
}

type ListProps = {
  view: View;
  catalog: Catalog;
  byId: Map<string, Track>;
  onMore: (track: Track, playlistId?: string) => void;
};

export function ListView({ view, catalog, byId, onMore }: ListProps) {
  const favs = useStore(library, (state) => state.favs);
  const downloads = useStore(library, (state) => state.downloads);
  const recent = useStore(library, (state) => state.recent);
  const playlists = useStore(library, (state) => state.playlists);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState<{ done: number; total: number } | null>(null);

  const playlistId = view.kind === 'playlist' ? view.id : undefined;
  const readyId = view.kind === 'ready' ? view.id : undefined;

  const { title, ids, empty } = useMemo(() => {
    if (view.kind === 'favs') return { title: 'المفضلة', ids: favs, empty: 'اضغط القلب بجانب أي نشيد ليظهر هنا.' };
    if (view.kind === 'downloads') {
      const sorted = Object.keys(downloads).sort((a, b) => downloads[b].savedAt - downloads[a].savedAt);
      return { title: 'المحمّلة', ids: sorted, empty: 'حمّل نشيدًا من زر الخيارات لتسمعه بدون إنترنت.' };
    }
    if (view.kind === 'recent') return { title: 'سمعتها مؤخرًا', ids: recent, empty: 'ما تسمعه يظهر هنا.' };
    if (playlistId) {
      const playlist = playlists.find((item) => item.id === playlistId);
      return { title: playlist?.name ?? 'قائمة', ids: playlist?.ids ?? [], empty: 'القائمة فارغة. أضف إليها من زر الخيارات بجانب كل نشيد.' };
    }
    const ready = catalog.lists.find((item) => item.id === readyId);
    return { title: ready?.title ?? 'قائمة', ids: ready?.ids ?? [], empty: 'القائمة فارغة.' };
  }, [view.kind, playlistId, readyId, favs, downloads, recent, playlists, catalog.lists]);

  const tracks = useMemo(
    () => ids.map((id) => byId.get(id)).filter((track): track is Track => Boolean(track)),
    [ids, byId],
  );

  const play = useCallback((track: Track) => playList(tracks, tracks.indexOf(track), title), [tracks, title]);
  const more = useCallback((track: Track) => onMore(track, playlistId), [onMore, playlistId]);

  const shuffleAll = () => {
    if (!player.get().shuffle) toggleShuffle();
    playList(tracks, Math.floor(Math.random() * tracks.length), title);
  };

  const unsaved = tracks.filter((track) => !downloads[track.id]);
  const saveAll = async () => {
    if (!unsaved.length || saving) return;
    if (!canSaveOffline()) { toast('الحفظ بدون إنترنت غير مدعوم في هذا المتصفح'); return; }
    let saved = 0;
    setSaving({ done: 0, total: unsaved.length });
    for (let i = 0; i < unsaved.length; i++) {
      if (await downloadTrack(unsaved[i])) saved++;
      setSaving({ done: i + 1, total: unsaved.length });
    }
    setSaving(null);
    toast(saved === unsaved.length ? `تم حفظ ${countLabel(saved)}` : `حُفظ ${saved} من ${unsaved.length}، حاول مرة أخرى للباقي`);
  };

  const removeList = () => {
    if (!playlistId) return;
    deletePlaylist(playlistId);
    window.history.back();
  };

  return (
    <div className="page">
      <header className="list-head">
        <button type="button" className="icon-btn" onClick={() => window.history.back()} aria-label="رجوع"><BackIcon size={24} /></button>
        <div className="row-text">
          <h1>{title}</h1>
          <p>{countLabel(tracks.length)}</p>
        </div>
        {playlistId ? (
          confirmDelete
            ? <button type="button" className="text-btn is-warn" onClick={removeList}>تأكيد الحذف</button>
            : <button type="button" className="icon-btn" onClick={() => setConfirmDelete(true)} aria-label="حذف القائمة"><TrashIcon size={20} /></button>
        ) : null}
      </header>

      {tracks.length ? (
        <>
          <div className={`list-actions${view.kind === 'downloads' ? '' : ' is-three'}`}>
            <button type="button" className="btn-accent" onClick={() => playList(tracks, 0, title)}><PlayIcon size={18} />تشغيل</button>
            <button type="button" className="btn-ghost" onClick={shuffleAll}><ShuffleIcon size={18} />عشوائي</button>
            {view.kind === 'downloads' ? null : (
              <button type="button" className="btn-ghost" onClick={saveAll} disabled={!unsaved.length || Boolean(saving)}>
                <DownloadIcon size={18} />{saving ? `${saving.done} من ${saving.total}` : unsaved.length ? 'تحميل' : 'محفوظة'}
              </button>
            )}
          </div>
          <ul className="rows">
            {tracks.map((track) => <TrackRow key={track.id} track={track} onPlay={play} onMore={more} />)}
          </ul>
        </>
      ) : <p className="empty">{empty}</p>}
    </div>
  );
}

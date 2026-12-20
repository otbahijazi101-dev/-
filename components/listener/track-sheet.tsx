'use client';

import { useState, type FormEvent } from 'react';
import { addToPlaylist, createPlaylist, library, removeFromPlaylist, toggleFav } from '@/lib/listener/library';
import { canSaveOffline, downloadTrack, removeDownload } from '@/lib/listener/offline';
import { useStore } from '@/lib/listener/store';
import type { Track } from '@/lib/listener/types';
import { Cover } from './cover';
import { CheckIcon, DownloadIcon, HeartIcon, ListAddIcon, PlusIcon, ShareIcon, TrashIcon } from './icons';
import { useBackLayer } from './layers';
import { toast } from './toast';

// `playlistId` is set when the sheet opens from inside one of the listener's own playlists.
export type SheetTarget = { track: Track; mode: 'actions' | 'picker'; playlistId?: string };

type Props = { target: SheetTarget | null; onClose: () => void; onShare: (track: Track) => void };

export function TrackSheet({ target, onClose, onShare }: Props) {
  useBackLayer(Boolean(target), onClose);
  if (!target) return null;
  return <SheetBody key={`${target.track.id}:${target.mode}`} target={target} onShare={onShare} />;
}

function SheetBody({ target, onShare }: { target: SheetTarget; onShare: (track: Track) => void }) {
  const { track, playlistId } = target;
  const [mode, setMode] = useState(target.mode);
  const [name, setName] = useState('');
  const liked = useStore(library, (state) => state.favs.includes(track.id));
  const saved = useStore(library, (state) => Boolean(state.downloads[track.id]));
  const playlists = useStore(library, (state) => state.playlists);
  const close = () => window.history.back();

  const save = () => {
    close();
    if (!canSaveOffline()) { toast('الحفظ بدون إنترنت غير مدعوم في هذا المتصفح'); return; }
    toast('جارٍ التحميل…');
    void downloadTrack(track).then((done) => toast(done ? 'تم الحفظ، يعمل الآن بدون إنترنت' : 'تعذّر الحفظ، حاول مع اتصال أفضل'));
  };

  const unsave = () => {
    close();
    void removeDownload(track.id).then(() => toast('حُذف من الجهاز'));
  };

  const addTo = (id: string, label: string) => {
    const added = addToPlaylist(id, track.id);
    toast(added ? `أضيف إلى «${label}»` : `موجود بالفعل في «${label}»`);
    close();
  };

  const createAndAdd = (event: FormEvent) => {
    event.preventDefault();
    const label = name.trim();
    const id = createPlaylist(label);
    if (id) addTo(id, label);
  };

  return (
    <div className="sheet-wrap">
      <button type="button" className="sheet-backdrop" onClick={close} aria-label="إغلاق" />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={mode === 'picker' ? 'إضافة إلى قائمة' : 'خيارات النشيد'}>
        <div className="sheet-head">
          <Cover track={track} />
          <span className="row-text">
            <span className="row-title">{track.title}</span>
            <span className="row-sub">{mode === 'picker' ? 'اختر قائمة أو أنشئ واحدة' : track.artist ?? 'خيارات النشيد'}</span>
          </span>
        </div>

        {mode === 'actions' ? (
          <ul className="sheet-list">
            <li><button type="button" onClick={() => { toggleFav(track.id); close(); }}><HeartIcon size={20} filled={liked} />{liked ? 'إزالة من المفضلة' : 'أضف إلى المفضلة'}</button></li>
            <li><button type="button" onClick={() => setMode('picker')}><ListAddIcon size={20} />إضافة إلى قائمة</button></li>
            {saved
              ? <li><button type="button" onClick={unsave}><TrashIcon size={20} />حذف من الجهاز</button></li>
              : <li><button type="button" onClick={save}><DownloadIcon size={20} />تحميل للاستماع بدون نت</button></li>}
            <li><button type="button" onClick={() => { close(); onShare(track); }}><ShareIcon size={20} />مشاركة</button></li>
            {playlistId ? (
              <li><button type="button" onClick={() => { removeFromPlaylist(playlistId, track.id); close(); }}><TrashIcon size={20} />إزالة من هذه القائمة</button></li>
            ) : null}
          </ul>
        ) : (
          <>
            <ul className="sheet-list">
              {playlists.map((playlist) => (
                <li key={playlist.id}>
                  <button type="button" onClick={() => addTo(playlist.id, playlist.name)}>
                    {playlist.ids.includes(track.id) ? <CheckIcon size={20} /> : <ListAddIcon size={20} />}
                    {playlist.name}
                  </button>
                </li>
              ))}
            </ul>
            <form className="sheet-new" onSubmit={createAndAdd}>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="اسم قائمة جديدة"
                aria-label="اسم قائمة جديدة"
                maxLength={60}
                enterKeyHint="done"
              />
              <button type="submit" className="btn-accent" disabled={!name.trim()}><PlusIcon size={18} />إنشاء</button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

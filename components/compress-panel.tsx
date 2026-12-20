'use client';

import { useMemo, useRef, useState } from 'react';
import { compressAudio } from '@/lib/audio-compress';
import { TARGET_KBPS, bitrateKbps, sizeAtTarget, worthCompressing } from '@/lib/audio-math';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

export type CompressTrack = { id: string; title: string; bytes: number; seconds: number };
type State = { status: 'working' | 'done' | 'skipped' | 'failed'; note: string };

function megabytes(bytes: number) {
  return `${(bytes / 1048576).toFixed(1)} ميجا`;
}

// Length of an audio file picked from this device, or 0 when the browser cannot read it.
function audioSeconds(file: Blob) {
  return new Promise<number>((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const done = (value: number) => { URL.revokeObjectURL(url); resolve(value); };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? audio.duration : 0);
    audio.onerror = () => done(0);
    audio.src = url;
  });
}

// Downloads each heavy track, re-encodes it in this browser, uploads the lighter copy and swaps it in.
// `compressed` are tracks already stored as a lighter copy; their audio can be put back from the original file.
export function CompressPanel({ tracks, compressed, userId }: { tracks: CompressTrack[]; compressed: CompressTrack[]; userId: string }) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [states, setStates] = useState<Record<string, State>>({});
  const [running, setRunning] = useState(false);
  const stop = useRef(false);

  const heavy = tracks.filter((track) => worthCompressing(track.bytes, track.seconds));
  const waiting = heavy.filter((track) => !states[track.id] || states[track.id].status === 'failed');
  const totalNow = tracks.reduce((sum, track) => sum + track.bytes, 0);
  const expected = tracks.reduce(
    (sum, track) => sum + (worthCompressing(track.bytes, track.seconds) ? sizeAtTarget(track.seconds) : track.bytes),
    0,
  );

  const mark = (id: string, state: State) => setStates((current) => ({ ...current, [id]: state }));

  // Uploads the new audio, then the server checks it, points the track at it and removes the old file.
  async function store(track: CompressTrack, audio: File, replace: boolean) {
    const path = `${userId}/${crypto.randomUUID()}.mp3`;
    const { error } = await supabase.storage.from('audio').upload(path, audio, {
      contentType: 'audio/mpeg', cacheControl: '3600', upsert: false,
    });
    if (error) throw new Error('upload');
    const saved = await fetch(`/api/admin/tracks/${encodeURIComponent(track.id)}/file`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, replace }),
    });
    if (!saved.ok) throw new Error('save');
  }

  function failure(error: unknown, fallback: string) {
    const reason = error instanceof Error ? error.message : '';
    if (reason === 'sound' || reason === 'rate' || reason === 'encoder') return 'النسخة المضغوطة لم تطابق صوت الأصل فلم تُحفظ، والملف لم يتغيّر';
    if (reason === 'other-track') return 'مدة هذا الملف تختلف عن مدة النشيد. اختر ملف النشيد نفسه';
    if (reason === 'unreadable') return 'تعذّرت قراءة هذا الملف';
    return fallback;
  }

  async function compressOne(track: CompressTrack) {
    mark(track.id, { status: 'working', note: 'جاري تنزيل الملف...' });
    try {
      const response = await fetch(`/api/tracks/${encodeURIComponent(track.id)}/stream?direct=1`, { cache: 'no-store' });
      if (!response.ok) throw new Error('download');
      const original = await response.blob();
      const smaller = await compressAudio(original, track.title, (percent) => {
        mark(track.id, { status: 'working', note: `جاري الضغط: ${percent}%` });
      });
      if (!smaller) {
        mark(track.id, { status: 'skipped', note: 'لا يحتاج ضغطًا' });
        return;
      }

      mark(track.id, { status: 'working', note: 'جاري رفع النسخة الأخف...' });
      await store(track, smaller, false);
      mark(track.id, { status: 'done', note: `${megabytes(track.bytes)} ← ${megabytes(smaller.size)} · الصوت مطابق للأصل` });
    } catch (error) {
      mark(track.id, { status: 'failed', note: failure(error, 'تعذّر الضغط، والملف الأصلي لم يتغيّر') });
    }
  }

  // Puts a track's audio back from its original file on this device, for a stored copy that came out wrong.
  async function replaceOne(track: CompressTrack, file: File) {
    setRunning(true);
    mark(track.id, { status: 'working', note: 'جاري قراءة الملف...' });
    try {
      const seconds = await audioSeconds(file);
      if (!seconds) throw new Error('unreadable');
      if (Math.abs(seconds - track.seconds) > 3) throw new Error('other-track');
      const smaller = await compressAudio(file, track.title, (percent) => {
        mark(track.id, { status: 'working', note: `جاري الضغط: ${percent}%` });
      });
      const audio = smaller ?? (file.type === 'audio/mpeg' ? file : null);
      if (!audio) throw new Error('unreadable');
      mark(track.id, { status: 'working', note: 'جاري الرفع...' });
      await store(track, audio, true);
      mark(track.id, { status: 'done', note: `تم وضع الملف مكان القديم (${megabytes(audio.size)})` });
    } catch (error) {
      mark(track.id, { status: 'failed', note: failure(error, 'تعذّر الاستبدال، والملف الحالي لم يتغيّر') });
    }
    setRunning(false);
  }

  async function runOne(track: CompressTrack) {
    setRunning(true);
    await compressOne(track);
    setRunning(false);
  }

  async function runAll() {
    stop.current = false;
    setRunning(true);
    for (const track of waiting) {
      if (stop.current) break;
      await compressOne(track);
    }
    setRunning(false);
  }

  return (
    <>
      <div className="panel">
        <p>
          حجم الأناشيد الآن {megabytes(totalNow)}، والمتوقع بعد الضغط حوالي {megabytes(expected)}.
          {' '}{heavy.length ? `${heavy.length} نشيدًا جودته أعلى من ${TARGET_KBPS} kbps.` : 'كل الأناشيد بالحجم المناسب.'}
        </p>
        <p>كل نسخة مضغوطة تُقارَن بصوت الأصل قبل حفظها، وما لا يطابقه لا يُحفظ. جرّب على نشيد واحد أولًا واسمعه في التطبيق، ثم اضغط الباقي. اترك هذه الصفحة مفتوحة حتى ينتهي العمل.</p>
        <div className="track-row-actions">
          <button className="button button-dark" type="button" disabled={running || !waiting.length} onClick={runAll}>
            اضغط الكل ({waiting.length})
          </button>
          {running ? (
            <button className="button button-ghost" type="button" onClick={() => { stop.current = true; }}>أوقف بعد النشيد الحالي</button>
          ) : null}
        </div>
      </div>

      {heavy.length ? (
        <div className="panel">
          <div className="track-list">
            {heavy.map((track) => {
              const state = states[track.id];
              const tone = state?.status === 'done' ? ' status-published' : state?.status === 'failed' ? ' status-rejected' : '';
              return (
                <div className="track-row" key={track.id}>
                  <div className="track-row-titleline">
                    <h3>{track.title}</h3>
                    <span className="tag">{megabytes(track.bytes)}</span>
                    <span className="tag">{Math.round(bitrateKbps(track.bytes, track.seconds))} kbps</span>
                  </div>
                  <div className="track-row-actions">
                    {state ? <span className={`tag${tone}`}>{state.note}</span> : null}
                    {!state || state.status === 'failed' ? (
                      <button className="button button-ghost button-small" type="button" disabled={running} onClick={() => runOne(track)}>اضغط هذا</button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {compressed.length ? (
        <div className="panel">
          <h2>أناشيد محفوظة بنسخة مضغوطة</h2>
          <p>لو صوت أحدها غير سليم، اختر ملفه الأصلي من جهازك وسيُضغط ويوضع مكان الحالي، ويبقى النشيد كما هو في القوائم والمفضلات.</p>
          <div className="track-list">
            {compressed.map((track) => {
              const state = states[track.id];
              const tone = state?.status === 'done' ? ' status-published' : state?.status === 'failed' ? ' status-rejected' : '';
              return (
                <div className="track-row" key={track.id}>
                  <div className="track-row-titleline">
                    <h3>{track.title}</h3>
                    <span className="tag">{megabytes(track.bytes)}</span>
                  </div>
                  <div className="track-row-actions">
                    {state ? <span className={`tag${tone}`}>{state.note}</span> : null}
                    {running ? null : (
                      <label className="button button-ghost button-small">
                        اختر الملف الأصلي
                        <input
                          type="file"
                          accept="audio/*"
                          hidden
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = '';
                            if (file) void replaceOne(track, file);
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </>
  );
}

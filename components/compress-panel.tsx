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

// Downloads each heavy track, re-encodes it in this browser, uploads the lighter copy and swaps it in.
export function CompressPanel({ tracks, userId }: { tracks: CompressTrack[]; userId: string }) {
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
      const path = `${userId}/${crypto.randomUUID()}.mp3`;
      const { error } = await supabase.storage.from('audio').upload(path, smaller, {
        contentType: 'audio/mpeg', cacheControl: '3600', upsert: false,
      });
      if (error) throw new Error('upload');

      // The server checks the new file, points the track at it and removes the old one.
      const saved = await fetch(`/api/admin/tracks/${encodeURIComponent(track.id)}/file`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path }),
      });
      if (!saved.ok) throw new Error('save');
      mark(track.id, { status: 'done', note: `${megabytes(track.bytes)} ← ${megabytes(smaller.size)}` });
    } catch {
      mark(track.id, { status: 'failed', note: 'تعذّر الضغط، والملف الأصلي لم يتغيّر' });
    }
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
        <p>جرّب على نشيد واحد أولًا واسمعه في التطبيق، ثم اضغط الباقي. اترك هذه الصفحة مفتوحة حتى ينتهي العمل.</p>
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
    </>
  );
}

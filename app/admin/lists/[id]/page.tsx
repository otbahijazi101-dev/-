import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin-guard';

export const metadata: Metadata = { title: 'تعديل قائمة' };

type TrackRow = { id: string; title: string; artist: string | null; mime_type: string | null };
type Item = { track_id: string; sort_order: number | null; created_at: string };

const NOTES: Record<string, string> = {
  renamed: 'تم تغيير اسم القائمة.',
  added: 'أضيفت الأناشيد إلى القائمة.',
  removed: 'أزيل النشيد من القائمة.',
  none: 'اختر نشيدًا واحدًا على الأقل.',
  invalid: 'اكتب اسمًا للقائمة.',
  confirm: 'علّم على مربع التأكيد قبل الحذف.',
  error: 'تعذر تنفيذ العملية. حاول مرة أخرى.',
};
const GOOD = new Set(['renamed', 'added', 'removed']);

export default async function AdminListPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ state?: string }>;
}) {
  const session = await requireAdmin();
  if (!session) redirect('/login');
  const { id } = await params;
  const { state } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect('/admin/lists?state=missing');

  const [{ data: list }, { data: itemRows }, { data: trackRows }] = await Promise.all([
    session.admin.from('playlists').select('id, title').eq('id', id).maybeSingle(),
    session.admin.from('playlist_items').select('track_id, sort_order, created_at').eq('playlist_id', id),
    session.admin.from('tracks').select('id, title, artist, mime_type')
      .eq('status', 'published').order('title', { ascending: true }).limit(2000),
  ]);
  if (!list) redirect('/admin/lists?state=missing');

  const tracks = ((trackRows ?? []) as TrackRow[]).filter((row) => !row.mime_type || row.mime_type.startsWith('audio/'));
  const byId = new Map(tracks.map((track) => [track.id, track]));
  const inList = ((itemRows ?? []) as Item[])
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.created_at.localeCompare(b.created_at))
    .map((item) => byId.get(item.track_id))
    .filter((track): track is TrackRow => Boolean(track));
  const chosen = new Set(inList.map((track) => track.id));
  const others = tracks.filter((track) => !chosen.has(track.id));
  const note = state ? NOTES[state] ?? null : null;

  return (
    <section className="dashboard">
      <div className="container">
        <div className="dashboard-heading">
          <div>
            <h1>{list.title}</h1>
            <p>{inList.length} نشيد في القائمة. التغييرات تظهر في التطبيق خلال دقيقة.</p>
          </div>
          <Link className="button button-ghost" href="/admin/lists">كل القوائم</Link>
        </div>

        {note ? <div className={`form-alert${state && GOOD.has(state) ? ' form-success' : ''}`}>{note}</div> : null}

        <div className="panel">
          <h2>أناشيد القائمة بالترتيب</h2>
          <div className="track-list">
            {inList.length === 0 ? <p>القائمة فارغة. أضف إليها من الأسفل.</p> : inList.map((track, index) => (
              <div className="track-row" key={track.id} id={`t-${track.id}`}>
                <div className="track-row-main">
                  <h3>{index + 1}. {track.title}</h3>
                  {track.artist ? <p>{track.artist}</p> : null}
                </div>
                <form className="track-row-actions" action="/api/admin/lists" method="post">
                  <input type="hidden" name="id" value={list.id} />
                  <input type="hidden" name="track" value={track.id} />
                  <button className="button button-ghost button-small" name="action" value="up" type="submit" disabled={index === 0}>أعلى</button>
                  <button className="button button-ghost button-small" name="action" value="down" type="submit" disabled={index === inList.length - 1}>أسفل</button>
                  <button className="button button-danger button-small" name="action" value="remove" type="submit">إزالة</button>
                </form>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <h2>إضافة أناشيد</h2>
          {others.length === 0 ? <p>كل الأناشيد موجودة في القائمة.</p> : (
            <form className="stack-form" action="/api/admin/lists" method="post">
              <input type="hidden" name="action" value="add" />
              <input type="hidden" name="id" value={list.id} />
              <div className="check-list">
                {others.map((track) => (
                  <label className="check-row" key={track.id}>
                    <input type="checkbox" name="track" value={track.id} />
                    <span>{track.title}{track.artist ? <small> — {track.artist}</small> : null}</span>
                  </label>
                ))}
              </div>
              <div className="studio-sticky">
                <button className="button button-dark button-wide" type="submit">أضف المحدد إلى القائمة</button>
              </div>
            </form>
          )}
        </div>

        <div className="panel">
          <h2>اسم القائمة</h2>
          <form className="admin-temp-password-form" action="/api/admin/lists" method="post">
            <input type="hidden" name="action" value="rename" />
            <input type="hidden" name="id" value={list.id} />
            <input name="title" defaultValue={list.title} maxLength={120} required aria-label="اسم القائمة" />
            <button className="button button-dark button-small" type="submit">حفظ الاسم</button>
          </form>
        </div>

        <div className="account-danger-card">
          <h2>حذف القائمة</h2>
          <form className="stack-form" action="/api/admin/lists" method="post">
            <input type="hidden" name="action" value="delete" />
            <input type="hidden" name="id" value={list.id} />
            <label className="check-row">
              <input type="checkbox" name="confirm" value="yes" />
              <span>أؤكد حذف هذه القائمة نهائيًا</span>
            </label>
            <div><button className="button button-danger" type="submit">حذف القائمة</button></div>
          </form>
        </div>
      </div>
    </section>
  );
}

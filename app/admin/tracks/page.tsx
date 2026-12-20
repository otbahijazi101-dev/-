import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin-guard';
import { formatListened } from '@/lib/listener/text';

export const metadata: Metadata = { title: 'إدارة الأناشيد' };

type Row = {
  id: string;
  title: string;
  artist: string | null;
  play_count: number | null;
  listened_seconds: number | null;
  pinned_at: string | null;
  mime_type: string | null;
};

const NOTES: Record<string, string> = {
  pinned: 'تم تثبيت النشيد في أول القائمة.',
  unpinned: 'أُلغي تثبيت النشيد.',
  error: 'تعذر الحفظ. حاول مرة أخرى.',
};

export default async function AdminTracksPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; n?: string; sort?: string }>;
}) {
  const session = await requireAdmin();
  if (!session) redirect('/login');
  const { state, n, sort } = await searchParams;

  const { data } = await session.admin.from('tracks')
    .select('id, title, artist, play_count, listened_seconds, pinned_at, mime_type')
    .eq('status', 'published')
    .order('title', { ascending: true })
    .limit(2000);
  const rows = ((data ?? []) as Row[]).filter((row) => !row.mime_type || row.mime_type.startsWith('audio/'));
  const byPlays = sort === 'plays';
  const byTime = sort === 'time';
  const sorted = [...rows].sort((a, b) => (byPlays
    ? (b.play_count ?? 0) - (a.play_count ?? 0)
    : byTime
      ? Number(b.listened_seconds ?? 0) - Number(a.listened_seconds ?? 0)
      : Number(Boolean(a.artist?.trim())) - Number(Boolean(b.artist?.trim()))));
  const totalPlays = rows.reduce((sum, row) => sum + (row.play_count ?? 0), 0);
  const totalHeard = rows.reduce((sum, row) => sum + Number(row.listened_seconds ?? 0), 0);
  const missing = rows.filter((row) => !row.artist?.trim()).length;
  const saved = Number(n) || 0;
  const note = state === 'saved'
    ? (saved > 0 ? `تم حفظ ${saved} تعديل على أسماء المنشدين.` : 'لا توجد تغييرات للحفظ.')
    : state ? NOTES[state] ?? null : null;

  return (
    <section className="dashboard">
      <div className="container">
        <div className="dashboard-heading">
          <div>
            <h1>إدارة الأناشيد</h1>
            <p>{rows.length} نشيدًا منشورًا{missing ? `، منها ${missing} بدون اسم منشد` : ''}. التغييرات تظهر في التطبيق خلال دقيقة.</p>
            <p>إجمالي الاستماع على الموقع: {formatListened(totalHeard) || 'لا شيء بعد'} · {totalPlays} تشغيل.</p>
          </div>
          <Link className="button button-ghost" href="/admin">رجوع للإدارة</Link>
        </div>

        {note ? <div className={`form-alert${state === 'error' ? '' : ' form-success'}`}>{note}</div> : null}

        <div className="track-row-actions">
          <Link className={`button button-small ${byPlays || byTime ? 'button-ghost' : 'button-dark'}`} href="/admin/tracks">بدون منشد أولًا</Link>
          <Link className={`button button-small ${byPlays ? 'button-dark' : 'button-ghost'}`} href="/admin/tracks?sort=plays">الأكثر تشغيلًا</Link>
          <Link className={`button button-small ${byTime ? 'button-dark' : 'button-ghost'}`} href="/admin/tracks?sort=time">الأطول استماعًا</Link>
        </div>

        <div className="panel">
          <form id="artists" action="/api/admin/catalog" method="post">
            <input type="hidden" name="action" value="artists" />
          </form>
          <div className="track-list">
            {sorted.map((row) => (
              <div className="track-row" key={row.id}>
                <div className="track-row-titleline">
                  <h3>{row.title}</h3>
                  {row.pinned_at ? <span className="tag status-published">مثبّت</span> : null}
                  <span className="tag">{row.play_count ?? 0} تشغيل</span>
                  {Number(row.listened_seconds ?? 0) > 0 ? <span className="tag">استماع: {formatListened(Number(row.listened_seconds))}</span> : null}
                </div>
                <div className="admin-actions">
                  <input
                    form="artists"
                    name={`artist:${row.id}`}
                    defaultValue={row.artist ?? ''}
                    maxLength={120}
                    placeholder="اسم المنشد أو الفرقة"
                    aria-label={`منشد ${row.title}`}
                  />
                  <form action="/api/admin/catalog" method="post">
                    <input type="hidden" name="id" value={row.id} />
                    <button className="button button-ghost button-small" name="action" value={row.pinned_at ? 'unpin' : 'pin'} type="submit">
                      {row.pinned_at ? 'إلغاء التثبيت' : 'ثبّت في الأول'}
                    </button>
                  </form>
                </div>
              </div>
            ))}
          </div>
          <div className="studio-sticky">
            <button className="button button-dark button-wide" type="submit" form="artists">حفظ أسماء المنشدين</button>
          </div>
        </div>
      </div>
    </section>
  );
}

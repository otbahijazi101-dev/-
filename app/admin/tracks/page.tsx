import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin-guard';

export const metadata: Metadata = { title: 'إدارة الأناشيد' };

type Row = {
  id: string;
  title: string;
  artist: string | null;
  play_count: number | null;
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
    .select('id, title, artist, play_count, pinned_at, mime_type')
    .eq('status', 'published')
    .order('title', { ascending: true })
    .limit(2000);
  const rows = ((data ?? []) as Row[]).filter((row) => !row.mime_type || row.mime_type.startsWith('audio/'));
  const byPlays = sort === 'plays';
  const sorted = [...rows].sort((a, b) => (byPlays
    ? (b.play_count ?? 0) - (a.play_count ?? 0)
    : Number(Boolean(a.artist?.trim())) - Number(Boolean(b.artist?.trim()))));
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
          </div>
          <Link className="button button-ghost" href="/admin">رجوع للإدارة</Link>
        </div>

        {note ? <div className={`form-alert${state === 'error' ? '' : ' form-success'}`}>{note}</div> : null}

        <div className="track-row-actions">
          <Link className={`button button-small ${byPlays ? 'button-ghost' : 'button-dark'}`} href="/admin/tracks">بدون منشد أولًا</Link>
          <Link className={`button button-small ${byPlays ? 'button-dark' : 'button-ghost'}`} href="/admin/tracks?sort=plays">الأكثر استماعًا</Link>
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

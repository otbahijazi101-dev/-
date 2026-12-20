import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin-guard';

export const metadata: Metadata = { title: 'القوائم الرسمية' };

type ListRow = { id: string; title: string; owner: unknown; playlist_items: { track_id: string }[] | null };

const NOTES: Record<string, string> = {
  deleted: 'تم حذف القائمة.',
  invalid: 'اكتب اسمًا للقائمة.',
  missing: 'القائمة المطلوبة غير موجودة.',
  error: 'تعذر تنفيذ العملية. حاول مرة أخرى.',
};

export default async function AdminListsPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const session = await requireAdmin();
  if (!session) redirect('/login');
  const { state } = await searchParams;

  const { data } = await session.admin.from('playlists')
    .select('id, title, owner:profiles!playlists_owner_id_fkey(role), playlist_items(track_id)')
    .order('created_at', { ascending: false })
    .limit(200);
  const lists = ((data ?? []) as unknown as ListRow[]).filter((row) => {
    const owner = (Array.isArray(row.owner) ? row.owner[0] : row.owner) as { role?: string } | null | undefined;
    return owner?.role === 'admin';
  });
  const note = state ? NOTES[state] ?? null : null;

  return (
    <section className="dashboard">
      <div className="container">
        <div className="dashboard-heading">
          <div>
            <h1>القوائم الرسمية</h1>
            <p>قوائم تظهر لكل المستمعين في التطبيق. القائمة الفارغة لا تظهر لهم.</p>
          </div>
          <Link className="button button-ghost" href="/admin">رجوع للإدارة</Link>
        </div>

        {note ? <div className={`form-alert${state === 'deleted' ? ' form-success' : ''}`}>{note}</div> : null}

        <div className="panel">
          <form className="admin-temp-password-form" action="/api/admin/lists" method="post">
            <input type="hidden" name="action" value="create" />
            <input name="title" maxLength={120} required placeholder="اسم القائمة الجديدة" aria-label="اسم القائمة الجديدة" />
            <button className="button button-dark button-small" type="submit">قائمة جديدة</button>
          </form>
          <div className="admin-users-list">
            {lists.length === 0 ? <p>لا توجد قوائم بعد.</p> : lists.map((list) => (
              <article className="admin-user-row" key={list.id}>
                <div className="admin-user-identity">
                  <strong>{list.title}</strong>
                  <span>{list.playlist_items?.length ?? 0} نشيد</span>
                </div>
                <div className="admin-user-actions">
                  <Link className="button button-ghost button-small" href={`/admin/lists/${list.id}`}>فتح وتعديل</Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

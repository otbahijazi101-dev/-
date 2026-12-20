import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CompressPanel } from '@/components/compress-panel';
import { requireAdmin } from '@/lib/admin-guard';

export const metadata: Metadata = { title: 'ضغط الملفات' };

type Row = { id: string; title: string; file_size: number | null; duration_seconds: number | null; mime_type: string | null };

export default async function AdminCompressPage() {
  const session = await requireAdmin();
  if (!session) redirect('/login');

  const { data } = await session.admin.from('tracks')
    .select('id, title, file_size, duration_seconds, mime_type')
    .order('file_size', { ascending: false })
    .limit(2000);
  const tracks = ((data ?? []) as Row[])
    .filter((row) => row.mime_type?.startsWith('audio/') && row.file_size && row.duration_seconds)
    .map((row) => ({ id: row.id, title: row.title, bytes: Number(row.file_size), seconds: Number(row.duration_seconds) }));

  return (
    <section className="dashboard">
      <div className="container">
        <div className="dashboard-heading">
          <div>
            <h1>ضغط الملفات</h1>
            <p>يحوّل الأناشيد ذات الجودة الأعلى من اللازم إلى نسخة أخف، ليقل استهلاك الاستماع والتخزين. الملف القديم يُستبدل ولا يمكن استرجاعه من هنا.</p>
          </div>
          <Link className="button button-ghost" href="/admin">رجوع للإدارة</Link>
        </div>
        <CompressPanel tracks={tracks} userId={session.userId} />
      </div>
    </section>
  );
}

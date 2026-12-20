import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { VideoPreview } from '@/components/video-preview';
import { getSiteLogoUrl, getSiteName } from '@/lib/site-settings';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient, isSupabaseAdminConfigured } from '@/lib/supabase/admin';

export const metadata: Metadata = { title: 'لوحة الإدارة' };

type AdminTrack = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  storage_path: string;
  mime_type: string | null;
  status: string;
  created_at: string;
  owner: { username: string; display_name: string | null } | null;
};

type AdminUser = {
  id: string;
  username: string;
  display_name: string | null;
  role: 'user' | 'admin';
  status: 'active' | 'suspended';
  created_at: string;
  must_change_password?: boolean;
};

type Invite = {
  code: string;
  note: string | null;
  created_at: string;
  used_at: string | null;
  member: { username: string } | null;
};

function creatorLabel(owner: AdminTrack['owner']) {
  if (!owner) return 'ناشر غير معروف';
  const display = owner.display_name?.trim();
  const username = owner.username.trim();
  if (!display || display.toLocaleLowerCase('en-US') === username.toLocaleLowerCase('en-US')) return `@${username}`;
  return `${display} — @${username}`;
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ settings?: string; logo?: string; action?: string; userAction?: string }>;
}) {
  if (!isSupabaseConfigured) redirect('/login');

  const { settings, logo, action, userAction } = await searchParams;
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, status')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'admin' || profile?.status !== 'active') redirect('/');

  const [siteName, logoUrl] = await Promise.all([getSiteName(), getSiteLogoUrl()]);

  const [{ data: pendingData }, { data: usersData }, { data: ownerRows }] = await Promise.all([
    supabase
      .from('tracks')
      .select('id, title, description, category, storage_path, mime_type, status, created_at, owner:profiles!tracks_owner_id_fkey(username, display_name)')
      .eq('status', 'pending')
      .order('created_at', { ascending: true }),
    supabase
      .from('profiles')
      .select('id, username, display_name, role, status, created_at, must_change_password')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase.from('tracks').select('owner_id'),
  ]);

  const rows = (pendingData ?? []) as unknown as AdminTrack[];
  const tracks = await Promise.all(rows.map(async (track) => {
    const { data: signed } = await supabase.storage.from('audio').createSignedUrl(track.storage_path, 3600);
    return { ...track, mediaUrl: signed?.signedUrl ?? null };
  }));

  const users = (usersData ?? []) as AdminUser[];
  // Invite codes are readable by the server only, so they are loaded with the service key.
  const { data: inviteData } = isSupabaseAdminConfigured
    ? await createAdminSupabaseClient()
      .from('invite_codes')
      .select('code, note, created_at, used_at, member:profiles!invite_codes_used_by_fkey(username)')
      .order('created_at', { ascending: false })
      .limit(100)
    : { data: null };
  const invites = (inviteData ?? []) as unknown as Invite[];
  const trackCounts = new Map<string, number>();
  for (const row of ownerRows ?? []) {
    const ownerId = row.owner_id as string;
    trackCounts.set(ownerId, (trackCounts.get(ownerId) ?? 0) + 1);
  }

  return (
    <section className="dashboard">
      <div className="container">
        <div className="dashboard-heading">
          <div><h1>لوحة الإدارة</h1><p>إدارة المنصة والمستخدمين ومراجعة الملفات الصوتية والفيديو.</p></div>
          <div className="track-row-actions">
            <Link className="button button-ghost" href="/admin/tracks">إدارة الأناشيد</Link>
            <Link className="button button-ghost" href="/admin/lists">القوائم الرسمية</Link>
            <Link className="button button-ghost" href="/admin/compress">ضغط الملفات</Link>
            <Link className="button button-dark" href="/upload">رفع كأدمن</Link>
          </div>
        </div>

        {action === 'published' ? <div className="form-alert form-success">تم اعتماد الملف ونشره.</div> : null}
        {action === 'rejected' ? <div className="form-alert form-success">تم رفض الملف وحفظ القرار.</div> : null}
        {action === 'deleted' ? <div className="form-alert form-success">تم حذف الملف.</div> : null}
        {action === 'error' ? <div className="form-alert">تعذر تنفيذ العملية. لم يتم تأكيد أي تغيير.</div> : null}
        {userAction === 'suspended' ? <div className="form-alert form-success">تم إيقاف الحساب ومنع تسجيل الدخول إليه.</div> : null}
        {userAction === 'activated' ? <div className="form-alert form-success">تمت إعادة تفعيل الحساب.</div> : null}
        {userAction === 'self' ? <div className="form-alert">لا يمكنك إيقاف حسابك الإداري من هنا.</div> : null}
        {userAction === 'last_admin' ? <div className="form-alert">لا يمكن إيقاف آخر أدمن فعّال.</div> : null}
        {userAction === 'missing' ? <div className="form-alert">الحساب المطلوب غير موجود.</div> : null}
        {userAction === 'error' ? <div className="form-alert">تعذر تنفيذ العملية. لم يتم اعتماد تغيير جزئي.</div> : null}
        {userAction === 'password_reset' ? <div className="form-alert form-success">تم تعيين كلمة المرور المؤقتة. سيُطلب من المستخدم تغييرها عند الدخول التالي.</div> : null}
        {userAction === 'password_invalid' ? <div className="form-alert">يجب أن تتكون كلمة المرور المؤقتة من 12 إلى 128 حرفًا.</div> : null}
        {userAction === 'password_rate_limited' ? <div className="form-alert">يمكن تعيين كلمة مرور مؤقتة لهذا الحساب مرة واحدة كل دقيقة. حاول لاحقًا.</div> : null}

        <div className="panel settings-panel">
          <div className="admin-card">
            <div className="admin-card-top">
              <div>
                <h3>اسم المنصة</h3>
                <p className="creator-name">الاسم والشعار يظهران للزوار في واجهة الموقع.</p>
              </div>
            </div>

            {settings === 'saved' ? <div className="form-alert form-success">تم حفظ اسم المنصة.</div> : null}
            {settings === 'invalid' ? <div className="form-alert">اكتب اسمًا صالحًا للمنصة.</div> : null}
            {settings === 'error' ? <div className="form-alert">تعذر حفظ الاسم. حاول مرة أخرى.</div> : null}

            <form className="stack-form settings-form" action="/api/admin/settings" method="post">
              <label>
                اسم الموقع
                <input name="site_name" defaultValue={siteName} maxLength={80} required />
                <small>الاسم الحالي: {siteName}</small>
              </label>
              <div><button className="button button-dark button-small" type="submit">حفظ الاسم</button></div>
            </form>

            <div className="admin-branding-divider" />
            <div className="admin-card-top">
              <div><h3>شعار الموقع</h3><p className="creator-name">ارفع صورة PNG أو JPG أو WebP بحجم لا يتجاوز 2 ميجابايت. الصورة المربعة أو الشفافة تبدو أفضل.</p></div>
            </div>
            {logo === 'saved' ? <div className="form-alert form-success">تم تغيير الشعار.</div> : null}
            {logo === 'removed' ? <div className="form-alert form-success">تمت إزالة الشعار.</div> : null}
            {logo === 'invalid' ? <div className="form-alert">اختر صورة PNG أو JPG أو WebP بحجم لا يتجاوز 2 ميجابايت.</div> : null}
            {logo === 'error' ? <div className="form-alert">تعذر حفظ الشعار. تأكد من تطبيق تحديث قاعدة البيانات ثم حاول مرة أخرى.</div> : null}
            <div className="admin-logo-preview">
              {logoUrl ? <Image src={logoUrl} alt="شعار الموقع الحالي" width={80} height={80} unoptimized /> : <span aria-hidden="true">{siteName.trim().slice(0, 2)}</span>}
              <small>{logoUrl ? 'الشعار الحالي' : 'يظهر اسم الموقع حتى ترفع شعارًا'}</small>
            </div>
            <form className="stack-form settings-form" action="/api/admin/logo" method="post" encType="multipart/form-data">
              <label>صورة الشعار<input name="logo" type="file" accept="image/png,image/jpeg,image/webp" required /></label>
              <div><button className="button button-dark button-small" type="submit">حفظ الشعار</button></div>
            </form>
            {logoUrl ? (
              <form action="/api/admin/logo" method="post" className="admin-remove-logo">
                <input type="hidden" name="action" value="remove" />
                <button className="button button-ghost button-small" type="submit">إزالة الشعار</button>
              </form>
            ) : null}
          </div>
        </div>

        <div className="dashboard-heading dashboard-heading-compact" id="invites">
          <div><h2>أكواد الدعوة</h2><p>إنشاء حساب جديد يحتاج كودًا، وكل كود يُستخدم مرة واحدة.</p></div>
        </div>

        <div className="panel admin-users-panel">
          <form action="/api/admin/invites" method="post" className="admin-temp-password-form">
            <input name="note" maxLength={120} placeholder="لمن هذا الكود؟ (اختياري)" aria-label="ملاحظة عن صاحب الكود" />
            <button className="button button-dark button-small" type="submit">كود جديد</button>
          </form>
          <div className="admin-users-list">
            {invites.length === 0 ? <p>لا توجد أكواد بعد.</p> : invites.map((invite) => (
              <article className="admin-user-row" key={invite.code}>
                <div className="admin-user-identity">
                  <strong dir="ltr">{invite.code}</strong>
                  <span>{invite.note || 'بدون ملاحظة'}</span>
                </div>
                <div className="admin-user-actions">
                  {invite.used_at ? (
                    <span className="admin-self-label">استُخدم{invite.member?.username ? ` — @${invite.member.username}` : ''}</span>
                  ) : (
                    <form action="/api/admin/invites" method="post">
                      <input type="hidden" name="revoke" value={invite.code} />
                      <button className="button button-ghost button-small" type="submit">إلغاء الكود</button>
                    </form>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="dashboard-heading dashboard-heading-compact">
          <div><h2>إدارة المستخدمين</h2><p>{users.length} حسابًا ظاهرًا في لوحة الإدارة.</p></div>
        </div>

        <div className="panel admin-users-panel">
          <div className="admin-users-list">
            {users.map((account) => {
              const ownAccount = account.id === user.id;
              const displayName = account.display_name?.trim();
              return (
                <article className="admin-user-row" key={account.id}>
                  <div className="admin-user-identity">
                    <strong>{displayName || `@${account.username}`}</strong>
                    {displayName ? <span>@{account.username}</span> : null}
                    <small>{account.role === 'admin' ? 'أدمن' : 'مستخدم'} · {trackCounts.get(account.id) ?? 0} ملف</small>
                  </div>
                  <div className="admin-user-actions">
                    <span className={`status ${account.status === 'active' ? 'status-published' : 'status-rejected'}`}>
                      {account.status === 'active' ? 'فعّال' : 'موقوف'}
                    </span>
                    {ownAccount ? <span className="admin-self-label">حسابك</span> : (
                      <div className="admin-user-actions-stack">
                        <form action={`/api/admin/users/${account.id}`} method="post">
                          {account.status === 'active' ? (
                            <button className="button button-danger button-small" name="action" value="suspend" type="submit">إيقاف الحساب</button>
                          ) : (
                            <button className="button button-dark button-small" name="action" value="activate" type="submit">إعادة التفعيل</button>
                          )}
                        </form>
                        <form action={`/api/admin/users/${account.id}`} method="post" className="admin-temp-password-form">
                          <input name="temporaryPassword" type="password" minLength={12} maxLength={128} autoComplete="new-password" placeholder="كلمة مرور مؤقتة (12+)" required />
                          <button className="button button-ghost button-small" name="action" value="temporary_password" type="submit">تعيين مؤقتة</button>
                        </form>
                        {account.must_change_password ? <small>بانتظار تغيير كلمة المرور</small> : null}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        <div className="dashboard-heading dashboard-heading-compact">
          <div><h2>مراجعة الملفات</h2><p>{tracks.length} ملفًا بانتظار قرار الإدارة.</p></div>
        </div>

        <div className="panel">
          {tracks.length === 0 ? (
            <div className="empty-state"><strong>لا توجد ملفات تنتظر المراجعة.</strong><p>كل شيء محدث حاليًا.</p></div>
          ) : tracks.map((track) => {
            const isVideo = Boolean(track.mime_type?.startsWith('video/'));
            return (
              <article className="admin-card" key={track.id}>
                <div className="admin-card-top">
                  <div>
                    <h3>{track.title}</h3>
                    <p className="creator-name">{creatorLabel(track.owner)}</p>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span className="tag">{isVideo ? 'فيديو' : 'صوت'}</span>
                    {track.category ? <span className="tag">{track.category}</span> : null}
                  </div>
                </div>
                {track.description ? <p className="audio-description">{track.description}</p> : null}
                {track.mediaUrl ? (
                  isVideo ? (
                    <div style={{ margin: '16px 0', maxWidth: 820 }}><VideoPreview src={track.mediaUrl} title={track.title} /></div>
                  ) : (
                    <audio controls preload="none" src={track.mediaUrl} />
                  )
                ) : <div className="form-alert">تعذر إنشاء رابط معاينة مؤقت.</div>}
                <form className="admin-actions" action={`/api/admin/tracks/${track.id}`} method="post">
                  <input name="reason" placeholder="سبب الرفض عند الحاجة" maxLength={300} />
                  <button className="button button-dark button-small" name="action" value="publish" type="submit">اعتماد ونشر</button>
                  <button className="button button-ghost button-small" name="action" value="reject" type="submit">رفض</button>
                  <button className="button button-danger button-small" name="action" value="delete" type="submit">حذف</button>
                </form>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

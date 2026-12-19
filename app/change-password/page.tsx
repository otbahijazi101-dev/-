import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'تغيير كلمة المرور' };

export default async function ChangePasswordPage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: profile } = await supabase.from('profiles').select('must_change_password, status').eq('id', user.id).maybeSingle();
  if (profile?.status !== 'active') redirect('/login');
  return (
    <section className="auth-section" dir="rtl">
      <div className="auth-card">
        <span className="eyebrow eyebrow-dark">حماية الحساب</span>
        <h1>غيّر كلمة المرور</h1>
        <p className="form-intro">{profile.must_change_password ? 'عيّن كلمة مرور جديدة لمتابعة استخدام حسابك.' : 'يمكنك تحديث كلمة مرور حسابك من هنا.'}</p>
        <form className="stack-form" action="/api/auth/change-password" method="post">
          <label><span>كلمة المرور الجديدة</span><input name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /></label>
          <label><span>تأكيد كلمة المرور</span><input name="confirmPassword" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /></label>
          <button className="button button-dark button-wide" type="submit">حفظ كلمة المرور</button>
        </form>
      </div>
    </section>
  );
}

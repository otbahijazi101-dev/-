import type { Metadata } from 'next';
import Link from 'next/link';
import { getSiteName } from '@/lib/site-settings';

export const metadata: Metadata = { title: 'تسجيل الدخول' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; reset?: string }>;
}) {
  const { error, reset } = await searchParams;
  const siteName = await getSiteName();

  return (
    <section className="auth-section">
      <div className="auth-card">
        <span className="eyebrow eyebrow-dark">{siteName}</span>
        <h1>أهلًا بعودتك</h1>
        <p className="form-intro">ادخل باسم المستخدم وكلمة المرور. ويمكن لحساب الأدمن الحالي الدخول بالبريد الإلكتروني أيضًا.</p>
        {reset === '1' ? <div className="form-alert">تم تغيير كلمة المرور بنجاح. يمكنك الدخول الآن.</div> : null}
        {error ? <div className="form-alert">{error === 'reset_link_invalid' ? 'رابط الاستعادة غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.' : error}</div> : null}
        <form className="stack-form" action="/api/auth/login" method="post">
          <label>
            <span>اسم المستخدم أو البريد الإلكتروني</span>
            <input name="username" autoComplete="username" required maxLength={120} />
          </label>
          <label>
            <span>كلمة المرور</span>
            <input name="password" type="password" autoComplete="current-password" required minLength={8} />
          </label>
          <button className="button button-dark button-wide" type="submit">دخول</button>
        </form>
        <p className="auth-switch">ليس لديك حساب؟ <Link href="/register">أنشئ حسابًا</Link></p>
        <p className="auth-switch"><Link href="/forgot-password">نسيت كلمة المرور؟ استعدها بالبريد الإلكتروني</Link></p><p className="auth-switch">إذا كان حسابك باسم مستخدم فقط، تواصل مع مدير المنصة للحصول على كلمة مرور مؤقتة.</p>
      </div>
    </section>
  );
}

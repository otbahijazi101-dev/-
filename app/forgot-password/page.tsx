import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'استعادة كلمة المرور' };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const { sent, error } = await searchParams;
  return (
    <section className="auth-section" dir="rtl">
      <div className="auth-card">
        <span className="eyebrow eyebrow-dark">استعادة الحساب</span>
        <h1>نسيت كلمة المرور؟</h1>
        <p className="form-intro">أدخل البريد الإلكتروني المرتبط بحسابك. إذا كان الحساب يستخدم اسم مستخدم فقط، تواصل مع مدير المنصة للحصول على كلمة مرور مؤقتة.</p>
        {sent === '1' ? <div className="form-alert form-success">إذا كان البريد مرتبطًا بحساب، فستصلك رسالة لاستعادة كلمة المرور.</div> : null}
        {error ? <div className="form-alert">تعذر إرسال طلب الاستعادة الآن. حاول لاحقًا.</div> : null}
        <form className="stack-form" action="/api/auth/forgot-password" method="post">
          <label><span>البريد الإلكتروني</span><input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
          <button className="button button-dark button-wide" type="submit">إرسال رابط الاستعادة</button>
        </form>
        <p className="auth-switch"><Link href="/login">العودة إلى تسجيل الدخول</Link></p>
      </div>
    </section>
  );
}

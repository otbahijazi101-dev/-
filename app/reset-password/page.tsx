'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    if (password.length < 12 || password.length > 128 || password !== confirm) {
      setMessage('تأكد من تطابق كلمتي المرور وأن تكون 12 حرفًا على الأقل.');
      return;
    }
    setBusy(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) setMessage('انتهت صلاحية رابط الاستعادة أو تعذر تحديث كلمة المرور. اطلب رابطًا جديدًا.');
      else window.location.assign('/login?reset=1');
    } catch {
      setMessage('تعذر الاتصال بخدمة الحسابات. حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-section" dir="rtl">
      <div className="auth-card">
        <span className="eyebrow eyebrow-dark">حماية الحساب</span>
        <h1>تعيين كلمة مرور جديدة</h1>
        <p className="form-intro">اختر كلمة مرور جديدة لا تقل عن 12 حرفًا.</p>
        {message ? <div className="form-alert">{message}</div> : null}
        <form className="stack-form" onSubmit={submit}>
          <label><span>كلمة المرور الجديدة</span><input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          <label><span>تأكيد كلمة المرور</span><input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirm} onChange={(event) => setConfirm(event.target.value)} required /></label>
          <button className="button button-dark button-wide" type="submit" disabled={busy}>{busy ? 'جارٍ الحفظ...' : 'حفظ كلمة المرور'}</button>
        </form>
        <p className="auth-switch"><Link href="/login">العودة إلى تسجيل الدخول</Link></p>
      </div>
    </section>
  );
}

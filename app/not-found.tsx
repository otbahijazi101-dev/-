import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="auth-section" dir="rtl">
      <div className="auth-card">
        <span className="eyebrow eyebrow-dark">404</span>
        <h1>الصفحة غير موجودة</h1>
        <p className="form-intro">عذرًا، لم نتمكن من العثور على الصفحة التي تبحث عنها. ربما نُقل الرابط أو لم يعد متاحًا.</p>
        <Link className="button button-dark button-wide" href="/">العودة إلى الرئيسية</Link>
      </div>
    </section>
  );
}

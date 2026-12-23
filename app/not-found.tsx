export default function NotFound() {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        padding: 24,
        background: '#0A0805',
        color: '#F4EEDD',
        fontFamily: 'system-ui, sans-serif',
        textAlign: 'center',
      }}
    >
      <h1 style={{ margin: 0, fontSize: 22 }}>الصفحة غير موجودة</h1>
      <p style={{ margin: 0, color: '#A99F86', lineHeight: 1.7 }}>ربما نُقل الرابط أو لم يعد متاحًا.</p>
      <a href="/" style={{ padding: '12px 20px', borderRadius: 12, background: '#E6BD55', color: '#1A1304', fontWeight: 700, textDecoration: 'none' }}>
        العودة إلى الأناشيد
      </a>
    </main>
  );
}

import type { ReactNode } from 'react';

// Shared shell only. The listener app and the studio pages each bring their own styles,
// so neither inherits the other's look. The two inline styles cover pages that load no stylesheet
// (not-found), which otherwise show a white frame around the black page.
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" style={{ background: '#0A0805' }}>
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}

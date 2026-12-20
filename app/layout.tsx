import type { ReactNode } from 'react';

// Shared shell only. The listener app and the studio pages each bring their own styles,
// so neither inherits the other's look.
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}

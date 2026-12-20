import type { ReactNode } from 'react';

// Applies a look the listener picked inside the app before the page paints, so it never flashes the other one.
const THEME_SCRIPT = "try{var t=localStorage.getItem('sama3ni-theme-v1');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t)}catch(e){}";

// Shared shell only. The listener app and the studio pages each bring their own styles,
// so neither inherits the other's look.
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}

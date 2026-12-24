import type { ReactNode } from 'react';

// Applies the light look before the page paints when the listener picked it, so it never flashes black first.
const LOOK_SCRIPT = "try{if(localStorage.getItem('sama3ni-look-v2')==='light')document.documentElement.setAttribute('data-theme','light')}catch(e){}";

// Pages that load no stylesheet (not-found) would otherwise show a white frame around the black page.
// :where() keeps this weaker than any stylesheet, so each look still sets its own background.
const BASE_STYLE = ':where(html){background:#0A0805}:where(body){margin:0}';

// Shared shell only. The listener app and the studio pages each bring their own styles,
// so neither inherits the other's look.
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: BASE_STYLE }} />
      </head>
      <body>
        <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}

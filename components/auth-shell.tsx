import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/700.css';
import '@/app/auth.css';
import { BrandMark } from '@/components/listener/icons';
import { StaleStyleGuard } from '@/components/stale-style-guard';
import { getSiteLogoUrl, getSiteName } from '@/lib/site-settings';

// Shell for the sign-in, sign-up and password recovery pages, in the same look as the listener app.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'dark',
  themeColor: '#0A0805',
};

export async function generateMetadata(): Promise<Metadata> {
  const siteName = await getSiteName();
  return {
    title: { default: siteName, template: `%s | ${siteName}` },
    applicationName: siteName,
    robots: { index: false },
  };
}

export default async function AuthShell({ children }: Readonly<{ children: ReactNode }>) {
  const [siteName, logoUrl] = await Promise.all([getSiteName(), getSiteLogoUrl()]);

  return (
    <main className="auth-shell">
      <StaleStyleGuard />
      <a className="auth-brand" href="/"><BrandMark logo={Boolean(logoUrl)} size={logoUrl ? 48 : 26} />{siteName}</a>
      {children}
      <a className="auth-back" href="/">العودة إلى الأناشيد</a>
    </main>
  );
}

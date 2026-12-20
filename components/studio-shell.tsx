import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@/app/studio.css';
import { PwaRegister } from '@/components/pwa-register';
import { StudioNav } from '@/components/studio-nav';
import { getSiteName } from '@/lib/site-settings';

// Shell for the upload, account and admin pages, in the same look as the listener app.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'dark light',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0E1A1B' },
    { media: '(prefers-color-scheme: light)', color: '#F4F7F6' },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  const siteName = await getSiteName();
  return {
    title: { default: siteName, template: `%s | ${siteName}` },
    applicationName: siteName,
    robots: { index: false },
  };
}

export default async function StudioShell({ children }: Readonly<{ children: ReactNode }>) {
  const siteName = await getSiteName();

  return (
    <>
      <PwaRegister />
      <StudioNav siteName={siteName} />
      <main className="studio-main">{children}</main>
    </>
  );
}

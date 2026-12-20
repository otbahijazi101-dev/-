import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@/app/globals.css';
import '@/app/features.css';
import '@/app/polish.css';
import '@/app/account-overrides.css';
import '@/app/media-row.css';
import '@/app/dark.css';
import '@/app/final.css';
import '@/app/mobile-nav.css';
import '@/app/review.css';
import '@/app/enhancements.css';
import '@/app/track-tap.css';
import '@/app/soundcloud.css';
import '@/app/mobile-polish.css';
import '@/app/brand-playlists.css';
import '@/app/listening-refresh.css';
import { SiteHeader } from '@/components/site-header';
import { RadioPlayer } from '@/components/radio-player';
import { TrackTapController } from '@/components/track-tap-controller';
import { PwaRegister } from '@/components/pwa-register';
import { getSiteName } from '@/lib/site-settings';

// Shell for the upload, account and admin pages. It keeps their existing styles
// and header until those pages are redesigned.
export const viewport: Viewport = {
  themeColor: '#ff5500',
  colorScheme: 'light',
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
      <TrackTapController />
      <SiteHeader />
      <main>{children}</main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <span>{siteName}</span>
          <span>مساحة هادئة للصوت والصورة.</span>
        </div>
      </footer>
      <RadioPlayer siteName={siteName} />
    </>
  );
}

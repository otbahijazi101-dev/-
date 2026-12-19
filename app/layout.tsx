import type { Metadata, Viewport } from 'next';
import './globals.css';
import './features.css';
import './polish.css';
import './account-overrides.css';
import './media-row.css';
import './dark.css';
import './final.css';
import './mobile-nav.css';
import './review.css';
import './enhancements.css';
import './track-tap.css';
import './soundcloud.css';
import './mobile-polish.css';
import './brand-playlists.css';
import './listening-refresh.css';
import './visual-refresh.css';
import { SiteHeader } from '@/components/site-header';
import { RadioPlayer } from '@/components/radio-player';
import { TrackTapController } from '@/components/track-tap-controller';
import { PwaRegister } from '@/components/pwa-register';
import { getSiteName } from '@/lib/site-settings';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://radio-rose-three.vercel.app';

export const viewport: Viewport = {
  themeColor: '#ff5500',
  colorScheme: 'light',
};

export async function generateMetadata(): Promise<Metadata> {
  const siteName = await getSiteName();
  const description = 'مساحة مفتوحة للاستماع والمشاهدة ومشاركة المحتوى بعد المراجعة. اكتشف المقاطع الصوتية والمرئية وقوائم المجتمع.';

  return {
    metadataBase: new URL(siteUrl),
    title: { default: siteName, template: `%s | ${siteName}` },
    applicationName: siteName,
    description,
    manifest: '/manifest.webmanifest',
    icons: {
      icon: [
        { url: '/api/branding/icon/192', sizes: '192x192', type: 'image/png' },
        { url: '/api/branding/icon/512', sizes: '512x512', type: 'image/png' },
      ],
      apple: [{ url: '/api/branding/icon/180', sizes: '180x180', type: 'image/png' }],
    },
    openGraph: {
      type: 'website',
      siteName,
      title: siteName,
      description,
      locale: 'ar_AR',
      images: [{ url: '/api/branding/icon/512', width: 512, height: 512, alt: siteName }],
    },
    twitter: {
      card: 'summary_large_image',
      title: siteName,
      description,
      images: ['/api/branding/icon/512'],
    },
    appleWebApp: { capable: true, statusBarStyle: 'default', title: siteName },
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const siteName = await getSiteName();

  return (
    <html lang="ar" dir="rtl">
      <body>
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
      </body>
    </html>
  );
}

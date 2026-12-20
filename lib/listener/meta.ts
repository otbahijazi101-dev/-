import type { Metadata, Viewport } from 'next';

const DESCRIPTION = 'أناشيد تسمعها مباشرة من هاتفك: شغّل، أضف إلى المفضلة، واحفظ للاستماع بدون إنترنت.';

export const LISTENER_VIEWPORT: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'dark light',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0E1A1B' },
    { media: '(prefers-color-scheme: light)', color: '#F4F7F6' },
  ],
};

export function listenerMetadata(siteName: string, title?: string, path = '/', image = '/api/branding/icon/512'): Metadata {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://radio-rose-three.vercel.app';
  const heading = title ? `${title} | ${siteName}` : siteName;
  return {
    metadataBase: new URL(siteUrl),
    title: heading,
    applicationName: siteName,
    description: DESCRIPTION,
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
      title: heading,
      description: DESCRIPTION,
      locale: 'ar_AR',
      url: path,
      images: [{ url: image, width: 512, height: 512, alt: title ?? siteName }],
    },
    twitter: { card: 'summary', title: heading, description: DESCRIPTION, images: [image] },
    appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: siteName },
  };
}

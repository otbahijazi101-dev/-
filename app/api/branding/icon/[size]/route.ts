import { createElement } from 'react';
import { ImageResponse } from 'next/og';
import { getSiteLogoUrl } from '@/lib/site-settings';

export const dynamic = 'force-dynamic';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

// The drawing library reads PNG and JPEG only, and fails on WebP, so a WebP logo is turned into PNG first.
async function webpToPng(bytes: Buffer): Promise<Buffer | null> {
  try {
    const sharp = (await import('sharp')).default;
    return await sharp(bytes).png().toBuffer();
  } catch {
    return null;
  }
}

// The uploaded logo as a data URL the drawing library can read, or null to use the default mark.
async function readLogo(): Promise<string | null> {
  const logoUrl = await getSiteLogoUrl();
  if (!logoUrl) return null;

  try {
    const response = await fetch(logoUrl, { cache: 'no-store' });
    const mime = response.headers.get('content-type')?.split(';')[0];
    if (!response.ok || !mime) return null;

    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.byteLength || bytes.byteLength > MAX_LOGO_BYTES) return null;

    if (mime === 'image/png' || mime === 'image/jpeg') return `data:${mime};base64,${bytes.toString('base64')}`;
    if (mime === 'image/webp') {
      const png = await webpToPng(bytes);
      return png ? `data:image/png;base64,${png.toString('base64')}` : null;
    }
    return null;
  } catch {
    return null;
  }
}

function draw(size: number, maskable: boolean, logo: string | null) {
  const content = Math.round(size * (maskable ? 0.6 : 0.76));
  return new ImageResponse(
    createElement('div', {
      style: {
        width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: '#0A0805', borderRadius: maskable ? 0 : size * 0.18,
      },
    }, logo
      ? createElement('img', { src: logo, width: content, height: content, style: { objectFit: 'contain' } })
      : createElement('span', { style: { fontSize: content * 0.82, color: '#E6BD55' } }, '♫')),
    { width: size, height: size },
  );
}

export async function GET(request: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size: requestedSize } = await params;
  const size = Number(requestedSize);
  if (![180, 192, 512].includes(size)) return new Response('Not found', { status: 404 });

  const maskable = new URL(request.url).searchParams.get('maskable') === '1';
  const logo = await readLogo();

  // Drawn in full before answering: a logo the library cannot draw then gives the default mark, not a broken image.
  let png: ArrayBuffer;
  try {
    png = await draw(size, maskable, logo).arrayBuffer();
  } catch {
    png = await draw(size, maskable, null).arrayBuffer();
  }

  return new Response(png, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=300' } });
}

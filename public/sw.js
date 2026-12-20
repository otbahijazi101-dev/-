const SHELL = 'sama3ni-shell-v1';
const STATIC = 'sama3ni-static-v1';
// Kept from the previous version so files people already saved stay available.
const MEDIA = 'radio-offline-media-v1';
const KEEP = new Set([SHELL, STATIC, MEDIA]);
const PRECACHE = ['/', '/manifest.webmanifest', '/api/branding/icon/192', '/api/branding/icon/512'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    await Promise.allSettled(PRECACHE.map(async (url) => {
      const response = await fetch(url, { cache: 'no-store' });
      if (response.ok) await cache.put(url, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => (name.startsWith('radio-') || name.startsWith('sama3ni-')) && !KEEP.has(name))
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

// The page sends the scripts and styles it loaded before this worker took control,
// so the app can open without a connection after the very first visit.
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'CACHE_STATIC' || !Array.isArray(data.urls)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC);
    await Promise.allSettled(data.urls
      .filter((url) => typeof url === 'string' && url.startsWith(self.location.origin + '/_next/static/'))
      .map(async (url) => {
        if (await cache.match(url)) return;
        const response = await fetch(url);
        if (response.ok) await cache.put(url, response);
      }));
  })());
});

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

async function serveSavedTrack(request) {
  const url = new URL(request.url);
  const cache = await caches.open(MEDIA);
  const cached = await cache.match(url.origin + url.pathname);
  if (!cached) return new Response('Not found', { status: 404 });

  const range = /bytes=(\d+)-(\d*)/.exec(request.headers.get('range') || '');
  if (!range) return cached;

  const blob = await cached.blob();
  const start = Number(range[1]);
  const end = Math.min(range[2] ? Number(range[2]) : blob.size - 1, blob.size - 1);
  if (start >= blob.size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes *${'/'}${blob.size}` } });
  }
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': cached.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${blob.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(end - start + 1),
    },
  });
}

// The listener app: fresh from the network when possible, otherwise the last saved copy.
async function serveApp(request) {
  const cache = await caches.open(SHELL);
  try {
    const response = await Promise.race([fetch(request), timeout(6000)]);
    if (response.ok && new URL(request.url).pathname === '/') await cache.put('/', response.clone());
    return response;
  } catch {
    const saved = await cache.match('/');
    if (saved) return saved;
    throw new Error('offline');
  }
}

function offlineNotice() {
  const html = '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>لا يوجد اتصال</title>'
    + '<body style="margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;background:#0E1A1B;color:#EDF2EF;font-family:system-ui,sans-serif;text-align:center">'
    + '<h1 style="margin:0;font-size:20px">لا يوجد اتصال بالإنترنت</h1><p style="margin:0;color:#9FB3B0">هذه الصفحة تحتاج اتصالًا. الأناشيد المحفوظة تعمل من التطبيق.</p>'
    + '<a href="/" style="padding:12px 20px;border-radius:12px;background:#E0B872;color:#1A1408;font-weight:700;text-decoration:none">افتح الأناشيد</a></body></html>';
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fresh = fetch(request).then((response) => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  });
  if (cached) { fresh.catch(() => undefined); return cached; }
  return fresh;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/offline-media/')) {
    event.respondWith(serveSavedTrack(request));
    return;
  }

  if (request.mode === 'navigate') {
    const isApp = url.pathname === '/' || url.pathname.startsWith('/track/');
    event.respondWith(isApp
      ? serveApp(request).catch(() => offlineNotice())
      : fetch(request).catch(() => offlineNotice()));
    return;
  }

  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })());
    return;
  }

  if (url.pathname === '/manifest.webmanifest' || url.pathname.startsWith('/api/branding/icon/')) {
    event.respondWith(staleWhileRevalidate(request, SHELL));
  }
});

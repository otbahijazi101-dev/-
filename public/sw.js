const SHELL = 'sama3ni-shell-v1';
const STATIC = 'sama3ni-static-v1';
// Kept from the previous version so files people already saved stay available.
const MEDIA = 'radio-offline-media-v1';
// The last tracks someone listened to, kept so that hearing them again uses no data.
// Raise the number to make every device drop its kept copies, for instance after a track's audio is put right.
const RECENT = 'sama3ni-recent-media-v2';
const RECENT_LIMIT = 20;
const KEEP = new Set([SHELL, STATIC, MEDIA, RECENT]);
const STREAM = /^\/api\/tracks\/([0-9a-f-]{36})\/stream$/i;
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

function rangeOf(request) {
  const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || '');
  return match ? { start: Number(match[1]), end: match[2] ? Number(match[2]) : null } : null;
}

// Answers a request, whole or in part, from a file held on the device.
function respondFromBlob(blob, type, range) {
  if (!range) {
    return new Response(blob, {
      headers: { 'Content-Type': type, 'Content-Length': String(blob.size), 'Accept-Ranges': 'bytes', 'X-Sama3ni-Source': 'device' },
    });
  }
  const start = range.start;
  const end = Math.min(range.end === null ? blob.size - 1 : range.end, blob.size - 1);
  if (start >= blob.size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes *' + '/' + blob.size } });
  }
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': type,
      'Content-Range': 'bytes ' + start + '-' + end + '/' + blob.size,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(end - start + 1),
      'X-Sama3ni-Source': 'device',
    },
  });
}

async function serveSavedTrack(request) {
  const url = new URL(request.url);
  const cache = await caches.open(MEDIA);
  const cached = await cache.match(url.origin + url.pathname);
  if (!cached) return new Response('Not found', { status: 404 });
  const range = rangeOf(request);
  if (!range) return cached;
  return respondFromBlob(await cached.blob(), cached.headers.get('Content-Type') || 'audio/mpeg', range);
}

// Downloads in progress, by track id. One download feeds the player and fills the device cache.
const inflight = new Map();

function wake(job) {
  const waiting = job.waiting;
  job.waiting = [];
  for (const resolve of waiting) resolve();
}

function moreData(job) {
  return new Promise((resolve) => job.waiting.push(resolve));
}

// Stores a finished track and drops the oldest ones beyond the limit.
async function keepRecent(id, blob, type) {
  const cache = await caches.open(RECENT);
  await cache.put('/recent-media/' + id, new Response(blob, {
    headers: { 'Content-Type': type, 'Content-Length': String(blob.size) },
  }));
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - RECENT_LIMIT))) await cache.delete(key);
}

function startDownload(id) {
  const job = {
    chunks: [], received: 0, total: 0, type: 'audio/mpeg',
    done: false, failed: false, readers: 0, waiting: [], abort: new AbortController(),
  };
  job.ready = new Promise((resolve) => { job.settle = resolve; });
  job.finished = (async () => {
    try {
      const response = await fetch('/api/tracks/' + id + '/stream', { signal: job.abort.signal });
      const total = Number(response.headers.get('content-length') || 0);
      if (!response.ok || !response.body || !total) throw new Error('unusable');
      job.total = total;
      job.type = response.headers.get('content-type') || 'audio/mpeg';
      job.settle(true);
      const reader = response.body.getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        job.chunks.push(value);
        job.received += value.byteLength;
        wake(job);
      }
      if (job.received !== job.total) throw new Error('incomplete');
      job.done = true;
      wake(job);
      try {
        await keepRecent(id, new Blob(job.chunks, { type: job.type }), job.type);
      } catch {
        // The device is out of space: the track still played, it is just not kept.
      }
    } catch {
      job.failed = true;
    } finally {
      inflight.delete(id);
      job.settle(false);
      wake(job);
    }
  })();
  return job;
}

// Streams a track to the player from a download that may still be running.
function respondFromDownload(job, range) {
  const start = range ? range.start : 0;
  const end = job.total - 1;
  if (start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes *' + '/' + job.total } });
  }

  let position = start;
  let index = 0;
  let base = 0;
  let open = true;
  job.readers += 1;
  const leave = () => {
    if (!open) return;
    open = false;
    job.readers -= 1;
    // Nobody is listening any more: stop downloading a track that was skipped.
    if (job.readers === 0 && !job.done) {
      setTimeout(() => { if (job.readers === 0 && !job.done) job.abort.abort(); }, 4000);
    }
  };

  const body = new ReadableStream({
    async pull(controller) {
      for (;;) {
        if (position > end) { controller.close(); leave(); return; }
        while (index < job.chunks.length && base + job.chunks[index].byteLength <= position) {
          base += job.chunks[index].byteLength;
          index += 1;
        }
        if (index < job.chunks.length) {
          const piece = job.chunks[index].slice(position - base);
          position += piece.byteLength;
          controller.enqueue(piece);
          return;
        }
        if (job.failed) { controller.error(new Error('download failed')); leave(); return; }
        await moreData(job);
      }
    },
    cancel() { leave(); },
  });

  const headers = {
    'Content-Type': job.type,
    'Content-Length': String(end - start + 1),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
    'X-Sama3ni-Source': 'network',
  };
  if (!range) return new Response(body, { headers });
  headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + job.total;
  return new Response(body, { status: 206, statusText: 'Partial Content', headers });
}

// A track being played: from the device when it was heard recently, otherwise from one shared download.
async function serveStream(event, id, range) {
  const cache = await caches.open(RECENT);
  const cached = await cache.match('/recent-media/' + id);
  if (cached) {
    const type = cached.headers.get('Content-Type') || 'audio/mpeg';
    const blob = await cached.blob();
    // A fresh listen moves the track to the newest end of the kept list.
    if (!range || range.start === 0) event.waitUntil(keepRecent(id, blob, type).catch(() => undefined));
    return respondFromBlob(blob, type, range);
  }

  let job = inflight.get(id);
  if (!job) {
    // A jump into the middle of a track that is not being downloaded goes straight to the server.
    if (range && range.start > 0) {
      return fetch('/api/tracks/' + id + '/stream', { headers: { Range: 'bytes=' + range.start + '-' } });
    }
    job = startDownload(id);
    inflight.set(id, job);
    event.waitUntil(job.finished);
  }
  if (!(await job.ready)) return fetch(event.request);
  return respondFromDownload(job, range);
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
    + '<body style="margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;background:#0A0805;color:#F4EEDD;font-family:system-ui,sans-serif;text-align:center">'
    + '<h1 style="margin:0;font-size:20px">لا يوجد اتصال بالإنترنت</h1><p style="margin:0;color:#A99F86">هذه الصفحة تحتاج اتصالًا. الأناشيد المحفوظة تعمل من التطبيق.</p>'
    + '<a href="/" style="padding:12px 20px;border-radius:12px;background:#E6BD55;color:#1A1304;font-weight:700;text-decoration:none">افتح الأناشيد</a></body></html>';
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

  // Lists what is kept on this device, to check that hearing a track again uses no data.
  if (url.pathname === '/recent-media/status') {
    event.respondWith((async () => {
      const keys = await (await caches.open(RECENT)).keys();
      const kept = keys.map((key) => new URL(key.url).pathname.split('/').pop());
      return new Response(JSON.stringify({ kept, downloading: [...inflight.keys()] }), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    })());
    return;
  }

  const stream = STREAM.exec(url.pathname);
  if (stream && !url.search) {
    const header = request.headers.get('range');
    const range = rangeOf(request);
    // Requests for an exact slice, as Safari sends them, are left to the browser exactly as before.
    if (header && (!range || range.end !== null)) return;
    event.respondWith(serveStream(event, stream[1].toLowerCase(), range));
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

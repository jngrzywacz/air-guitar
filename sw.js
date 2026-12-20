// Keeps the whole app on the phone so it works with no internet.
// It opens from the saved copy at once and refreshes that copy in the background,
// so a new version shows up the next time the app is opened.
const CACHE = 'air-guitar-v2';
const FILES = [
  './', 'style.css', 'glyphs.js', 'audio.js', 'strum.js', 'stage.js', 'main.js', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png',
];
const KNOWN = new Set(FILES.map((f) => new URL(f, location.href).href));

self.addEventListener('install', (event) => {
  const requests = FILES.map((f) => new Request(f, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(requests)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('air-guitar-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  url.search = url.hash = '';
  if (url.href.endsWith('/index.html')) url.href = url.href.slice(0, -'index.html'.length);
  if (request.method !== 'GET' || !KNOWN.has(url.href)) return; // everything else goes to the network as usual
  if (request.referrer.includes('/dev/')) return; // tests always get the newest files
  const fresh = caches.open(CACHE).then((cache) =>
    fetch(request, { cache: 'no-cache' }).then((response) => {
      if (response.ok) return cache.put(url.href, response.clone()).then(() => response);
      return response;
    })
  );
  event.respondWith(caches.match(url.href).then((saved) => saved || fresh));
  event.waitUntil(fresh.catch(() => {}));
});

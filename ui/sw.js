const CACHE_NAME = 'kora-pwa-v195';
const ASSETS = [
  './',
  './index.html',
  './paper.css',
  './views.css',
  './fonts/inter-6.woff2',
  './fonts/inter-7.woff2',
  './fonts/inter-13.woff2',
  './fonts/inter-14.woff2',
  './fonts/inter-20.woff2',
  './fonts/inter-21.woff2',
  './fonts/ia-writer-mono-400.woff2',
  './fonts/ia-writer-mono-700.woff2',
  './app.js',
  './web-bridge.js',
  './web-session.js',
  './sync-merge.js',
  './sync-client.js',
  './dates.js',
  './settings.js',
  './notes-view.js',
  './tasks-view.js',
  './deadlines-view.js',
  './subjects-view.js',
  './add-modal.js',
  './block-view.js',
  './auto-complete.js',
  './agenda-overview.js',
  './backup-settings.js',
  './calendar-index.js',
  './category-select.js',
  './color-picker.js',
  './date-picker.js',
  './help-settings.js',
  './ink.js',
  './opening-reminder.js',
  './overview-view.js',
  './persistence.js',
  './planning.js',
  './series-edit.js',
  './undo.js',
  './manifest.webmanifest',
  '../assets/identidad/kora/marca-oscura.svg',
  '../assets/identidad/kora/marca-clara.svg',
  '../assets/identidad/kora/marca-azul-oscura.svg',
  '../assets/identidad/kora/marca-azul-clara.svg',
  '../assets/identidad/kora/marca-mono-oscura.svg',
  '../assets/identidad/kora/marca-mono-clara.svg',
  '../assets/identidad/kora/icono.svg',
  '../assets/identidad/kora/kora.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => Promise.all(
      ASSETS.map((asset) => fetch(new Request(asset, { cache: 'reload' }))
        .then((res) => (res && res.ok ? cache.put(asset, res) : null))
        .catch(() => null)),
    )).catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
    )),
  );
  self.clients.claim();
});

const CODE_EXT_RE = /\.(?:html|css|js|webmanifest)$/i;

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isDocumentOrCode = event.request.mode === 'navigate'
    || url.pathname.endsWith('/')
    || CODE_EXT_RE.test(url.pathname);

  if (isDocumentOrCode) {
    // Network-First para HTML/CSS/JS: recibe cambios al instante y usa caché si no hay conexión.
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => fetch(event.request, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) cache.put(event.request, res.clone()).catch(() => {});
          return res;
        })
        .catch(() => cache.match(event.request, { ignoreSearch: true }))),
    );
    return;
  }

  // Cache-First con revalidación en segundo plano para fuentes e iconos.
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) => cache.match(event.request, { ignoreSearch: true }).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (res && res.ok) {
            cache.put(event.request, res.clone()).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }
      return networkFetch;
    })),
  );
});

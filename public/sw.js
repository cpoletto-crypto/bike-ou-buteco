/* Service worker do Bike ou Buteco.
 *
 * - app shell: precache do essencial no install, resto cacheado sob demanda
 * - navegação: rede primeiro, index.html do cache quando offline
 * - estáticos: cache primeiro com revalidação em segundo plano
 * - Open-Meteo: rede primeiro com a última resposta como reserva
 *
 * Os nomes dos bundles levam hash, então cada build gera URLs novas e o
 * cache antigo some junto com a versão.
 */

const VERSION = 'v1';
const SHELL_CACHE = `bob-shell-${VERSION}`;
const ASSET_CACHE = `bob-assets-${VERSION}`;
const DATA_CACHE = `bob-data-${VERSION}`;

const BASE = new URL('./', self.registration.scope).pathname;
const INDEX = `${BASE}index.html`;

const SHELL = [
  BASE,
  INDEX,
  `${BASE}manifest.webmanifest`,
  `${BASE}icons/icon-192.png`,
  `${BASE}icons/icon-512.png`,
  `${BASE}icons/icon-maskable-512.png`,
  `${BASE}icons/apple-touch-icon.png`,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('bob-') && !k.endsWith(`-${VERSION}`))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isApi(url) {
  return url.hostname.endsWith('open-meteo.com');
}

/** Rede primeiro; cai no cache quando a rede falha. */
async function networkFirst(request, cacheName, fallbackRequest, init) {
  const cache = await caches.open(cacheName);
  try {
    const response = init ? await fetch(request.url, init) : await fetch(request);
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    const cached =
      (await cache.match(request)) ||
      (fallbackRequest ? await caches.match(fallbackRequest) : undefined);
    if (cached) return cached;
    throw err;
  }
}

/** Cache primeiro, revalidando em segundo plano. */
async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => undefined);
  return cached || (await network) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (isApi(url)) {
    // a busca de locais não vale a pena cachear
    if (url.hostname.startsWith('geocoding-api')) return;
    event.respondWith(networkFirst(request, DATA_CACHE));
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // `cache: 'no-cache'` força revalidar com o servidor: o GitHub Pages
    // manda o HTML com max-age de minutos, e sem isso um deploy novo só
    // aparecia depois que esse cache HTTP expirasse.
    event.respondWith(
      networkFirst(request, SHELL_CACHE, INDEX, {
        cache: 'no-cache',
        credentials: 'same-origin',
      }),
    );
    return;
  }

  event.respondWith(staleWhileRevalidate(request, ASSET_CACHE));
});

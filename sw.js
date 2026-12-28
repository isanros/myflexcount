// Súbela en CADA publicación. Es lo que hace que el iPhone descargue la versión nueva.
const VERSION = '1';

const PREFIJO = 'contador-flexiones-';
const CACHE_APP = `${PREFIJO}app-${VERSION}`;
const CACHE_PESADOS = `${PREFIJO}pesados`;

const APP = [
  'index.html',
  'style.css',
  'app.js',
  'counter.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

// Unos 20 MB. Llevan la versión en el nombre, así que solo se descargan de nuevo si cambia la ruta.
const PESADOS = [
  'vendor/mediapipe-tasks-vision-1.5.0/vision_bundle.mjs',
  'vendor/mediapipe-tasks-vision-1.5.0/wasm/vision_wasm_internal.js',
  'vendor/mediapipe-tasks-vision-1.5.0/wasm/vision_wasm_internal.wasm',
  'models/pose_landmarker_lite_float16_v1.task',
];

const absoluta = (ruta) => new URL(ruta, self.registration.scope).href;

async function descargar(cache, ruta, peticion) {
  const respuesta = await fetch(peticion);
  if (!respuesta.ok) throw new Error(`${ruta}: ${respuesta.status}`);
  await cache.put(absoluta(ruta), respuesta);
}

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    (async () => {
      const app = await caches.open(CACHE_APP);
      const pesados = await caches.open(CACHE_PESADOS);
      await Promise.all([
        // ?v= y cache:'reload' evitan recibir una copia antigua del navegador o de GitHub.
        ...APP.map((ruta) =>
          descargar(app, ruta, new Request(`${absoluta(ruta)}?v=${VERSION}`, { cache: 'reload' })),
        ),
        ...PESADOS.map(async (ruta) => {
          if (!(await pesados.match(absoluta(ruta)))) await descargar(pesados, ruta, absoluta(ruta));
        }),
      ]);
    })(),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      // <usuario>.github.io comparte cachés entre todos sus repos: aquí solo se borran las de esta app.
      for (const nombre of await caches.keys()) {
        if (nombre.startsWith(PREFIJO) && nombre !== CACHE_APP && nombre !== CACHE_PESADOS) {
          await caches.delete(nombre);
        }
      }
      const pesados = await caches.open(CACHE_PESADOS);
      const vigentes = PESADOS.map(absoluta);
      for (const peticion of await pesados.keys()) {
        if (!vigentes.includes(peticion.url)) await pesados.delete(peticion);
      }
      await self.clients.claim();
    })(),
  );
});

// La página lo pide cuando no hay ninguna serie en marcha.
self.addEventListener('message', (evento) => {
  if (evento.data === 'ACTIVAR') self.skipWaiting();
});

self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  evento.respondWith(responder(request));
});

async function responder(request) {
  const { origin, pathname } = new URL(request.url);
  const clave = origin + pathname === self.registration.scope ? absoluta('index.html') : request.url;
  for (const nombre of [CACHE_APP, CACHE_PESADOS]) {
    const cache = await caches.open(nombre);
    const guardada = await cache.match(clave, { ignoreSearch: true });
    if (guardada) return guardada;
  }
  return fetch(request);
}

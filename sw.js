// Service worker: deixa o app abrir rápido e funcionar sem internet com o que já foi visto.
const VERSAO = 'v2';
const CACHE_APP = `app-${VERSAO}`;
const CACHE_CONTEUDO = 'conteudo';
const ARQUIVOS_APP = [
  './',
  'index.html',
  'css/app.css',
  'js/app.js',
  'js/comum.js',
  'js/admin.js',
  'manifest.webmanifest',
  'config.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_APP).then((c) => c.addAll(ARQUIVOS_APP)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith('app-') && n !== CACHE_APP).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

async function redePrimeiro(req, cache, chave = req) {
  try {
    const r = await fetch(req);
    if (r.ok && r.status === 200) (await caches.open(cache)).put(chave, r.clone());
    return r;
  } catch (err) {
    const salvo = await caches.match(chave, { ignoreSearch: true });
    if (salvo) return salvo;
    throw err;
  }
}

async function cacheAtualizado(req) {
  const cache = await caches.open(CACHE_APP);
  const salvo = await cache.match(req, { ignoreSearch: true });
  const rede = fetch(req).then((r) => { if (r.ok) cache.put(req, r.clone()); return r; }).catch(() => salvo);
  return salvo || rede;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.headers.has('range') || req.destination === 'video' || req.destination === 'audio') return;

  const caminho = url.pathname.slice(new URL(self.registration.scope).pathname.length);

  // A lista de projetos sempre vem da rede primeiro, para mostrar o que é novo.
  if (caminho === 'projetos/projetos.json' || caminho === 'config.json') {
    e.respondWith(redePrimeiro(req, CACHE_APP, new Request(url.origin + url.pathname)));
    return;
  }
  // Arquivos dos projetos: rede primeiro, cópia salva quando estiver sem internet.
  if (caminho.startsWith('projetos/')) {
    e.respondWith(redePrimeiro(req, CACHE_CONTEUDO));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(redePrimeiro(req, CACHE_APP, new Request(new URL('./', self.registration.scope))));
    return;
  }
  e.respondWith(cacheAtualizado(req));
});

/* Cache a complete version before it can handle requests. An update waits until
   the current version has no clients, so an open reading keeps its assets. */
importScripts('./sw-assets.js');
const scope = self.registration.scope;
const prefix = 'astral-tarot:' + scope + ':';
const cacheName = prefix + ASTRAL_VERSION;
const shellUrl = new URL('./index.html',scope).href;
const known = new Set(ASTRAL_ASSETS.map(path=>new URL(path,scope).href));

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>
    cache.addAll(ASTRAL_ASSETS.map(path=>new Request(new URL(path,scope),{cache:'reload'})))));
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const names = await caches.keys();
    await Promise.all(names.filter(name=>name.startsWith(prefix) && name!==cacheName).map(name=>caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch',event=>{
  const request = event.request;
  if (request.method!=='GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(scope)) return;
  const isAppPage = request.mode==='navigate' && (url.pathname===new URL(scope).pathname || url.pathname===new URL(shellUrl).pathname);
  if (!isAppPage && !known.has(url.href)) return;
  event.respondWith((async()=>{
    const cache = await caches.open(cacheName);
    const hit = await cache.match(isAppPage?shellUrl:request);
    return hit ?? fetch(request);
  })());
});

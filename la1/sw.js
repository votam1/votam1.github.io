// Có mạng thì lấy bản mới nhất, mạng yếu hoặc mất mạng thì mở bản đã lưu trong máy.
// Nội dung người dùng tự sửa nằm trong localStorage nên không bị đụng tới.
const CACHE = 'tng-la1-v2';
const FILES = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
const WAIT = 2500; // tối đa 2,5 giây chờ mạng trước khi mở bản đã lưu

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(name => name.startsWith('tng-la1') && name !== CACHE);
    await Promise.all(old.map(name => caches.delete(name)));
    await self.clients.claim();
    // Chỉ khi nâng cấp từ bản cũ: tải lại trang đang mở một lần để thấy ngay bản mới
    if (old.length) {
      const pages = await self.clients.matchAll({ type: 'window' });
      for (const page of pages) page.navigate(page.url).catch(() => {});
    }
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const isPage = request.mode === 'navigate';
  const key = isPage ? './' : request;

  const fromNetwork = (async () => {
    const response = await fetch(isPage ? new Request('./', { cache: 'no-cache' }) : request);
    if (response.ok) await (await caches.open(CACHE)).put(key, response.clone());
    return response;
  })();
  event.waitUntil(fromNetwork.catch(() => {}));

  event.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(key);
    if (!saved) return fromNetwork;
    if (!isPage) return saved;
    const late = new Promise(done => setTimeout(() => done(saved), WAIT));
    const usable = fromNetwork.then(r => (r.ok ? r : saved), () => saved);
    return Promise.race([usable, late]);
  })());
});

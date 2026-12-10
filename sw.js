/* حساب المشاريع — service worker: بيخلّي التطبيق يفتح من غير نت بعد أول مرة.
   الشبكة الأول (عشان أي تحديث يوصل)، ولو مفيش نت بنرجع للنسخة المحفوظة. */
const CACHE = 'mrs-acc-v1';
const SHELL = ['./', './index.html', './logic.js', './manifest.webmanifest',
  './assets/icon-192.png', './assets/icon-512.png', './assets/logo-white.png', './assets/logo_user.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((m) => m || caches.match('./index.html')))
  );
});

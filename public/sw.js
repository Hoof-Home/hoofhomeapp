/**
 * Lets the web app open with no signal, which yards are often short of. The browser keeps the app itself here: its page,
 * code, lettering and pictures. What's on the yard is kept separately, by the app (src/data/lastSeen.ts).
 *
 * Nobody gets stuck on an old version. With signal, the page comes from the website just as it did before this (GitHub
 * lets browsers reuse one for ten minutes), and the page says which code to use. The kept one is only for when the page
 * can't be fetched, or is taking too long.
 *
 * Only the app's own files come through here: not the Hoof & Home server, not people's photos, not other sites.
 *
 * To switch it off for everyone, publish a version of this file with only these two lines in it. (Deleting the file
 * isn't enough: browsers that have it would carry on using it.)
 *   self.addEventListener('install', () => self.skipWaiting());
 *   self.addEventListener('activate', () => caches.delete('hoofandhome').then(() => self.registration.unregister()));
 */
const KEPT = 'hoofandhome';
const PAGE = new URL('./', self.location).href; // the app's one page, which every address in it opens
const PATIENCE = 3000; // milliseconds to wait for the page before opening the kept one

/** Files with a fingerprint in their name. If what's in one changes so does its name, so a kept one is never out of date. */
const lasting = (address) => {
  const url = new URL(address, PAGE);
  return url.origin === self.location.origin && /\/(_expo\/static|assets)\//.test(url.pathname);
};

/** A page of this site that isn't the app, so the kept app is no use in its place: /unsent. */
const apart = (address) => /^unsent\b/.test(address.slice(PAGE.length));

const open = () => caches.open(KEPT);
const kept = async (address) => (await open()).match(address, { ignoreVary: true });

/** Keeps one of those files, unless it has it already. */
async function keep(address) {
  if (await kept(address)) return;
  const got = await fetch(address);
  if (got.status !== 200) throw new Error(`${address}: ${got.status}`);
  await (await open()).put(address, got);
}

/** Keeps the page, but only once it has the code that goes with it: one's no use without the other. */
async function keepPage(got) {
  const page = await got.text();
  const code = [...page.matchAll(/<script src="([^"]+)"/g)].map((m) => new URL(m[1], PAGE).href).filter(lasting);
  if (!code.length) return; // something else on this site, not the app
  await Promise.all(code.map(keep));
  const cache = await open();
  await cache.put(PAGE, new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  // The last version's code can go now.
  const old = (await cache.keys()).filter(({ url }) => url.includes('/_expo/static/') && !code.includes(url));
  await Promise.all(old.map((request) => cache.delete(request)));
}

async function openPage(e) {
  const fresh = Promise.resolve(e.preloadResponse).then((early) => early || fetch(e.request));
  // However long it takes to come, it's kept for next time.
  e.waitUntil(fresh.then((got) => keepPage(got.clone())).catch(() => {}));
  const last = !apart(e.request.url) && (await kept(PAGE));
  if (!last) return fresh;
  const enough = new Promise((go) => setTimeout(go, PATIENCE, last));
  return Promise.race([fresh, enough]).then(
    (got) => (got.status < 500 ? got : last),
    () => last,
  );
}

async function openFile(e) {
  const have = await kept(e.request.url);
  if (have) return have;
  const got = await fetch(e.request);
  if (got.status === 200) {
    const copy = got.clone();
    e.waitUntil(open().then((cache) => cache.put(e.request.url, copy)));
  }
  return got;
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(fetch(PAGE).then(keepPage));
});

self.addEventListener('activate', (e) => {
  // The second part has the browser ask for the page while it's still starting this up, so there's no wait for it.
  e.waitUntil(Promise.all([self.clients.claim(), self.registration.navigationPreload?.enable()]));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') e.respondWith(openPage(e));
  else if (lasting(e.request.url)) e.respondWith(openFile(e));
});

// The first time, the app has its files before this is here to see them go by, so it says which they were.
self.addEventListener('message', (e) => {
  const files = (e.data?.keep ?? []).filter(lasting);
  e.waitUntil(Promise.all(files.map((file) => keep(file).catch(() => {}))));
});

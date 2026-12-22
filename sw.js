/* Clena — offline app shell. Put this file next to index.html (same folder, same site).
 * It keeps a copy of the app, its fonts and photos on the device, so Clena opens instantly
 * and works with no internet. Data and the sync queue are handled by the app itself.
 * You never need to edit this file: a new index.html is picked up automatically. */
const SHELL = "clena-shell-v1", ASSETS = "clena-assets-v1", KEEP = [SHELL, ASSETS];
const SHELL_URL = new URL("./", self.location).href; // the index.html next to this file

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.add(new Request(SHELL_URL, { cache: "reload" }))).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("clena-") && !KEEP.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const sameShell = (a, b) => a && b && (a.headers.get("etag") || a.headers.get("last-modified") || a.headers.get("content-length")) === (b.headers.get("etag") || b.headers.get("last-modified") || b.headers.get("content-length"));
async function tell(msg) { (await self.clients.matchAll({ type: "window" })).forEach((c) => c.postMessage(msg)); }

/** Pages: answer from the saved app at once, then fetch the latest in the background. */
async function shell(e) {
  const cache = await caches.open(SHELL);
  const saved = await cache.match(SHELL_URL);
  const fresh = fetch(new Request(SHELL_URL, { cache: "no-cache" })).then(async (res) => {
    if (res.ok && res.type === "basic") {
      if (saved && !sameShell(saved, res)) tell({ type: "clena:update" });
      await cache.put(SHELL_URL, res.clone());
    }
    return res;
  });
  if (saved) { e.waitUntil(fresh.catch(() => {})); return saved; }
  return fresh.catch(() => new Response("<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'><title>Clena</title><body style='font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0;background:#0B1B33;color:#fff;text-align:center'><div><p style='font-size:22px;font-weight:800'>Clena</p><p style='opacity:.7'>You're offline. Open Clena once with internet and it will work offline after that.</p></div>",
    { headers: { "content-type": "text/html; charset=utf-8" } }));
}

/** Fonts and photos: from the device if saved, otherwise fetched and saved (up to 150). */
async function asset(req) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") {
    await cache.put(req, res.clone());
    cache.keys().then((keys) => { if (keys.length > 150) keys.slice(0, keys.length - 150).forEach((k) => cache.delete(k)); });
  }
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return; // data calls to Apps Script go straight to the network
  const url = new URL(req.url);
  if (req.mode === "navigate" && url.origin === self.location.origin) return e.respondWith(shell(e));
  if (/^(fonts\.googleapis\.com|fonts\.gstatic\.com|images\.unsplash\.com)$/.test(url.hostname) || (url.hostname === "assets.mixkit.co" && /\.jpg$/.test(url.pathname))) {
    return e.respondWith(asset(req).catch(() => caches.match(req)));
  }
  // everything else (videos, Apps Script, other sites): normal network
});

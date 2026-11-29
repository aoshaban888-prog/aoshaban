/* Service worker: makes the site installable and fast on repeat visits.
   - Pages (index.html, form.html): network first, the cached copy only when offline, so a deploy shows at once.
   - The site's own css/js/img (versioned with ?v=) and the fixed CDN libraries: from the cache, fetched once.
     When a new ?v= of a file arrives, the older copies of that same file are dropped.
   - Never cached: /api/, Firebase and Google APIs (data and sign-in), Cloudinary uploads, and anything not GET. */
const VERSION = "v3";
const PAGES = "pages-" + VERSION, ASSETS = "assets-" + VERSION;
// shown when there is no connection and no saved copy of the page
const OFFLINE = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>نَسَق | لا يوجد اتصال</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;font-family:'IBM Plex Sans Arabic',Tahoma,sans-serif;background:#F8F9FC;color:#1E293B;text-align:center;padding:24px">
<div><svg xmlns="http://www.w3.org/2000/svg" viewBox="1770 470.531 1084.841 1084.84" width="64" height="64" role="img" aria-label="NASAQ"><rect fill="#7b53a2" x="1770" y="470.531" width="489.928" height="489.928" rx="66.065" ry="66.065"/><rect fill="#542c80" x="2364.913" y="470.531" width="489.928" height="489.928" rx="66.065" ry="66.065"/><rect fill="#542c80" x="1770" y="1065.443" width="489.928" height="489.928" rx="66.065" ry="66.065"/><rect fill="#7b54a2" x="2364.913" y="1065.443" width="489.928" height="489.928" rx="66.065" ry="66.065"/><path fill="#fff" d="M2680.171,1420.1c17.617.002,31.366-13.912,31.389-31.088l.099-76.307c.012-8.949,7.358-15.563,15.531-15.561,9.017.002,15.82,7.036,15.822,16.251l.013,74.9c.007,34.241-27.197,63.086-61.863,63.086h-158.466c-33.704.002-61.673-27.973-61.673-61.659v-158.534c0-33.437,27.509-61.551,60.875-61.611l80.061-.144c8.976-.016,15.682,7.324,15.647,15.755-.035,8.39-6.696,15.556-15.709,15.565l-78.474.08c-17.725.019-31.155,14.353-31.155,31.832v155.58c0,17.446,13.423,31.829,31.2,31.832L2680.171,1420.1Z"/><path fill="#fff" d="M2528.728,1290.89c-6.714-6.706-6.866-16.285-.826-22.639,6.031-6.345,16.088-6.624,22.502-.205l51.569,51.613,130.864-130.865c6.211-6.211,16.685-4.366,21.819,1.447,5.546,6.278,5.554,15.62-.722,21.896l-140.859,140.843c-6.199,6.198-16.06,6.118-22.168.017L2528.728,1290.89Z"/></svg>
<h1 style="font-size:22px;margin:14px 0 6px">لا يوجد اتصال بالإنترنت</h1><p style="color:#64748B;margin:0">أعد المحاولة عند عودة الاتصال · نَسَق | NASAQ</p></div></body></html>`;
const CDN = ["cdnjs.cloudflare.com", "cdn.jsdelivr.net", "unpkg.com", "www.gstatic.com", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(PAGES).then(c => c.addAll(["/", "/img/icons/icon-192.png?v=n2"])).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== PAGES && k !== ASSETS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

function isAsset(url){
  if (url.origin === self.location.origin) return /^\/(css|js|img)\//.test(url.pathname) && !url.pathname.startsWith("/api/");
  // only the fixed-version library files (firebasejs/10.12.2, marked/12.0.2…) and the font files
  if (url.hostname === "www.gstatic.com") return url.pathname.startsWith("/firebasejs/");
  return CDN.includes(url.hostname);
}
async function fromCache(req, url){
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(req);
  // the site's files without ?v= (slider pictures…): the cached copy now, refreshed in the background
  if (hit && url.origin === self.location.origin && !url.search){ fetch(req).then(r => { if (r && r.ok) cache.put(req, r); }).catch(() => {}); return hit; }
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === "opaque")){
    cache.put(req, res.clone()).catch(() => {});
    // drop the other versions of this same file
    if (url.origin === self.location.origin && url.search) cache.keys().then(ks => ks.forEach(k => { const u = new URL(k.url); if (u.origin === url.origin && u.pathname === url.pathname && u.search !== url.search) cache.delete(k); }));
  }
  return res;
}
async function page(req){
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(new URL(req.url).pathname === "/index.html" ? "/" : req, res.clone()).catch(() => {});
    return res;
  } catch (err){
    return (await cache.match(req, { ignoreSearch: true })) || (await cache.match("/")) || new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
}
self.addEventListener("fetch", e => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.startsWith("/api/")) return;
  if (req.mode === "navigate"){ e.respondWith(page(req)); return; }
  if (isAsset(url)) e.respondWith(fromCache(req, url).catch(() => caches.match(req)));
});
self.addEventListener("message", e => { if (e.data === "skip") self.skipWaiting(); });

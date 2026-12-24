/* Shaked Darca app: the page itself always comes fresh from the network when there is one
   (so new calendar events and שוקדים issues appear right away), and from the cache when offline.
   Images, PDFs, icons and fonts are cached after their first use. */
const VERSION = "v1";
const SHELL = "shell-" + VERSION;
const MEDIA = "media-" + VERSION;
const CORE = ["./", "index.html", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== MEDIA).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // the page: network first, cache as fallback
  if (req.mode === "navigate" || (url.origin === location.origin && /\/(index\.html)?$/.test(url.pathname))) {
    e.respondWith(
      fetch(req, { cache: "no-store" })
        .then(res => {
          // only the real home page is kept for offline use (not draft.html or other pages)
          if (res.ok && /\/(index\.html)?$/.test(url.pathname)) { const copy = res.clone(); caches.open(SHELL).then(c => c.put("index.html", copy)); }
          return res;
        })
        .catch(() => caches.match("index.html").then(r => r || caches.match("./")))
    );
    return;
  }

  // the timetable from Shahaf (data/timetable.json): network first, the last copy when offline
  if (url.origin === location.origin && /\/data\/[^/]+\.json$/.test(url.pathname)) {
    e.respondWith(
      fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(url.pathname, copy)); } return res; })
        .catch(() => caches.match(url.pathname))
    );
    return;
  }

  // own media, icons and Google Fonts: cache first
  const cacheable = (url.origin === location.origin && /\/(media|icons|fonts)\//.test(url.pathname)) ||
    url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (cacheable) {
    e.respondWith(
      caches.open(MEDIA).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok || res.type === "opaque") c.put(req, res.clone());
        return res;
      })))
    );
  }
});

/* Bagrut reminders: the school's Apps Script sends a message through Firebase, and this shows it on the phone,
   even when the site is closed. Tapping it opens the site. */
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) {}
  const m = Object.assign({}, d.notification || {}, d.data || {});
  e.waitUntil(self.registration.showNotification(m.title || "שק״ד דרכא", {
    body: m.body || "",
    icon: "icons/icon-192.png",
    badge: "icons/icon-192.png",
    dir: "rtl",
    lang: "he",
    tag: m.tag || undefined,
    data: { url: m.url || "./" }
  }));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && "focus" in c) return c.focus().then(w => url.includes("#") && w && w.navigate ? w.navigate(url).catch(() => w) : w);
    }
    return self.clients.openWindow(url);
  }));
});

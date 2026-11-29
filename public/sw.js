// Shows the OS notification and opens the linked page on tap, plus an offline page for dropped signal.

// Bump to replace the cached offline page; activate deletes every other cache.
const CACHE = "offline-v1";
const OFFLINE_URL = "/offline.html";
const ICON_URL = "/icon-192.png";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll([OFFLINE_URL, ICON_URL]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Page loads, plus the icon the offline page shows. API calls and data never touch the cache:
// stale weights are worse than no page.
self.addEventListener("fetch", (event) => {
  const icon = new URL(event.request.url).pathname === ICON_URL;
  if (event.request.mode !== "navigate" && !icon) return;
  event.respondWith(fetch(event.request).catch(() => caches.match(icon ? ICON_URL : OFFLINE_URL)));
});

// Total of the stacked counts still showing ("3 new entries" + "2 new weighments" = 5).
// A failed badge must never stop the alert itself, so its error is dropped.
const badgeFromShowing = () =>
  self.registration
    .getNotifications()
    .then((open) =>
      self.navigator.setAppBadge?.(open.reduce((sum, n) => sum + (n.data?.count || 1), 0)),
    )
    .catch(() => {});

// Alerts of one kind share a tag, so a second entry replaces the first as "2 new entries".
self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration
      .getNotifications({ tag: data.tag })
      .then((open) => {
        const count = (open[0]?.data?.count || 0) + 1;
        const many = count > 1 && data.group;
        return self.registration.showNotification(
          many ? `${count} new ${data.group}` : data.title || "gluvok",
          {
            body: data.body,
            tag: data.tag,
            renotify: Boolean(data.tag), // still buzz when replacing the clubbed one
            icon: "/icon-192.png",
            badge: "/icon-192.png",
            // Several alerts → open the list, not just the latest vehicle.
            data: { url: many ? `/projects/${data.group}` : data.url || "/", count },
          },
        );
      })
      .then(badgeFromShowing),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin);
  // Same-origin only: never let a payload turn into an open redirect.
  const url = target.origin === self.location.origin ? target.href : self.location.origin;
  event.waitUntil(
    Promise.all([
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
        const win = wins.find((w) => w.url.startsWith(self.location.origin));
        return win ? win.focus().then((w) => w.navigate(url)) : self.clients.openWindow(url);
      }),
      // Badge errors are dropped so they can't fail opening the page.
      self.navigator.clearAppBadge?.().catch(() => {}),
    ]),
  );
});

// Push-only service worker: shows the OS notification and opens the linked page on tap.
// Alerts of one kind share a tag, so a second entry replaces the first as "2 new entries".
self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.getNotifications({ tag: data.tag }).then((open) => {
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
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin);
  // Same-origin only: never let a payload turn into an open redirect.
  const url = target.origin === self.location.origin ? target.href : self.location.origin;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      const win = wins.find((w) => w.url.startsWith(self.location.origin));
      return win ? win.focus().then((w) => w.navigate(url)) : self.clients.openWindow(url);
    }),
  );
});

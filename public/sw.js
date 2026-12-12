/*
 * 9Ja Wedding Planner service worker.
 *
 * It exists for one job: show a phone notification when the server pushes one, and open the
 * right page when it is tapped. It caches nothing, so an offline visit never shows stale
 * wedding data — the app already handles its own loading states.
 */

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "9Ja Wedding Planner", body: event.data ? event.data.text() : "" };
  }
  const title = payload.title || "9Ja Wedding Planner";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "",
      tag: payload.tag || undefined,
      icon: "/icon.svg",
      badge: "/icon.svg",
      data: { url: payload.url || "/plans" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/plans";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});

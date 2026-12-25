// Use a new version at once; an older one can show the wrong message.
self.addEventListener("install", () => self.skipWaiting());
// A message must always show something, even when its content is unreadable.
function content(event) {
  try {
    return event.data?.json() ?? {};
  } catch {
    return {};
  }
}
self.addEventListener("push", (event) => {
  const {
    title = "RentKeep renewal reminder",
    body = "Open RentKeep to review an upcoming renewal.",
    tag = "rentkeep-renewal",
  } = content(event);
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icon-192.png",
      tag,
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow(self.location.origin + "/"));
});

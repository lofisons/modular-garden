// The build injects only the content-hashed application shell. No audio,
// sessions, external requests or URLs supplied by a player enter this cache.
const base = self.registration.scope;
const prefix = "modular-garden-" + new URL(base).pathname + "-";
const name = prefix + REVISION;
const shell = FILES.map((path) => new URL(path, base).href);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(name)
      .then((cache) =>
        cache.addAll(shell.map((url) => new Request(url, { cache: "reload" }))),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(prefix) && key !== name)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const home =
    request.mode === "navigate" &&
    [base, base + "index.html"].includes(url.origin + url.pathname);
  if (!home && !shell.includes(url.href)) return;
  event.respondWith(
    (async () => {
      if (home) {
        try {
          const response = await fetch(request);
          if (response.ok) return response;
        } catch {
          /* An offline visit opens the last complete build. */
        }
      }
      const stored = await (
        await caches.open(name)
      ).match(home ? base : url.href);
      return stored || fetch(request);
    })(),
  );
});

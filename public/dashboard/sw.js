// Only dashboard navigations receive an offline fallback. Private API traffic
// always goes directly to the server and is never placed in Cache Storage.
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.mode !== "navigate" ||
    url.origin !== self.location.origin ||
    !["/dashboard", "/dashboard/", "/dashboard/index.html"].includes(
      url.pathname,
    )
  )
    return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>My Dashboard</title><style>body{background:#080808;color:white;font:16px system-ui;min-height:90vh;display:grid;place-items:center;margin:20px}a{color:white}p{color:#bbb}</style><main><h1>You’re offline</h1><p>Connect to open your private dashboard.</p><a href="/dashboard">Try again</a></main></html>',
          {
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
            },
          },
        ),
    ),
  );
});

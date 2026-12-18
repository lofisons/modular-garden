import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
const policy =
  "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
const types = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".pdf": "application/pdf",
  ".txt": "text/plain",
};
export async function serve(
  dir = "web-dist",
  root = "/modular-garden/app/",
  csp = policy,
) {
  const base = resolve(dir);
  let disconnected = false;
  const server = createServer(async (req, res) => {
    if (disconnected) {
      req.socket.destroy();
      return;
    }
    try {
      const { pathname } = new URL(req.url, "http://localhost");
      if (!pathname.startsWith(root)) throw Error();
      const file = resolve(
        base,
        decodeURIComponent(pathname.slice(root.length)) +
          (pathname.endsWith("/") ? "index.html" : ""),
      );
      if (!file.startsWith(base + sep)) throw Error();
      const bytes = await readFile(file);
      res.writeHead(200, {
        "Content-Type": types[extname(file)] || "application/octet-stream",
        "Content-Length": bytes.length,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": csp,
        "Referrer-Policy": "no-referrer",
      });
      res.end(bytes);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((ready, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", ready);
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  return {
    origin,
    url: origin + root,
    disconnect: () => {
      disconnected = true;
    },
    stop: () => server.close(),
  };
}

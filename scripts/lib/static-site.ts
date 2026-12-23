import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { gzipSync } from "node:zlib";

const MIME: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".txt": "text/plain",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".xml": "application/xml",
};

/** Types the real host compresses; images and fonts are already compressed. */
const COMPRESSIBLE = new Set([".html", ".js", ".css", ".json", ".txt", ".svg", ".xml", ".webmanifest", ".ico"]);
const ACCEPT_ENCODING = "accept-encoding";

/** The live Worker named in vercel.json, and the local one that stands in for it during checks. */
const LIVE_REALTIME_HOST = "tod-realtime.truth-or-dare.workers.dev";
const LOCAL_REALTIME_HOST = "localhost:8787";

/** The security headers the real host sends (vercel.json), so a rule that would break a page breaks a check first. */
export function hostHeaders(): Record<string, string> {
  const config = JSON.parse(readFileSync("vercel.json", "utf8")) as { headers: Array<{ headers: Array<{ key: string; value: string }> }> };
  const entries = config.headers.flatMap((rule) => rule.headers);
  return Object.fromEntries(entries.map(({ key, value }) => [key.toLowerCase(), value.replaceAll(`https://${LIVE_REALTIME_HOST}`, `http://${LOCAL_REALTIME_HOST}`).replaceAll(`wss://${LIVE_REALTIME_HOST}`, `ws://${LOCAL_REALTIME_HOST}`)]));
}

/**
 * Next writes a page's prefetch data as `create/__next.create/__PAGE__.txt` but asks for
 * `create/__next.create.__PAGE__.txt`; Vercel maps one to the other and so do we.
 */
export const mapPrefetchPath = (path: string): string => path.replace(/\/(__next\.[^/]+)\.([^./]+)\.txt$/, "/$1/$2.txt");

/** Serves a static export the way the real host does: "/x/" and "/x" give x.html or x/index.html. */
export function serveBuild(options: { dir: string; port: number }): Promise<{ url: string; close: () => void }> {
  const security = hostHeaders();
  const server = createServer((request, response) => {
    const path = normalize(mapPrefetchPath(decodeURIComponent((request.url ?? "/").split("?")[0] ?? "/")));
    const base = join(options.dir, path.replace(/[\\/]+$/, ""));
    const file = [join(base, "index.html"), `${base}.html`, base].find((candidate) => existsSync(candidate) && statSync(candidate).isFile());
    if (!file) return void response.writeHead(404).end("not found");
    const extension = extname(file);
    const body = readFileSync(file);
    const headers: Record<string, string> = { ...security, "content-type": MIME[extension] ?? "application/octet-stream" };
    // Like the real host: compressed responses, and long caching for the fingerprinted assets.
    if (path.includes("/_next/static/")) headers["cache-control"] = "public, max-age=31536000, immutable";
    if (COMPRESSIBLE.has(extension) && String(request.headers[ACCEPT_ENCODING] ?? "").includes("gzip")) {
      headers["content-encoding"] = "gzip";
      return void response.writeHead(200, headers).end(gzipSync(body));
    }
    response.writeHead(200, headers).end(body);
  });
  server.keepAliveTimeout = 1;
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : options.port;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => server.closeAllConnections() });
    });
  });
}

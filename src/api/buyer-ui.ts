import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Hono } from "hono";

const UI_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "buyer-ui");
const require = createRequire(import.meta.url);
const JS = "text/javascript; charset=utf-8";

const FILES: Record<string, { path: string; type: string }> = {
  "app.js": { path: join(UI_DIR, "app.js"), type: JS },
  "transfer.js": { path: join(UI_DIR, "transfer.js"), type: JS },
  "transfer.css": { path: join(UI_DIR, "transfer.css"), type: "text/css; charset=utf-8" },
  "styles.css": { path: join(UI_DIR, "styles.css"), type: "text/css; charset=utf-8" },
  "i18n.js": { path: join(UI_DIR, "i18n.js"), type: JS },
  "calendar.js": { path: join(UI_DIR, "calendar.js"), type: JS },
  // Run 51: the page opens without a network (static files only).
  "sw.js": { path: join(UI_DIR, "sw.js"), type: JS },
  "vendor/htm-preact.js": { path: join(dirname(require.resolve("htm")), "..", "preact", "standalone.mjs"), type: JS },
  "vendor/qrcode.mjs": { path: join(dirname(require.resolve("qrcode-generator")), "qrcode.mjs"), type: JS },
};

const HEADERS = (type: string) => ({
  "content-type": type,
  "content-security-policy": [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    // Run 50: the Brand's logo and the event's photo are https addresses it sets in /ops.
    "img-src 'self' data: https:",
    // Run 90b: the ALKAO fonts (Montserrat, Inter), served from this origin.
    "font-src 'self'",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; "),
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "cache-control": "no-cache",
  "x-robots-tag": "noindex, nofollow",
});

/**
 * The buyer's tickets page (Run 06): `/billets#c=…&b=…&o=…&k=…`, the link in the tickets
 * email. Static files only; the order is read through the public, gated API with the
 * token from the URL fragment, which browsers never send to the server.
 */
export function mountBuyerUi(app: Hono<any>): void {
  const cache = new Map<string, string>();
  const read = (path: string) => {
    if (!cache.has(path)) cache.set(path, readFileSync(path, "utf8"));
    return cache.get(path)!;
  };
  const etags = new Map<string, string>();
  const tagged = (path: string) => {
    const body = read(path);
    if (!etags.has(path)) etags.set(path, `"${createHash("sha256").update(body).digest("base64url")}"`);
    return { body, etag: etags.get(path)! };
  };
  app.get("/billets", (c) => c.body(read(join(UI_DIR, "index.html")), 200, HEADERS("text/html; charset=utf-8")));
  // Recipient-only ticket page: static shell, proof stays in URL fragment and is never logged.
  app.get("/billets/transfert", (c) => c.body(read(join(UI_DIR, "transfer.html")), 200, HEADERS("text/html; charset=utf-8")));
  for (const [name, file] of Object.entries(FILES)) {
    // The service worker serves "/billets" itself, one level above its own folder.
    const extra: Record<string, string> = name === "sw.js" ? { "service-worker-allowed": "/billets" } : {};
    app.get(`/billets/${name}`, (c) => {
      const asset = tagged(file.path);
      const headers = {
        ...HEADERS(file.type),
        "cache-control": name === "sw.js" ? "no-cache" : "public, max-age=0, must-revalidate",
        etag: asset.etag,
        ...extra,
      };
      const inm = c.req.header("if-none-match");
      if (inm === "*" || inm?.split(",").map((v) => v.trim()).includes(asset.etag)) return new Response(null, { status: 304, headers });
      return c.body(asset.body, 200, headers);
    });
  }
}

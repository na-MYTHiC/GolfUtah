/** Serves ./out at /GolfUtah/ like Pages does, with the fixture's tee times. */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../../out", import.meta.url));
if (!existsSync(join(OUT, "sw.js"))) {
  console.error("Nothing in ./out. Run `npm run test:browser`, which builds first.");
  process.exit(1);
}
const DATA = mkdtempSync(join(tmpdir(), "golfutah-"));
execFileSync("tar", ["xzf", fileURLToPath(new URL("fixture.tar.gz", import.meta.url)), "-C", DATA]);

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".woff2": "font/woff2", ".txt": "text/plain", ".ico": "image/x-icon",
};

export async function serve() {
  let stalled = false;
  const held = new Set();
  const server = createServer(async (req, res) => {
    // A connection with one bar: accepted, then nothing.
    if (stalled) {
      held.add(res);
      return;
    }
    const url = new URL(req.url, "http://x");
    const path = normalize(decodeURIComponent(url.pathname)).replace(/^\/GolfUtah/, "") || "/";
    let file = path.startsWith("/data/") ? join(DATA, path.slice(6)) : join(OUT, path);
    try {
      if ((await stat(file)).isDirectory()) {
        if (!url.pathname.endsWith("/")) {
          res.writeHead(301, { location: `${url.pathname}/${url.search}` }).end();
          return;
        }
        file = join(file, "index.html");
      }
      const body = await readFile(file);
      res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
    } catch {
      // As Pages does it: the app's own page for a wrong address.
      const page = await readFile(join(OUT, "404.html"));
      res.writeHead(404, { "content-type": TYPES[".html"] }).end(extname(file) && extname(file) !== ".html" ? "" : page);
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const stall = (on) => {
    stalled = on;
    // Signal is back: the hung requests fail, freeing their connections.
    if (!on) for (const res of held) res.destroy();
    held.clear();
  };
  return { port: server.address().port, stall };
}

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

const root = process.cwd();
const mime = { ".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".json":"application/json; charset=utf-8" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (path === "/config.js") {
    const config = { supabaseUrl: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "", supabaseAnonKey: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "" };
    res.writeHead(200, { "content-type":"text/javascript; charset=utf-8", "cache-control":"no-store" }); res.end(`window.DUKAAN_CONFIG = ${JSON.stringify(config)};`); return;
  }
  const file = resolve(root, `.${path === "/" ? "/index.html" : path}`);
  if (!file.startsWith(root + sep)) { res.writeHead(403); res.end("Forbidden"); return; }
  try { const body = await readFile(file); res.writeHead(200, { "content-type":mime[extname(file)] || "application/octet-stream" }); res.end(body); }
  catch { res.writeHead(404); res.end("Not found"); }
});
const port = Number(process.env.PORT || 8000);
server.listen(port, "127.0.0.1", () => console.log(`Dukaan Dost available at http://127.0.0.1:${port}`));

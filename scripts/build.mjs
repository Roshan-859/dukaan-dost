import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const out = resolve(root, "dist");
const files = ["index.html", "styles.css", "upgrade.css", "wispr-theme.css", "app.js", "translations.js"];
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const file of files) await cp(resolve(root, file), resolve(out, file));
const html = await readFile(resolve(root, "index.html"), "utf8");
await writeFile(resolve(out, "index.html"), html.replace('<script src="config.js"></script>', '<script src="config.js"></script>'));
const config = {
  supabaseUrl: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "",
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ""
};
await writeFile(resolve(out, "config.js"), `window.DUKAAN_CONFIG = ${JSON.stringify(config)};\n`);
console.log(`Built ${files.length + 2} static files in dist/. Supabase ${config.supabaseUrl && config.supabaseAnonKey ? "configuration included" : "configuration missing; add SUPABASE_URL and SUPABASE_ANON_KEY"}.`);

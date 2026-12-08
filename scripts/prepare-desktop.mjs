// Copy the production web app, not the old editor ZIPs, toolchain or source tests.
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
const root = resolve(import.meta.dirname, "..");
const target = join(root, "desktop", "web");
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
for (const name of ["index.html", "assets", "public", "EditorMusic.mp3"])
  await cp(join(root, "dist", name), join(target, name), { recursive: true });
async function copyRuntime(source, dest) {
  await mkdir(dest, { recursive: true });
  for (const entry of await readdir(source, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (["stages", "tests", "node_modules"].includes(entry.name)) continue;
      await copyRuntime(join(source, entry.name), join(dest, entry.name));
    } else if (/\.(js|css|json|png|woff2|ttf|svg|webp|mp3)$/.test(entry.name))
      await cp(join(source, entry.name), join(dest, entry.name));
  }
}
await copyRuntime(join(root, "dist", "src"), join(target, "src"));
// Electron-only CSP. Legacy packed editors require inline styles/eval; renderer
// Node APIs remain disabled and remote content is never loaded into the window.
let html = await readFile(join(target, "index.html"), "utf8");
html = html.replace(
  "<head>",
  `<head>\n<meta http-equiv="Content-Security-Policy" content="default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: https://raw.githubusercontent.com https://cdn.jsdelivr.net; media-src 'self' data: blob:; connect-src 'self' data: blob: https://api.github.com https://raw.githubusercontent.com https://cdn.jsdelivr.net https://github.com; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'">`,
);
await writeFile(join(target, "index.html"), html);
console.log("Desktop runtime prepared in desktop/web");

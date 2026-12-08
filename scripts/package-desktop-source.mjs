// Small reproducible source ZIP. It is NOT the Windows runtime ZIP.
import JSZip from "jszip";
import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
const root = resolve(import.meta.dirname, ".."),
  zip = new JSZip();
const skipped = new Set([
  "node_modules",
  "web",
  ".git",
  ".playwright",
  "release",
  "deliverables",
  "test-results",
  "playwright-report",
]);
async function add(relative) {
  const abs = join(root, relative);
  const { stat } = await import("node:fs/promises");
  if ((await stat(abs)).isDirectory()) {
    for (const e of await readdir(abs, { withFileTypes: true }))
      if (!skipped.has(e.name)) await add(join(relative, e.name));
  } else
    zip.file(
      "FunkLab-fuentes/" + relative.split("\\").join("/"),
      await readFile(abs),
    );
}
for (const name of [
  "src",
  "public",
  "desktop",
  "scripts",
  "tests",
  "tests-unit",
  "index.html",
  "README.md",
  "DESKTOP.md",
  "CONSTRUIR-WINDOWS.cmd",
  "package.json",
  "package-lock.json",
  "electron-builder.yml",
  "vite.config.js",
  "vite.stages.config.js",
  "vite.code.config.js",
  "playwright.config.js",
  "EditorMusic.mp3",
  ".gitignore",
])
  await add(name);
await mkdir(join(root, "deliverables"), { recursive: true });
const target = join(root, "deliverables", "FunkLab-fuentes-Windows.zip");
await writeFile(
  target,
  await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  }),
);
console.log(target);

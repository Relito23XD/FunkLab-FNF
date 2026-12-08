// Ship a ready-to-click Windows build kit, NOT a precompiled FunkLab.exe.
// Only the official runtime must be downloaded on the user's Windows machine.
import JSZip from "jszip";
import {
  readFile,
  writeFile,
  mkdir,
  readdir,
  rename,
  rm,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { createWindowsZip } from "./lib/windows-zip.mjs";
const root = resolve(import.meta.dirname, "..");
const kit = new JSZip(),
  cache = join(root, ".cache", "windows-generator");
await mkdir(cache, { recursive: true });
const packageURL =
  "https://registry.npmjs.org/node-win-x64/-/node-win-x64-22.22.3.tgz";
const integrity =
  "Ld8tHv/A+A+t6WU7yINvd32xQ/5uU8aOWK8qjzaKSSDWQxCVqegCOXjszs5JU/DnJZObDcuMkOE99SwRQbRX0g==";
const archive = join(cache, "node-win-x64-22.22.3.tgz");
let tgz;
try {
  tgz = await readFile(archive);
} catch {
  const response = await fetch(packageURL);
  if (!response.ok)
    throw new Error("Node Windows no disponible: " + response.status);
  tgz = Buffer.from(await response.arrayBuffer());
}
if (createHash("sha512").update(tgz).digest("base64") !== integrity)
  throw new Error("Integridad del runtime Node incorrecta");
await writeFile(archive, tgz);
// Extract only the fixed regular-file member; never use archive paths on disk.
const tar = gunzipSync(tgz);
let binary;
for (let offset = 0; offset + 512 <= tar.length;) {
  const header = tar.subarray(offset, offset + 512),
    name = header.subarray(0, 100).toString().replace(/\0.*$/s, ""),
    size = parseInt(
      header.subarray(124, 136).toString().replace(/\0.*$/s, "").trim() || "0",
      8,
    );
  if (!name) break;
  if (
    !Number.isSafeInteger(size) ||
    size < 0 ||
    offset + 512 + size > tar.length
  )
    throw new Error("Archivo Node truncado");
  if (
    name === "package/bin/node.exe" &&
    (header[156] === 0 || header[156] === 48)
  ) {
    binary = tar.subarray(offset + 512, offset + 512 + size);
    break;
  }
  offset += 512 + Math.ceil(size / 512) * 512;
}
if (!binary || binary.toString("ascii", 0, 2) !== "MZ")
  throw new Error("No contiene node.exe");
kit.file("herramientas/node.exe", binary);
const manifest = {};
async function appFile(relative) {
  const data = await readFile(join(root, "desktop", relative));
  manifest[relative.split("\\").join("/")] = createHash("sha256")
    .update(data)
    .digest("hex");
  kit.file("aplicacion/" + relative.split("\\").join("/"), data);
}
async function runtimeFiles(dir) {
  for (const e of await readdir(join(root, "desktop", dir), {
    withFileTypes: true,
  })) {
    const relative = join(dir, e.name);
    if (e.isDirectory()) await runtimeFiles(relative);
    else if (e.isFile()) await appFile(relative);
    else throw new Error("No se admiten symlinks en el runtime");
  }
}
for (const relative of [
  "main.cjs",
  "local-protocol.cjs",
  "package.json",
  "icon.png",
])
  await appFile(relative);
await runtimeFiles("web");
kit.file("herramientas/archivos.json", JSON.stringify(manifest, null, 2));
for (const [source, destination] of [
  ["CREAR-FUNKLAB.cmd", "CREAR-FUNKLAB.cmd"],
  ["EMPIEZA-AQUI.txt", "EMPIEZA-AQUI.txt"],
  ["crear-funklab.cjs", "herramientas/crear-funklab.cjs"],
  ["runtime.json", "herramientas/runtime.json"],
  ["NODE-LICENSE.txt", "herramientas/NODE-LICENSE.txt"],
])
  kit.file(
    destination,
    await readFile(join(root, "desktop", "generator", source)),
  );
kit.file(
  "LEEME-PROGRAMA.txt",
  await readFile(join(root, "desktop", "LEEME.txt")),
);
kit.file(
  "herramientas/NODE-SOURCE.txt",
  `Node.js 22.22.3 Windows x64, build tool only (not the application launcher).\nSource: https://github.com/nodejs/node/tree/v22.22.3\nDistribution: ${packageURL}\nSHA512 base64: ${integrity}\nLicense: NODE-LICENSE.txt. Unmodified node.exe.\n`,
);
kit.file(
  "motor/LEEME.txt",
  "Opcional: coloca aqui electron-v45.6.1-win32-x64.zip oficial, SIN EXTRAER.\r\nSi no esta, CREAR-FUNKLAB.cmd lo descarga. El SHA-256 siempre se verifica.\r\n",
);
const checksums = JSON.parse(
  await readFile(
    join(root, "node_modules", "electron", "checksums.json"),
    "utf8",
  ),
);
const config = JSON.parse(
  await readFile(join(root, "desktop", "generator", "runtime.json"), "utf8"),
);
if (config.sha256 !== checksums[config.file])
  throw new Error("El SHA de Electron no coincide con la dependencia fijada");
await mkdir(join(root, "deliverables"), { recursive: true });
const target = join(root, "deliverables", "FunkLab-Windows-Generador-v2.zip");
const result = await createWindowsZip(kit);
// Only expose the final filename after the complete archive is CRC-checked.
const temporary = target + ".part";
try {
  await writeFile(temporary, result);
  await rename(temporary, target);
} finally {
  await rm(temporary, { force: true });
}
const checksum = createHash("sha256").update(result).digest("hex");
await writeFile(
  target + ".sha256",
  checksum + "  FunkLab-Windows-Generador-v2.zip\n",
);
console.log(
  `Generador Windows creado (NO contiene FunkLab.exe ya compilado): ${target}\n${(result.length / 1048576).toFixed(1)} MiB (${result.length} bytes), ${Object.keys(manifest).length} archivos de aplicacion\nSHA256 ${checksum}`,
);

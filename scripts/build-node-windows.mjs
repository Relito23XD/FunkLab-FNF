// Cross-package a genuine Windows x64 Node SEA. No Electron download needed.
import { readFile, writeFile, mkdir, cp, rm, access } from "node:fs/promises";
import { resolve, join } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { gunzipSync } from "node:zlib";
import JSZip from "jszip";
const require = createRequire(import.meta.url),
  { inject } = require("postject");
const root = resolve(import.meta.dirname, ".."),
  version = "22.22.3";
if (process.versions.node !== version)
  throw new Error(
    `Esta construccion SEA necesita Node ${version} para generar un blob compatible. Electron no tiene esta restriccion.`,
  );
const cache = join(root, ".cache", "windows-node"),
  out = join(root, "release", "FunkLab-Node-Windows-x64");
await mkdir(cache, { recursive: true });
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const binary = join(cache, "node.exe");
try {
  await access(binary);
} catch {
  const meta = await (
    await fetch(`https://registry.npmjs.org/node-win-x64/${version}`)
  ).json();
  const tgz = Buffer.from(await (await fetch(meta.dist.tarball)).arrayBuffer());
  const integrity =
    "sha512-" + createHash("sha512").update(tgz).digest("base64");
  // Also pinned independently of the registry metadata.
  const expected =
    "sha512-Ld8tHv/A+A+t6WU7yINvd32xQ/5uU8aOWK8qjzaKSSDWQxCVqegCOXjszs5JU/DnJZObDcuMkOE99SwRQbRX0g==";
  if (integrity !== expected || integrity !== meta.dist.integrity)
    throw new Error("Integridad del runtime Windows incorrecta");
  // node-win-x64 contains exactly one binary; only extract that regular file.
  const tar = gunzipSync(tgz);
  let found = false;
  for (let offset = 0; offset + 512 <= tar.length;) {
    const header = tar.subarray(offset, offset + 512),
      name = header.subarray(0, 100).toString().replace(/\0.*$/s, ""),
      size = parseInt(
        header.subarray(124, 136).toString().replace(/\0.*$/s, "").trim() ||
          "0",
        8,
      );
    if (!name) break;
    if (!Number.isFinite(size) || size < 0 || offset + 512 + size > tar.length)
      throw new Error("Archivo npm truncado");
    if (
      name === "package/bin/node.exe" &&
      (header[156] === 48 || header[156] === 0)
    ) {
      await writeFile(binary, tar.subarray(offset + 512, offset + 512 + size));
      found = true;
      break;
    }
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  if (!found) throw new Error("No se encontro el runtime Windows");
}
const exe = join(out, "FunkLab.exe");
await cp(binary, exe);
const original = await readFile(exe);
const originalOptional = original.readUInt32LE(0x3c) + 24;
original.writeUInt32LE(0, originalOptional + 112 + 8 * 4);
original.writeUInt32LE(0, originalOptional + 112 + 8 * 4 + 4);
await writeFile(exe, original);
const config = join(cache, "sea-config.json"),
  blob = join(cache, "funklab-sea.blob");
await writeFile(
  config,
  JSON.stringify({
    main: join(root, "desktop", "node-launcher.cjs"),
    output: blob,
    disableExperimentalSEAWarning: true,
    useSnapshot: false,
    useCodeCache: false,
  }),
);
execFileSync(process.execPath, ["--experimental-sea-config", config], {
  stdio: "inherit",
});
await inject(exe, "NODE_SEA_BLOB", await readFile(blob), {
  sentinelFuse: "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2",
});
const pe = await readFile(exe),
  peOffset = pe.readUInt32LE(0x3c),
  optional = peOffset + 24;
if (
  pe.toString("ascii", 0, 2) !== "MZ" ||
  pe.toString("ascii", peOffset, peOffset + 4) !== "PE\0\0" ||
  pe.readUInt16LE(peOffset + 4) !== 0x8664
)
  throw new Error("No es un PE x64");
pe.writeUInt32LE(0, optional + 64); // PE checksum is optional for desktop executables.
pe.writeUInt16LE(2, optional + 68); // IMAGE_SUBSYSTEM_WINDOWS_GUI: no terminal window.
// Modified executables must not retain an invalid Authenticode directory.
pe.writeUInt32LE(0, optional + 112 + 8 * 4);
pe.writeUInt32LE(0, optional + 112 + 8 * 4 + 4);
await writeFile(exe, pe);
await cp(join(root, "desktop", "web"), join(out, "web"), { recursive: true });
await cp(join(root, "desktop", "LEEME-NODE.txt"), join(out, "LEEME.txt"));
await cp(
  join(root, "desktop", "NODE-LICENSE.txt"),
  join(out, "NODE-LICENSE.txt"),
);
await cp(
  join(root, "desktop", "NODE-SOURCE.txt"),
  join(out, "NODE-SOURCE.txt"),
);
const zip = new JSZip();
async function add(dir, prefix = "") {
  for (const e of await (
    await import("node:fs/promises")
  ).readdir(dir, { withFileTypes: true })) {
    const relative = prefix + e.name;
    if (e.isDirectory()) await add(join(dir, e.name), relative + "/");
    else zip.file(relative, await readFile(join(dir, e.name)));
  }
}
await add(out);
const target = join(root, "deliverables", "FunkLab-Node-Windows-x64.zip");
await mkdir(join(root, "deliverables"), { recursive: true });
await writeFile(
  target,
  await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  }),
);
const sha = createHash("sha256")
  .update(await readFile(target))
  .digest("hex");
await writeFile(target + ".sha256", sha + "  FunkLab-Node-Windows-x64.zip\n");
console.log(
  `Windows x64 SEA verified (PE + GUI subsystem + injected resource): ${target}\nSHA256 ${sha}`,
);

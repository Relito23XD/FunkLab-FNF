/* Windows generator: bundled Node, prebuilt app, verified official Electron.
 * No npm install, development server, browser launcher or admin rights.
 */
"use strict";
const fs = require("node:fs/promises");
const { createReadStream, createWriteStream } = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { Readable, Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const run = promisify(execFile);
const runtime = require("./runtime.json");
const root = path.resolve(__dirname, "..");
const MAX_DOWNLOAD = 512 * 1024 * 1024;
async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}
async function sha256(file) {
  const hash = crypto.createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}
async function verifyPE(file) {
  const handle = await fs.open(file, "r");
  try {
    const header = Buffer.alloc(64);
    await handle.read(header, 0, 64, 0);
    if (header.toString("ascii", 0, 2) !== "MZ")
      throw new Error("El archivo no es un ejecutable Windows.");
    const pe = Buffer.alloc(6);
    await handle.read(pe, 0, 6, header.readUInt32LE(60));
    if (
      pe.toString("ascii", 0, 4) !== "PE\0\0" ||
      pe.readUInt16LE(4) !== 0x8664
    )
      throw new Error("El ejecutable no es Windows x64.");
  } finally {
    await handle.close();
  }
}
async function downloadVerified(
  target,
  { fetchImpl = fetch, onProgress = console.log, metadata = runtime } = {},
) {
  if (await exists(target)) {
    if ((await sha256(target)) === metadata.sha256) {
      onProgress("Motor oficial ya descargado y verificado.");
      return;
    }
    throw new Error(
      "El ZIP de motor existente no coincide con su SHA-256. Aparta " +
        target +
        " y vuelve a intentarlo. No se ejecutara.",
    );
  }
  const partial = target + "." + crypto.randomUUID() + ".part";
  try {
    const response = await fetchImpl(metadata.url, {
      signal: AbortSignal.timeout(20 * 60 * 1000),
    });
    if (!response.ok || !response.body)
      throw new Error("Descarga no disponible (HTTP " + response.status + ").");
    const total = Number(response.headers.get("content-length") || 0);
    if (total > MAX_DOWNLOAD) throw new Error("Descarga demasiado grande.");
    let size = 0,
      last = -1;
    const counter = new Transform({
      transform(chunk, _encoding, done) {
        size += chunk.length;
        if (size > MAX_DOWNLOAD)
          return done(new Error("Descarga demasiado grande."));
        const progress = total
          ? Math.floor((size / total) * 100)
          : Math.floor(size / 1024 / 1024);
        if (Math.floor(progress / 10) !== last) {
          last = Math.floor(progress / 10);
          onProgress(
            total
              ? "Descargando motor: " + progress + "%"
              : "Descargando motor: " + progress + " MB",
          );
        }
        done(null, chunk);
      },
    });
    await pipeline(
      Readable.fromWeb(response.body),
      counter,
      createWriteStream(partial, { flags: "wx" }),
    );
    if ((await sha256(partial)) !== metadata.sha256)
      throw new Error(
        "La descarga no coincide con el SHA-256 oficial. No se ejecutara.",
      );
    await fs.rename(partial, target);
  } finally {
    await fs.rm(partial, { force: true });
  }
}
async function verifyPayload(app, manifest) {
  for (const [relative, expected] of Object.entries(manifest)) {
    if (
      !/^[a-f0-9]{64}$/.test(expected) ||
      relative.includes("\\") ||
      relative.split("/").some((p) => p === ".." || !p) ||
      path.isAbsolute(relative)
    )
      throw new Error("Indice de archivos no valido.");
    if ((await sha256(path.join(app, ...relative.split("/")))) !== expected)
      throw new Error(
        "Archivo incompleto o modificado: " +
          relative +
          ". Extrae todo el ZIP de nuevo.",
      );
  }
  for (const required of [
    "main.cjs",
    "local-protocol.cjs",
    "package.json",
    "web/index.html",
    "web/src/funkfiles.js",
    "web/src/editors/stages.js",
  ])
    if (!manifest[required])
      throw new Error("Falta un archivo necesario: " + required);
}
async function uniqueOutput(directory) {
  let target = path.join(directory, "FunkLab"),
    n = 2;
  while ((await exists(target)) || (await exists(target + ".zip")))
    target = path.join(directory, "FunkLab-" + n++);
  return target;
}
async function build({
  directory = root,
  platform = process.platform,
  arch = process.arch,
  exec = run,
  runtimeInfo = runtime,
  download = (archive) => downloadVerified(archive, { metadata: runtimeInfo }),
  log = console.log,
} = {}) {
  if (platform !== "win32" || arch !== "x64")
    throw new Error("Abre CREAR-FUNKLAB.cmd en Windows de 64 bits.");
  const app = path.join(directory, "aplicacion");
  log("Comprobando la interfaz y los cuatro editores...");
  const manifest = JSON.parse(
    await fs.readFile(
      path.join(directory, "herramientas", "archivos.json"),
      "utf8",
    ),
  );
  await verifyPayload(app, manifest);
  const cache = path.join(directory, "motor");
  await fs.mkdir(cache, { recursive: true });
  const archive = path.join(cache, runtimeInfo.file);
  log(
    "Obteniendo Electron " +
      runtimeInfo.electronVersion +
      " oficial (Internet)...",
  );
  await download(archive);
  // Recheck even if the downloader implementation is replaced by a test.
  if ((await sha256(archive)) !== runtimeInfo.sha256)
    throw new Error("SHA-256 del motor incorrecto.");
  const staging = await fs.mkdtemp(path.join(directory, ".funklab-build-"));
  let output;
  try {
    log("Extrayendo el motor integrado...");
    await exec(
      "powershell.exe",
      [
        "-NoLogo",
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$ErrorActionPreference='Stop'; Expand-Archive -LiteralPath $env:FUNKLAB_ARCHIVE -DestinationPath $env:FUNKLAB_STAGING",
      ],
      {
        env: {
          ...process.env,
          FUNKLAB_ARCHIVE: archive,
          FUNKLAB_STAGING: staging,
        },
        windowsHide: true,
        maxBuffer: 1024 * 1024,
      },
    );
    await verifyPE(path.join(staging, "electron.exe"));
    for (const resource of ["resources", "locales", "LICENSE"])
      if (!(await exists(path.join(staging, resource))))
        throw new Error("El runtime no incluye " + resource + ".");
    await fs.rm(path.join(staging, "resources", "default_app.asar"), {
      force: true,
    });
    await fs.rename(
      path.join(staging, "electron.exe"),
      path.join(staging, "FunkLab.exe"),
    );
    await fs.cp(app, path.join(staging, "resources", "app"), {
      recursive: true,
      errorOnExist: true,
      force: false,
    });
    await fs.copyFile(
      path.join(directory, "LEEME-PROGRAMA.txt"),
      path.join(staging, "LEEME.txt"),
    );
    output = await uniqueOutput(directory);
    await fs.rename(staging, output);
  } catch (error) {
    await fs.rm(staging, { recursive: true, force: true });
    throw error;
  }
  log("\nPROGRAMA CREADO: " + path.join(output, "FunkLab.exe"));
  log("No necesita Edge, Chrome, Node instalado ni abrir una web.");
  log("Conserva la carpeta completa junto al EXE.");
  // The working application is already ready. ZIP creation is a convenience;
  // failure here must not hide or delete a successfully generated executable.
  try {
    log("Creando tambien el ZIP portable...");
    await exec(
      "powershell.exe",
      [
        "-NoLogo",
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory($env:FUNKLAB_OUTPUT, $env:FUNKLAB_OUTPUT + '.zip')",
      ],
      {
        env: { ...process.env, FUNKLAB_OUTPUT: output },
        windowsHide: true,
        maxBuffer: 1024 * 1024,
      },
    );
    await fs.writeFile(
      output + ".zip.sha256",
      (await sha256(output + ".zip")) +
        "  " +
        path.basename(output) +
        ".zip\r\n",
    );
    log("ZIP portable: " + output + ".zip");
  } catch (error) {
    await fs.rm(output + ".zip", { force: true }).catch(() => {});
    log(
      "El programa esta listo, pero no se pudo crear el ZIP adicional: " +
        error.message,
    );
  }
  try {
    await exec("explorer.exe", [output], { windowsHide: true });
  } catch {}
  return output;
}
if (require.main === module)
  build().catch((error) => {
    console.error(
      "\nNO SE PUDO CREAR EL PROGRAMA.\n" +
        error.message +
        "\nComprueba Internet, el espacio libre y que extrajiste TODO el ZIP.\nNo necesitas administrador: no desactives el antivirus.",
    );
    process.exitCode = 1;
  });
module.exports = {
  build,
  downloadVerified,
  verifyPayload,
  verifyPE,
  uniqueOutput,
  sha256,
  runtime,
};

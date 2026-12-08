/* Node SEA desktop launcher. No npm dependencies at runtime; no remote UI.
 * Edge/Chrome app mode is deliberately separate from the optional Electron build.
 */
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const { isSea } = require("node:sea");
const packaged = isSea();
const testing = !packaged && process.env.FUNKLAB_HEADLESS_TEST === "1";
const root = fs.realpathSync(
  path.join(packaged ? path.dirname(process.execPath) : __dirname, "web"),
);
const token = crypto.randomBytes(24).toString("hex");
const prefix = "/" + token + "/";
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".mp3": "audio/mpeg",
  ".wasm": "application/wasm",
};
let profile,
  browser,
  shuttingDown = false;
function notify(message) {
  if (testing) return console.error(message);
  // Fixed text, not shell interpolation of filenames or remote content.
  const script =
    "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('" +
    message.replace(/'/g, "''") +
    "','FunkLab') | Out-Null";
  spawn(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { windowsHide: true, stdio: "ignore" },
  ).on("error", () => {});
}
function findBrowser() {
  const bases = [
    process.env["PROGRAMFILES(X86)"],
    process.env.PROGRAMFILES,
    process.env.LOCALAPPDATA,
  ].filter(Boolean);
  for (const relative of [
    "Microsoft/Edge/Application/msedge.exe",
    "Google/Chrome/Application/chrome.exe",
  ]) {
    for (const base of bases) {
      const file = path.join(base, relative);
      if (fs.existsSync(file)) return file;
    }
  }
  return null;
}
const server = http.createServer(async (req, res) => {
  const reject = (code) => {
    res.writeHead(code, {
      "Content-Type": "text/plain",
      "Cache-Control": "no-store",
    });
    res.end("No disponible");
  };
  if (req.method !== "GET" && req.method !== "HEAD") return reject(405);
  if (req.headers.host !== `127.0.0.1:${server.address().port}`)
    return reject(403);
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    if (!url.pathname.startsWith(prefix)) return reject(404);
    const relative =
      decodeURIComponent(url.pathname.slice(prefix.length)) || "index.html";
    const absolute = path.resolve(root, relative);
    if (!absolute.startsWith(root + path.sep)) return reject(403);
    const real = await fs.promises.realpath(absolute);
    if (!real.startsWith(root + path.sep)) return reject(403);
    const stat = await fs.promises.stat(real);
    if (!stat.isFile()) return reject(404);
    res.writeHead(200, {
      "Content-Type": mime[path.extname(real)] || "application/octet-stream",
      "Content-Length": stat.size,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Cache-Control": "no-store",
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(real)
      .on("error", () => res.destroy())
      .pipe(res);
  } catch {
    if (!res.headersSent) reject(404);
    else res.destroy();
  }
});
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close();
  server.closeAllConnections();
  if (profile)
    try {
      await fs.promises.rm(profile, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 300,
      });
    } catch {}
}
server.on("error", () => {
  notify("No se pudo abrir la interfaz local de FunkLab.");
  shutdown();
});
server.listen(0, "127.0.0.1", async () => {
  const url = `http://127.0.0.1:${server.address().port}${prefix}index.html`;
  if (testing) {
    console.log(url);
    return;
  }
  const executable = findBrowser();
  if (!executable) {
    notify(
      "Esta edicion necesita Microsoft Edge o Google Chrome instalado. Instala uno de ellos y vuelve a abrir FunkLab.exe. No necesitas instalar Node.",
    );
    await shutdown();
    return;
  }
  try {
    profile = await fs.promises.mkdtemp(path.join(os.tmpdir(), "FunkLab-"));
    await fs.promises.mkdir(path.join(profile, "Default"));
    await fs.promises.writeFile(
      path.join(profile, "Default", "Preferences"),
      JSON.stringify({
        download: { prompt_for_download: true },
        browser: { check_default_browser: false },
        session: { restore_on_startup: 5 },
      }),
    );
    browser = spawn(
      executable,
      [
        `--app=${url}`,
        `--user-data-dir=${profile}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-mode",
        "--disable-extensions",
        "--window-size=1440,960",
      ],
      { stdio: "ignore" },
    );
    browser.once("error", () => {
      notify("No se pudo iniciar la ventana de FunkLab.");
      shutdown();
    });
    browser.once("exit", shutdown);
  } catch {
    notify(
      "No se pudo preparar la ventana de FunkLab. Comprueba el espacio libre y los permisos de tu carpeta temporal.",
    );
    await shutdown();
  }
});
process.on("SIGINT", () => {
  browser?.kill();
  shutdown();
});
process.on("SIGTERM", () => {
  browser?.kill();
  shutdown();
});

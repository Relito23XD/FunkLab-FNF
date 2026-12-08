/* Electron main process. The web app is local and has no Node privileges. */
const {
  app,
  BrowserWindow,
  Menu,
  shell,
  dialog,
  protocol,
  net,
} = require("electron");
const path = require("node:path");
const { createLocalHandler } = require("./local-protocol.cjs");
// Standard secure origin supports fetch, canvas, fonts, IndexedDB and workers.
// Unlike the old Node launcher, no external browser or HTTP server is started.
protocol.registerSchemesAsPrivileged([
  {
    scheme: "funklab",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);
let mainWindow;
const allowedExternal = (value) => {
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      ["github.com", "raw.githubusercontent.com"].includes(u.hostname) &&
      !u.username &&
      !u.password
    );
  } catch {
    return false;
  }
};
function createWindow() {
  mainWindow = new BrowserWindow({
    title: "FunkLab",
    width: 1440,
    height: 960,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: "#252528",
    icon: path.join(__dirname, "icon.png"),
    show: false,
    autoHideMenuBar: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      devTools: !app.isPackaged,
    },
  });
  const wc = mainWindow.webContents;
  wc.session.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false),
  );
  wc.session.setPermissionCheckHandler(() => false);
  wc.setWindowOpenHandler(({ url }) => {
    if (allowedExternal(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  const startURL = new URL("funklab://app/index.html");
  wc.on("will-navigate", (event, url) => {
    const u = new URL(url);
    if (
      u.protocol === startURL.protocol &&
      u.host === startURL.host &&
      u.pathname === startURL.pathname
    )
      return;
    event.preventDefault();
    if (allowedExternal(url)) shell.openExternal(url);
  });
  wc.on("will-attach-webview", (event) => event.preventDefault());
  wc.session.on("will-download", (_event, item) => {
    item.setSaveDialogOptions({
      title: "Guardar archivo de FunkLab",
      defaultPath: path.join(
        app.getPath("downloads"),
        path.basename(item.getFilename()),
      ),
    });
  });
  wc.on("will-prevent-unload", (event) => {
    const response = dialog.showMessageBoxSync(mainWindow, {
      type: "warning",
      buttons: ["Seguir editando", "Salir sin guardar"],
      defaultId: 0,
      cancelId: 0,
      title: "¿Cerrar FunkLab?",
      message: "Exporta tus proyectos .funklab antes de salir.",
      detail: "Las sesiones que no hayas exportado se perderán.",
    });
    if (response === 1) event.preventDefault();
  });
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
  mainWindow.loadURL(startURL.href);
}
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(() => {
    protocol.handle(
      "funklab",
      createLocalHandler(path.join(__dirname, "web"), (url, method) =>
        net.fetch(url, { method }),
      ),
    );
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: "Archivo",
          submenu: [
            {
              label: "Carpeta de descargas",
              click: () => shell.openPath(app.getPath("downloads")),
            },
            { type: "separator" },
            { label: "Salir", role: "quit" },
          ],
        },
        {
          label: "Editar",
          submenu: [
            { role: "undo", label: "Deshacer" },
            { role: "redo", label: "Rehacer" },
            { type: "separator" },
            { role: "cut", label: "Cortar" },
            { role: "copy", label: "Copiar" },
            { role: "paste", label: "Pegar" },
            { role: "selectAll", label: "Seleccionar todo" },
          ],
        },
        {
          label: "Ver",
          submenu: [
            { role: "resetZoom", label: "Tamaño original" },
            { role: "zoomIn", label: "Ampliar" },
            { role: "zoomOut", label: "Reducir" },
            { type: "separator" },
            { role: "togglefullscreen", label: "Pantalla completa" },
          ],
        },
        {
          label: "Ayuda",
          submenu: [
            {
              label: "Acerca de FunkLab",
              click: () =>
                dialog.showMessageBox(mainWindow, {
                  type: "info",
                  title: "FunkLab",
                  message: `FunkLab ${app.getVersion()}`,
                  detail:
                    "Personajes, Notas, Sprites, Stages y Funkfiles.\nGuarda tus proyectos antes de cerrar.\nLas descargas de Funkfiles necesitan Internet.\nAplicación portable sin firma digital.",
                }),
            },
          ],
        },
      ]),
    );
    createWindow();
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
  app.on("activate", () => {
    if (!BrowserWindow.getAllWindows().length) createWindow();
  });
}

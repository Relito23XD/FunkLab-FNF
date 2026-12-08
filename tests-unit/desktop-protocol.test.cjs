const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtemp, writeFile, mkdir, symlink, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { createLocalHandler } = require("../desktop/local-protocol.cjs");

test("packaged origin isolates paths, symlinks and methods without an HTTP server", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "funklab-protocol-"));
  try {
    const root = path.join(dir, "web");
    await mkdir(root);
    await writeFile(path.join(root, "index.html"), "editor");
    await writeFile(path.join(dir, "secret"), "not public");
    await mkdir(path.join(root, "src"));
    await writeFile(path.join(root, "src", "espacio ñ.js"), "local");
    await symlink(path.join(dir, "secret"), path.join(root, "outside"));
    const calls = [];
    const handler = createLocalHandler(root, async (url, method) => {
      calls.push({ url, method });
      return new Response(method === "HEAD" ? null : "local");
    });
    for (const url of [
      "funklab://app/",
      "funklab://app/index.html",
      "funklab://app/src/espacio%20%C3%B1.js",
    ])
      assert.equal((await handler({ url, method: "GET" })).status, 200);
    assert.match(calls[2].url, /espacio%20%C3%B1.js$/);
    assert.equal(
      (await handler({ url: "funklab://app/index.html", method: "HEAD" }))
        .status,
      200,
    );
    assert.equal(calls.at(-1).method, "HEAD");
    for (const url of [
      "https://app/index.html",
      "funklab://evil/index.html",
      "funklab://app:99/index.html",
      "funklab://user:pass@app/index.html",
      "funklab://app/%2e%2e%2fsecret",
      "funklab://app/..%5csecret",
      "funklab://app/outside",
    ])
      assert.equal((await handler({ url, method: "GET" })).status, 403, url);
    for (const method of ["POST", "PUT", "DELETE", "OPTIONS"])
      assert.equal(
        (await handler({ url: "funklab://app/index.html", method })).status,
        405,
      );
    for (const url of [
      "funklab://app/missing",
      "funklab://app/%zz",
      "funklab://app/src/",
    ])
      assert.equal((await handler({ url, method: "GET" })).status, 404);
    assert.equal(calls.length, 4);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("standalone main registers a private origin and opens its own sandboxed window, never Edge/Chrome", async () => {
  const { EventEmitter } = require("node:events");
  const vm = require("node:vm");
  const fs = require("node:fs");
  const sequence = [],
    external = [],
    windows = [];
  let openHandler, navigate;
  const app = new EventEmitter();
  Object.assign(app, {
    isPackaged: true,
    requestSingleInstanceLock: () => true,
    whenReady: () => {
      sequence.push("ready");
      return Promise.resolve();
    },
    quit() {},
    getPath: () => "/downloads",
  });
  class Window extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.webContents = new EventEmitter();
      Object.assign(this.webContents, {
        session: {
          setPermissionRequestHandler() {},
          setPermissionCheckHandler() {},
          on() {},
        },
        setWindowOpenHandler(fn) {
          openHandler = fn;
        },
      });
      this.webContents.on("will-navigate", (event, url) => {
        navigate = url;
      });
      windows.push(this);
    }
    loadURL(url) {
      this.url = url;
      sequence.push("window");
    }
  }
  const electron = {
    app,
    BrowserWindow: Window,
    Menu: { buildFromTemplate: (x) => x, setApplicationMenu() {} },
    shell: { openExternal: (url) => external.push(url) },
    dialog: {},
    protocol: {
      registerSchemesAsPrivileged(schemes) {
        sequence.push("scheme");
        this.schemes = schemes;
      },
      handle(scheme, fn) {
        sequence.push("handler");
        this.handler = fn;
      },
    },
    net: { fetch: async () => new Response("local") },
  };
  vm.runInNewContext(fs.readFileSync("desktop/main.cjs", "utf8"), {
    require: (id) =>
      id === "electron"
        ? electron
        : id === "./local-protocol.cjs"
          ? { createLocalHandler: () => () => new Response("local") }
          : require(id),
    __dirname: path.resolve("desktop"),
    URL,
    process: { platform: "win32" },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(sequence, ["scheme", "ready", "handler", "window"]);
  assert.equal(windows.length, 1);
  assert.equal(windows[0].url, "funklab://app/index.html");
  for (const [key, value] of Object.entries({
    nodeIntegration: false,
    contextIsolation: true,
    sandbox: true,
    webSecurity: true,
    devTools: false,
  }))
    assert.equal(windows[0].options.webPreferences[key], value);
  assert.equal(electron.protocol.schemes[0].privileges.standard, true);
  assert.equal(electron.protocol.schemes[0].privileges.secure, true);
  assert.equal(electron.protocol.schemes[0].privileges.supportFetchAPI, true);
  assert.equal(external.length, 0);
  for (const url of [
    "https://evil.test",
    "file:///etc/passwd",
    "https://github.com.evil.test/",
    "javascript:alert(1)",
  ])
    assert.equal(openHandler({ url }).action, "deny");
  assert.equal(external.length, 0);
  assert.equal(
    openHandler({ url: "https://github.com/Relito23XD/FunkLab-FNF" }).action,
    "deny",
  );
  assert.deepEqual(external, ["https://github.com/Relito23XD/FunkLab-FNF"]);
  let prevented = false;
  windows[0].webContents.emit(
    "will-navigate",
    {
      preventDefault() {
        prevented = true;
      },
    },
    "file:///etc/passwd",
  );
  assert.equal(prevented, true);
});

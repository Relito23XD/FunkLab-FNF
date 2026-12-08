const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const {
  build,
  downloadVerified,
  verifyPE,
  verifyPayload,
  uniqueOutput,
  sha256,
} = require("../desktop/generator/crear-funklab.cjs");
const hash = (data) => crypto.createHash("sha256").update(data).digest("hex");
const required = [
  "main.cjs",
  "local-protocol.cjs",
  "package.json",
  "web/index.html",
  "web/src/funkfiles.js",
  "web/src/editors/stages.js",
];
const makeDir = () => fs.mkdtemp(path.join(os.tmpdir(), "funklab-generator-"));
const pe = () => {
  const b = Buffer.alloc(256);
  b.write("MZ");
  b.writeUInt32LE(128, 60);
  b.write("PE\0\0", 128);
  b.writeUInt16LE(0x8664, 132);
  return b;
};

test("downloads, verifies and reuses exact official bytes without running a mismatched archive", async () => {
  const dir = await makeDir();
  try {
    const target = path.join(dir, "electron.zip"),
      data = Buffer.from("runtime fixture"),
      metadata = {
        url: "https://github.com/electron/fixture",
        sha256: hash(data),
      };
    let calls = 0;
    const fetchImpl = async () => {
      calls++;
      return new Response(data, {
        headers: { "content-length": String(data.length) },
      });
    };
    await downloadVerified(target, { metadata, fetchImpl, onProgress() {} });
    assert.equal(await sha256(target), metadata.sha256);
    await downloadVerified(target, { metadata, fetchImpl, onProgress() {} });
    assert.equal(calls, 1);
    await fs.writeFile(target, "corrupt");
    await assert.rejects(
      downloadVerified(target, { metadata, fetchImpl, onProgress() {} }),
      /SHA-256/,
    );
    assert.equal(calls, 1);
    await fs.rm(target);
    await assert.rejects(
      downloadVerified(target, {
        metadata: { ...metadata, sha256: "0".repeat(64) },
        fetchImpl,
        onProgress() {},
      }),
      /SHA-256/,
    );
    assert.deepEqual(await fs.readdir(dir), []);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
test("network and HTTP errors leave no partial runtime", async () => {
  const dir = await makeDir();
  try {
    for (const fetchImpl of [
      async () => new Response("unavailable", { status: 503 }),
      async () => {
        throw new Error("TLS unavailable");
      },
    ]) {
      await assert.rejects(
        downloadVerified(path.join(dir, "runtime.zip"), {
          fetchImpl,
          onProgress() {},
        }),
      );
      assert.deepEqual(await fs.readdir(dir), []);
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
test("rejects wrong OS, incomplete payload, invalid manifest paths and non-x64 PE", async () => {
  await assert.rejects(build({ platform: "linux" }), /Windows/);
  const dir = await makeDir();
  try {
    await assert.rejects(verifyPayload(dir, {}), /Falta/);
    await assert.rejects(
      verifyPayload(dir, { "../secret": "0".repeat(64) }),
      /no valido/,
    );
    const exe = path.join(dir, "app.exe");
    await fs.writeFile(exe, pe());
    await verifyPE(exe);
    const wrong = pe();
    wrong.writeUInt16LE(0x14c, 132);
    await fs.writeFile(exe, wrong);
    await assert.rejects(verifyPE(exe), /x64/);
    await fs.writeFile(exe, Buffer.alloc(64));
    await assert.rejects(verifyPE(exe), /ejecutable/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
async function payload(dir) {
  const manifest = {};
  for (const name of required) {
    const file = path.join(dir, "aplicacion", name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, "fixture " + name);
    manifest[name] = hash("fixture " + name);
  }
  await fs.mkdir(path.join(dir, "herramientas"));
  await fs.writeFile(
    path.join(dir, "herramientas", "archivos.json"),
    JSON.stringify(manifest),
  );
  await fs.writeFile(path.join(dir, "LEEME-PROGRAMA.txt"), "instructions");
}
test("assembles an independent application, preserves existing output and creates portable ZIP", async () => {
  const dir = await makeDir();
  try {
    await payload(dir);
    await fs.mkdir(path.join(dir, "FunkLab"));
    await fs.writeFile(
      path.join(dir, "FunkLab", "user-project.funklab"),
      "keep",
    );
    const runtimeData = Buffer.from("verified archive"),
      runtimeInfo = {
        file: "runtime.zip",
        electronVersion: "test",
        sha256: hash(runtimeData),
      };
    const commands = [];
    const exec = async (command, args, options) => {
      commands.push(command);
      if (options.env.FUNKLAB_STAGING) {
        const stage = options.env.FUNKLAB_STAGING;
        await fs.writeFile(path.join(stage, "electron.exe"), pe());
        await fs.mkdir(path.join(stage, "resources"));
        await fs.writeFile(
          path.join(stage, "resources", "default_app.asar"),
          "remove",
        );
        await fs.mkdir(path.join(stage, "locales"));
        await fs.writeFile(path.join(stage, "LICENSE"), "license");
      }
      if (options.env.FUNKLAB_OUTPUT)
        await fs.writeFile(options.env.FUNKLAB_OUTPUT + ".zip", "zip fixture");
    };
    const output = await build({
      directory: dir,
      platform: "win32",
      arch: "x64",
      runtimeInfo,
      download: (target) => fs.writeFile(target, runtimeData),
      exec,
      log() {},
    });
    assert.equal(output, path.join(dir, "FunkLab-2"));
    await verifyPE(path.join(output, "FunkLab.exe"));
    assert.equal(
      await fs.readFile(
        path.join(output, "resources", "app", "main.cjs"),
        "utf8",
      ),
      "fixture main.cjs",
    );
    assert.equal(
      await fs.readFile(
        path.join(dir, "FunkLab", "user-project.funklab"),
        "utf8",
      ),
      "keep",
    );
    assert.ok(
      (await fs.readFile(output + ".zip.sha256", "utf8")).includes(
        hash("zip fixture"),
      ),
    );
    assert.deepEqual(commands, [
      "powershell.exe",
      "powershell.exe",
      "explorer.exe",
    ]);
    await assert.rejects(
      fs.access(path.join(output, "resources", "default_app.asar")),
    );
    assert.ok(
      !(await fs.readdir(dir)).some((name) =>
        name.startsWith(".funklab-build-"),
      ),
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
test("bad extracted runtime cannot produce FunkLab.exe; staging is cleaned", async () => {
  const dir = await makeDir();
  try {
    await payload(dir);
    const data = Buffer.from("archive");
    await assert.rejects(
      build({
        directory: dir,
        platform: "win32",
        arch: "x64",
        runtimeInfo: { file: "runtime.zip", sha256: hash(data) },
        download: (file) => fs.writeFile(file, data),
        exec: async () => {},
        log() {},
      }),
    );
    assert.ok(
      !(await fs.readdir(dir)).some(
        (name) => name === "FunkLab" || name.startsWith(".funklab-build-"),
      ),
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

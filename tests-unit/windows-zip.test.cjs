const { test } = require("node:test");
const assert = require("node:assert/strict");
const JSZip = require("jszip");

test("Windows generator ZIP uses classic 2.0 DOS headers, no split/ZIP64/encryption, and correct CRCs", async () => {
  const { createWindowsZip } = await import("../scripts/lib/windows-zip.mjs");
  const zip = new JSZip();
  zip.file("CREAR-FUNKLAB.cmd", "@echo off\r\n");
  zip.file("herramientas/node.exe", Buffer.from("MZ fixture"));
  zip.file("aplicacion/web/empty.txt", "");
  zip.file(
    "aplicacion/web/src/example.js",
    "function editor(){}\n".repeat(1000),
  );
  const data = await createWindowsZip(zip);
  const end = data.length - 22;
  assert.equal(data.readUInt32LE(end), 0x06054b50);
  assert.equal(data.readUInt16LE(end + 4), 0);
  assert.equal(data.readUInt16LE(end + 6), 0);
  let offset = data.readUInt32LE(end + 16);
  for (let i = 0; i < data.readUInt16LE(end + 10); i++) {
    assert.equal(data.readUInt32LE(offset), 0x02014b50);
    assert.equal(data.readUInt16LE(offset + 4), 20);
    assert.equal(data.readUInt16LE(offset + 6), 20);
    assert.equal(data.readUInt16LE(offset + 8) & 9, 0);
    assert.ok([0, 8].includes(data.readUInt16LE(offset + 10)));
    const local = data.readUInt32LE(offset + 42);
    assert.equal(data.readUInt16LE(local + 4), 20);
    offset +=
      46 +
      data.readUInt16LE(offset + 28) +
      data.readUInt16LE(offset + 30) +
      data.readUInt16LE(offset + 32);
  }
  assert.equal(offset, end);
  const result = await JSZip.loadAsync(data, { checkCRC32: true });
  assert.equal(
    await result.file("CREAR-FUNKLAB.cmd").async("string"),
    "@echo off\r\n",
  );
  assert.equal(
    await result.file("aplicacion/web/src/example.js").async("string"),
    "function editor(){}\n".repeat(1000),
  );
});
test("empty classic ZIP remains readable", async () => {
  const { createWindowsZip } = await import("../scripts/lib/windows-zip.mjs");
  const data = await createWindowsZip(new JSZip());
  assert.equal(data.length, 22);
  assert.equal(data.readUInt16LE(10), 0);
});

import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { editorReady, notesView, decodeProject } from "./project-helpers.js";

async function open(page, entry = "/") {
  await page.goto(entry === "/" ? "/" : pathToFileURL(resolve(entry)).href);
  await page.locator("[data-workspace-tab=notes]").click();
  await editorReady(page);
  const h = page.locator("funk-editor[data-editor=notes]");
  await expect(h.locator("#btnZip")).toBeEnabled();
  return h;
}
async function download(page, button) {
  const event = page.waitForEvent("download");
  await button.click();
  const d = await event;
  return { name: d.suggestedFilename(), bytes: await readFile(await d.path()) };
}
async function colors(h, lane, values) {
  const menu = h.locator(".lanehead .palette-menu").nth(lane);
  await menu.locator("summary").click();
  for (let i = 0; i < values.length; i++)
    await menu.locator("input[type=color]").nth(i).fill(values[i]);
  await menu.locator("summary").click();
}
function zipEntries(bytes) {
  const files = new Map();
  let offset = 0;
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    expect(bytes.readUInt16LE(offset + 8)).toBe(0); // Existing ZIP STORE writer.
    const size = bytes.readUInt32LE(offset + 18),
      nameLen = bytes.readUInt16LE(offset + 26),
      extra = bytes.readUInt16LE(offset + 28);
    const name = bytes.subarray(offset + 30, offset + 30 + nameLen).toString(),
      start = offset + 30 + nameLen + extra;
    files.set(name, bytes.subarray(start, start + size));
    offset = start + size;
  }
  return files;
}
for (const [entry, width] of [
  ["/", 1440],
  ["index.html", 375],
  ["dist/index.html", 1440],
])
  test(`exports the chosen splash RGB in real Lua via ${entry} at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width < 761 ? 667 : 900 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const h = await open(page, entry);
    await h.locator("#skinName").fill("Mi Splash Azul");
    await notesView(h, "splash");
    await colors(h, 0, ["#123456", "#abcdef", "#010203"]);
    await notesView(h, "pixelSplash");
    await colors(h, 3, ["#654321", "#fedcba", "#030201"]);
    await h.locator(".matrix-settings summary").click();
    await expect(h.locator("#btnLua")).toBeInViewport();
    const lua = await download(page, h.locator("#btnLua"));
    expect(lua.name).toBe("NOTE_assets-mi-splash-azul-rgb.lua");
    const script = lua.bytes.toString();
    expect(script).toContain("{0xFF123456, 0xFFABCDEF, 0xFF010203}");
    expect(script).toContain("{0xFF654321, 0xFFFEDCBA, 0xFF030201}");
    expect(script).toContain("local normalSplashRGB = true");
    expect(script).toContain("local pixelSplashRGB = true");
    expect(script).toContain("noteSplashData.r");
    expect(script).toContain("onSpawnNote");
    await h.locator(".matrix-settings summary").click();
    await notesView(h, "atlas");
    await expect(h.locator("#btnAtlasLua")).toBeInViewport();
    const atlasLua = await download(page, h.locator("#btnAtlasLua"));
    expect(atlasLua.bytes.equals(lua.bytes)).toBe(true);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
test("Lua in ZIP is explicit, contains the exact direct download and preserves existing assets", async ({
  page,
}) => {
  const h = await open(page);
  await notesView(h, "atlas");
  await expect(h.locator("#includePsychLua")).not.toBeChecked();
  const original = zipEntries(
    (await download(page, h.locator("#btnZip"))).bytes,
  );
  expect([...original.keys()].some((k) => k.endsWith(".lua"))).toBe(false);
  await h.locator("#includePsychLua").check();
  const files = zipEntries((await download(page, h.locator("#btnZip"))).bytes);
  const lua = await download(page, h.locator("#btnAtlasLua"));
  expect(files.get("scripts/" + lua.name).equals(lua.bytes)).toBe(true);
  expect(files.size).toBe(original.size + 1);
  for (const [name, bytes] of original)
    if (name !== "LEEME.txt")
      expect(files.get(name).equals(bytes), name).toBe(true);
  const guide = files.get("LEEME.txt").toString();
  expect(guide).toContain("mods/TU_MOD/data/NOMBRE-CANCION/");
  expect(guide).toContain("0.6.x (HSV)");
  expect(guide).toContain("Disable Note RGB");
  await h.locator("#includePsychLua").uncheck();
  expect(
    [
      ...zipEntries((await download(page, h.locator("#btnZip"))).bytes).keys(),
    ].some((k) => k.endsWith(".lua")),
  ).toBe(false);
});
test("Normal/overridden splash exports are marked baked, with no double tint from Lua", async ({
  page,
}) => {
  const h = await open(page);
  await notesView(h, "splash");
  await h.locator("#inspectorControls .mode select").selectOption("normal");
  await notesView(h, "atlas");
  let result = await download(page, h.locator("#btnAtlasLua"));
  expect(result.bytes.toString()).toContain("local normalSplashRGB = false");
  expect(result.bytes.toString()).toContain("local pixelSplashRGB = true");
  await h.locator("#includePsychLua").check();
  let files = zipEntries((await download(page, h.locator("#btnZip"))).bytes);
  expect(
    JSON.parse(files.get("images/noteSplashes/noteSplashes-mi-skin.json"))
      .allowRGB,
  ).toBe(false);
  await notesView(h, "pixelSplash");
  const chooser = page.waitForEvent("filechooser");
  await h.locator("#replaceSplashFrame").click();
  await (await chooser).setFiles("public/fnf/bf.png");
  await expect(h.locator("#inspectorControls .reset")).toBeEnabled();
  await notesView(h, "atlas");
  result = await download(page, h.locator("#btnAtlasLua"));
  expect(result.bytes.toString()).toContain("local pixelSplashRGB = false");
});
test("saved/reopened .funklab projects retain palettes, mode masks and the ZIP choice", async ({
  page,
}) => {
  const h = await open(page);
  await colors(h, 1, ["#445566", "#778899", "#112233"]);
  await h.locator("#inspectorControls .mode select").selectOption("normal");
  await notesView(h, "atlas");
  await h.locator("#includePsychLua").check();
  const before = await download(page, h.locator("#btnAtlasLua"));
  const project = await download(page, h.locator("[data-project-save]"));
  expect(decodeProject(project.bytes.toString()).ui.includePsychLua).toBe(true);
  await h.locator("#includePsychLua").uncheck();
  await notesView(h, "edit");
  await colors(h, 1, ["#ffffff"]);
  page.once("dialog", (d) => d.accept());
  await h
    .locator("[data-project-input]")
    .setInputFiles({
      name: "colors.funklab",
      mimeType: "application/x-funklab",
      buffer: project.bytes,
    });
  await expect(h.locator(".funklab-project-controls span")).toHaveText(
    "Proyecto restaurado",
  );
  await notesView(h, "atlas");
  await expect(h.locator("#includePsychLua")).toBeChecked();
  const after = await download(page, h.locator("#btnAtlasLua"));
  expect(after.bytes.equals(before.bytes)).toBe(true);
});

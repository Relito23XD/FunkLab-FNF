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
  expect(guide).toContain("Psych antiguo/HSV");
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
  await h.locator("[data-project-input]").setInputFiles({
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

for (const [entry, width] of [
  ["/", 1440],
  ["index.html", 375],
  ["dist/index.html", 375],
])
  test(`compatible ZIP keeps the exact preview RGB in PNGs and ships a loader: ${entry}, ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width < 761 ? 667 : 900 });
    test.setTimeout(90000);
    const h = await open(page, entry);
    await colors(h, 0, ["#123456", "#abcdef", "#010203"]);
    await notesView(h, "pixelNote");
    await colors(h, 0, ["#654321", "#fedcba", "#030201"]);
    await notesView(h, "atlas");
    await expect(h.locator("#btnAtlasCompat")).toBeEnabled();
    await expect(h.locator("#btnAtlasCompat")).toBeInViewport();
    const native = zipEntries(
      (await download(page, h.locator("#btnZip"))).bytes,
    );
    const result = await download(page, h.locator("#btnAtlasCompat")),
      files = zipEntries(result.bytes);
    expect(result.name).toBe("NOTE_assets-mi-skin-compatible.zip");
    const noteBase = "NOTE_assets-mi-skin-colors",
      splashBase = "noteSplashes-mi-skin-colors";
    for (const path of [
      `images/noteSkins/${noteBase}.png`,
      `images/noteSkins/${noteBase}.xml`,
      `images/pixelUI/noteSkins/${noteBase}.png`,
      `images/pixelUI/noteSkins/${noteBase}ENDS.png`,
      `images/noteSplashes/${splashBase}.png`,
      `images/noteSplashes/${splashBase}.xml`,
      `images/noteSplashes/${splashBase}.json`,
      "scripts/NOTE_assets-mi-skin-colors.lua",
    ])
      expect(files.has(path), path).toBe(true);
    const lua = files.get("scripts/NOTE_assets-mi-skin-colors.lua").toString();
    expect(lua).toContain("local noteTexture = 'noteSkins/" + noteBase + "'");
    expect(lua).toContain("'PlayState'");
    expect(lua).toContain("'states.PlayState'");
    expect(lua).toContain("noteSplashHue");
    expect(lua).toContain("noteSplashData.useRGBShader");
    expect(lua).not.toContain("string.match(v");
    expect(
      JSON.parse(files.get(`images/noteSplashes/${splashBase}.json`)).allowRGB,
    ).toBe(false);
    expect(
      JSON.parse(
        files.get("images/noteSplashes/noteSplashes-mi-skin-pixel-colors.json"),
      ).allowPixel,
    ).toBe(false);
    expect(files.get("LEEME-COMPATIBLE.txt").toString()).toContain("sin Lua");
    // Compare opaque pixels against the actual three-channel RGB calculation,
    // not just an exported palette table. Static arrows stay exactly unchanged.
    for (const [kind, oldBase, newBase, prefix, palette] of [
      [
        "noteSkins",
        "NOTE_assets-mi-skin",
        noteBase,
        "purple0000",
        ["#123456", "#abcdef", "#010203"],
      ],
      [
        "noteSplashes",
        "noteSplashes-mi-skin",
        splashBase,
        "note splash purple 1",
        ["#123456", "#abcdef", "#010203"],
      ],
      [
        "pixelUI/noteSkins",
        "NOTE_assets-mi-skin",
        noteBase,
        "pixel-note",
        ["#654321", "#fedcba", "#030201"],
      ],
    ]) {
      const stats = await page.evaluate(
        async ({ before, after, xml, prefix, palette }) => {
          const decode = async (a) => {
            const img = await createImageBitmap(
              new Blob([new Uint8Array(a)], { type: "image/png" }),
            );
            const c = document.createElement("canvas");
            c.width = img.width;
            c.height = img.height;
            c.getContext("2d").drawImage(img, 0, 0);
            img.close();
            return c.getContext("2d").getImageData(0, 0, c.width, c.height);
          };
          const a = await decode(before),
            b = await decode(after),
            doc = new DOMParser().parseFromString(xml, "application/xml");
          const frame = xml
            ? [...doc.querySelectorAll("SubTexture")].find((n) =>
                n.getAttribute("name").startsWith(prefix),
              )
            : {
                getAttribute: (name) =>
                  ({
                    x: 0,
                    y: a.height / 5,
                    width: a.width / 4,
                    height: a.height / 5,
                  })[name],
              };
          if (!frame) throw Error("Missing frame " + prefix);
          const pal = palette.map((v) =>
              [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)),
            ),
            clamp = new Uint8ClampedArray(3);
          let checked = 0,
            mismatches = 0;
          for (
            let y = +frame.getAttribute("y");
            y < +frame.getAttribute("y") + +frame.getAttribute("height");
            y++
          )
            for (
              let x = +frame.getAttribute("x");
              x < +frame.getAttribute("x") + +frame.getAttribute("width");
              x++
            ) {
              const i = (y * a.width + x) * 4;
              if (a.data[i + 3] !== 255) continue;
              for (let k = 0; k < 3; k++)
                clamp[k] = Math.min(
                  255,
                  (a.data[i] * pal[0][k] +
                    a.data[i + 1] * pal[1][k] +
                    a.data[i + 2] * pal[2][k]) /
                    255,
                );
              checked++;
              if ([0, 1, 2].some((k) => b.data[i + k] !== clamp[k]))
                mismatches++;
            }
          let staticDifferences = 0;
          const still = [...doc.querySelectorAll("SubTexture")].find(
            (n) => n.getAttribute("name") === "arrowLEFT0000",
          );
          if (still)
            for (
              let y = +still.getAttribute("y");
              y < +still.getAttribute("y") + +still.getAttribute("height");
              y++
            )
              for (
                let x = +still.getAttribute("x");
                x < +still.getAttribute("x") + +still.getAttribute("width");
                x++
              ) {
                const i = (y * a.width + x) * 4;
                if ([0, 1, 2, 3].some((k) => a.data[i + k] !== b.data[i + k]))
                  staticDifferences++;
              }
          return { checked, mismatches, staticDifferences };
        },
        {
          before: [...native.get(`images/${kind}/${oldBase}.png`)],
          after: [...files.get(`images/${kind}/${newBase}.png`)],
          xml: files.get(`images/${kind}/${newBase}.xml`)?.toString() || null,
          prefix,
          palette,
        },
      );
      expect(stats.checked).toBeGreaterThan(
        kind.startsWith("pixelUI/") ? 5 : 20,
      );
      expect(stats.mismatches).toBe(0);
      expect(stats.staticDifferences).toBe(0);
    }
    // Baking must not replace the editor's raw channel atlases or current views.
    const nativeAgain = zipEntries(
      (await download(page, h.locator("#btnZip"))).bytes,
    );
    for (const [name, bytes] of native)
      expect(nativeAgain.get(name).equals(bytes), name).toBe(true);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
  });

for (const size of [
  { width: 375, height: 667 },
  { width: 844, height: 390 },
])
  test(`both color exports remain reachable in matrix settings at ${size.width}x${size.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const h = await open(page);
    await h.locator(".matrix-settings summary").click();
    for (const id of ["btnLua", "btnCompat"]) {
      const button = h.locator("#" + id),
        r = await button.boundingBox();
      await expect(button).toBeEnabled();
      await expect(button).toBeInViewport();
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y + r.height).toBeLessThanOrEqual(size.height);
    }
  });

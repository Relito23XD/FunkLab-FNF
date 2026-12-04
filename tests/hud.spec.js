import { decodeProject, completeView } from "./project-helpers.js";
import { test, expect } from "@playwright/test";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createProject, defaultShader } from "../src/hud/model.js";
test.setTimeout(60000);
async function open(page, url = "/") {
  await page.goto(url);
  await page.locator("[data-workspace-tab=hud]").click();
  const h = page.locator("funk-editor[data-editor=hud]");
  await expect(h.locator(".hud-app")).toBeVisible();
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  await completeView(page);
  return h;
}
async function set(h, key, value) {
  const input = h.locator(`[data-prop="${key}"]`);
  await input.fill(String(value));
  await input.press("Tab");
}
async function save(page, h) {
  const waiting = page.waitForEvent("download");
  await h.locator("[data-action=save]").click();
  const d = await waiting;
  expect(d.suggestedFilename()).toMatch(/\.funklab$/);
  return decodeProject(await readFile(await d.path(), "utf8"));
}
async function image(page, h) {
  const base64 = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 32;
    const x = c.getContext("2d");
    x.fillStyle = "#ff0000";
    x.fillRect(0, 0, 32, 32);
    x.fillStyle = "#00ff00";
    x.fillRect(32, 0, 32, 32);
    return c.toDataURL().split(",")[1];
  });
  await h.locator(".hud-image-input").setInputFiles({
    name: "two-frames.png",
    mimeType: "image/png",
    buffer: Buffer.from(base64, "base64"),
  });
  await expect(h.locator(".hud-properties h2")).toHaveText("two-frames.png");
  return base64;
}
async function shader(h, action = "shader-item", source = defaultShader) {
  await h.locator(`[data-action="${action}"]`).click();
  await expect(h.locator(".cm-editor")).toBeVisible();
  if (source !== defaultShader) {
    const content = h.locator(".cm-content");
    await content.fill(source);
  }
  await h.locator("[data-action=apply-code]").click();
  await expect(h.locator("dialog")).not.toBeVisible();
}
test("HUD is lazy, native, searchable and keeps its session across tabs", async ({
  page,
}) => {
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("/");
  expect(requests.some((u) => u.endsWith("/hud.js"))).toBe(false);
  await expect(page.locator(".tool-card")).toHaveCount(5);
  await page.locator("#open-search").click();
  await page.locator("#search-input").fill("HUD");
  await page.locator("[data-search-open=hud]").click();
  const h = page.locator("funk-editor[data-editor=hud]");
  await expect(h.locator("canvas")).toBeVisible();
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  await set(h, "x", 120);
  await page.locator("[data-workspace-tab=home]").click();
  await page.locator("[data-workspace-tab=hud]").click();
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  await expect(h.locator("[data-prop=x]")).toHaveValue("120");
  expect(requests.filter((u) => u.endsWith("/hud.js")).length).toBe(1);
  await expect(page.locator("iframe")).toHaveCount(0);
});
test("individual receptors, full lines, bar dimensions and icon positions persist with undo/redo", async ({
  page,
}) => {
  const h = await open(page);
  await set(h, "x", 88);
  await h.locator("[data-action=bf]").click();
  await set(h, "y", 500);
  await set(h, "w", 84);
  await h.locator("[data-select=healthBar]").click();
  await set(h, "w", 450);
  await set(h, "h", 28);
  await h.locator("[data-select=iconP1]").click();
  await set(h, "x", 920);
  await h.locator("[data-action=undo]").click();
  await expect(h.locator("[data-prop=x]")).toHaveValue("565");
  await h.locator("[data-action=redo]").click();
  await expect(h.locator("[data-prop=x]")).toHaveValue("920");
  const p = await save(page, h);
  expect(p.items[0].x).toBe(88);
  expect(p.items[1].x).toBe(154);
  for (const i of p.items.filter((i) => i.type === "note" && i.lane >= 4)) {
    expect(i.y).toBe(500);
    expect(i.w).toBe(84);
  }
  expect(p.items.find((i) => i.id === "healthBar")).toMatchObject({
    w: 450,
    h: 28,
  });
  expect(p.items.find((i) => i.id === "iconP1").x).toBe(920);
});
test("canvas drag, keyboard nudging and resize handle update logical coordinates", async ({
  page,
}) => {
  const h = await open(page);
  const c = h.locator("canvas"),
    box = await c.boundingBox();
  const scale = box.width / 1280;
  await page.mouse.move(box.x + 90 * scale, box.y + 100 * scale);
  await page.mouse.down();
  await page.mouse.move(box.x + 170 * scale, box.y + 140 * scale);
  await page.mouse.up();
  await expect(h.locator("[data-prop=x]")).toHaveValue("122");
  await expect(h.locator("[data-prop=y]")).toHaveValue("90");
  await c.press("Shift+ArrowRight");
  await expect(h.locator("[data-prop=x]")).toHaveValue("132");
  await page.mouse.move(box.x + 244 * scale, box.y + 202 * scale);
  await page.mouse.down();
  await page.mouse.move(box.x + 276 * scale, box.y + 234 * scale);
  await page.mouse.up();
  expect(Number(await h.locator("[data-prop=w]").inputValue())).toBeGreaterThan(
    112,
  );
});
test("images support sheets, motion, layer ordering, duplicate and delete without affecting native HUD", async ({
  page,
}) => {
  const h = await open(page);
  await image(page, h);
  await set(h, "columns", 2);
  await set(h, "frames", 2);
  await set(h, "fps", 12);
  await h.locator("[data-prop=motion]").selectOption("bob");
  await set(h, "amplitude", 35);
  await set(h, "speed", 2);
  await h.locator("[data-action=duplicate]").click();
  await h.locator("[data-action=back]").click();
  let p = await save(page, h);
  let imgs = p.items.filter((i) => i.type === "image");
  expect(imgs).toHaveLength(2);
  expect(imgs[0].name).toContain("copia");
  expect(imgs[0]).toMatchObject({
    columns: 2,
    frames: 2,
    fps: 12,
    motion: "bob",
    amplitude: 35,
    speed: 2,
  });
  await h.locator("[data-action=delete]").click();
  p = await save(page, h);
  expect(p.items.filter((i) => i.type === "image")).toHaveLength(1);
  expect(p.items.filter((i) => i.type === "note")).toHaveLength(8);
});
test("playback animates image frames and relative movement, and pauses on leaving the tab", async ({
  page,
}) => {
  const h = await open(page);
  await image(page, h);
  await set(h, "columns", 2);
  await set(h, "frames", 2);
  await set(h, "fps", 4);
  await h.locator("[data-prop=motion]").selectOption("bob");
  const c = h.locator("canvas");
  await h.locator("[data-action=play]").click();
  const before = await c.evaluate((c) => c.toDataURL());
  await expect.poll(() => c.evaluate((c) => c.toDataURL())).not.toBe(before);
  await page.locator("[data-workspace-tab=home]").click();
  await page.locator("[data-workspace-tab=hud]").click();
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  await expect(h.locator("[data-action=play]")).toHaveText("▶ Probar");
});
test("GLSL compiles for receptor, notes, image and camera; invalid drafts do not overwrite saved code", async ({
  page,
}) => {
  const h = await open(page);
  await shader(h);
  await shader(h, "shader-notes");
  await shader(h, "shader-hud");
  await image(page, h);
  await shader(h);
  const p = await save(page, h);
  expect(p.hudShader).toBe(defaultShader);
  expect(p.notesShader).toBe(defaultShader);
  expect(p.items[0].shader).toBe(defaultShader);
  expect(p.items.at(-1).shader).toBe(defaultShader);
  await h.locator("[data-action=shader-item]").click();
  await h.locator(".cm-content").fill("not valid glsl");
  await h.locator("[data-action=apply-code]").click();
  await expect(h.locator(".hud-code-error")).not.toBeEmpty();
  await expect(h.locator("dialog")).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await h.locator("[data-action=close-dialog]").click();
  expect((await save(page, h)).items.at(-1).shader).toBe(defaultShader);
});
test("ZIP contains real PNG sheet, exact shader sources, project and runnable Lua structure", async ({
  page,
}) => {
  const h = await open(page);
  await image(page, h);
  await set(h, "columns", 2);
  await set(h, "frames", 2);
  await shader(h);
  await shader(h, "shader-hud");
  const p = await save(page, h),
    id = p.items.at(-1).id;
  const waiting = page.waitForEvent("download");
  await h.locator("[data-action=zip]").click();
  const d = await waiting;
  const zip = await JSZip.loadAsync(await readFile(await d.path()));
  expect(
    decodeProject(await zip.file("funklab-hud.funklab").async("string")),
  ).toEqual(p);
  expect(await zip.file(`shaders/flhud_${id}.frag`).async("string")).toBe(
    defaultShader,
  );
  expect(await zip.file("shaders/flhud_camera.frag").async("string")).toBe(
    defaultShader,
  );
  const png = await zip.file(`images/funklabHud/${id}.png`).async("nodebuffer");
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect(png.readUInt32BE(16)).toBe(64);
  const lua = await zip.file("scripts/funklab-hud.lua").async("string");
  expect(lua).toContain(`loadGraphic("${id}", "funklabHud/${id}", 32, 32)`);
  expect(lua).toContain("function onUpdatePost");
  expect(lua).toContain("function onSpawnNote");
  expect(lua).toContain("game.camHUD.setFilters");
});
test("saved project reloads exactly; invalid input cannot replace the current layout", async ({
  page,
}) => {
  const h = await open(page);
  await image(page, h);
  await set(h, "x", 800);
  const p = await save(page, h);
  await set(h, "x", 900);
  page.once("dialog", (d) => d.accept());
  await h.locator(".hud-project-input").setInputFiles({
    name: "project.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(p)),
  });
  await expect(h.locator(".hud-status")).toHaveText("Proyecto abierto.");
  expect(await save(page, h)).toEqual(p);
  await h.locator(".hud-project-input").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"format":"other"}'),
  });
  await expect(h.locator(".hud-status")).toContainText("No se pudo abrir");
  expect(await save(page, h)).toEqual(p);
});
for (const viewport of [
  { width: 390, height: 844 },
  { width: 375, height: 667 },
]) {
  test(`touch panels, image properties, GLSL dialog and home fit ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollHeight <= innerHeight &&
          document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const last = await page.locator(".tool-card").last().boundingBox();
    expect(last.y + last.height).toBeLessThan(viewport.height);
    const h = await open(page);
    await h.locator("[data-action=panel-layers]").click();
    await h.locator("[data-select=iconP1]").click();
    await h.locator("[data-action=panel-properties]").click();
    await set(h, "x", 800);
    await h.locator("[data-action=shader-item]").click();
    await expect(h.locator(".cm-editor")).toBeVisible();
    let box = await h.locator("dialog").boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    await h.locator("[data-action=apply-code]").click();
    await h.locator("[data-action=panel-canvas]").click();
    box = await h.locator("canvas").boundingBox();
    expect(box.width / box.height).toBeCloseTo(16 / 9, 1);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
  });
}
for (const file of ["index.html", "dist/index.html"]) {
  test(`HUD project and Lua work offline from ${file}`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const h = await open(page, pathToFileURL(resolve(file)).href);
    await set(h, "x", 210);
    await h.locator("[data-action=lua]").click();
    await expect(h.locator(".cm-content")).toContainText("x=210");
    await h.locator("[data-action=download-lua]").click();
    await h.locator("[data-action=close-dialog]").click();
    expect((await save(page, h)).items[0].x).toBe(210);
    expect(errors).toEqual([]);
  });
}

test.describe("HUD on an Android-sized touch device", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  test("touch drag uses logical coordinates and internal panels remain reachable", async ({
    page,
    context,
  }) => {
    const h = await open(page),
      canvas = h.locator("canvas"),
      box = await canvas.boundingBox(),
      s = box.width / 1280;
    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: box.x + 90 * s, y: box.y + 100 * s }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: box.x + 170 * s, y: box.y + 140 * s }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await h.locator("[data-action=panel-properties]").tap();
    await expect(h.locator("[data-prop=x]")).toHaveValue("122");
    await expect(h.locator("[data-prop=y]")).toHaveValue("90");
    await h.locator("[data-prop=downscroll]").check();
    const p = await save(page, h);
    expect(p.items[0].downscroll).toBe(true);
    expect(p.items[1].downscroll).toBe(false);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
  });
});

test("HUD engine failure offers a working retry without a stuck loading overlay", async ({
  page,
}) => {
  await page.route("**/src/editors/hud.js", (route) => route.abort());
  await page.goto("/");
  await page.locator("[data-workspace-tab=hud]").click();
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  const h = page.locator("funk-editor[data-editor=hud]");
  await expect(h.getByText("No se pudo iniciar el editor.")).toBeVisible();
  await page.unroute("**/src/editors/hud.js");
  await h.getByRole("button", { name: "Reintentar" }).click();
  await expect(h.locator("canvas")).toBeVisible();
  await expect.poll(() => h.evaluate((e) => e.ready)).toBe(true);
});

test("HUD still edits and exports shaders when WebGL is unavailable, only after explicit opt-out of validation", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind === "webgl" ? null : original.call(this, kind, ...args);
    };
  });
  const h = await open(page);
  await h.locator("[data-action=shader-item]").click();
  await expect(h.locator(".cm-editor")).toBeVisible();
  await h.locator("[data-action=apply-code]").click();
  await expect(h.locator(".hud-code-error")).toContainText(
    "WebGL no disponible",
  );
  await h.locator(".hud-skip-validation").check();
  await h.locator("[data-action=apply-code]").click();
  await expect(h.locator("dialog")).not.toBeVisible();
  expect((await save(page, h)).items[0].shader).toBe(defaultShader);
  await expect(h.locator('[data-action="diagnostics"]')).toContainText(
    "Efectos sin vista previa",
  );
  await h.locator('[data-action="diagnostics"]').click();
  await expect(h.locator(".hud-diagnostics-text")).toContainText(
    "WebGL no disponible",
  );
});

test("HUD layout presets, downscroll, middle and opponent visibility persist and undo correctly", async ({
  page,
}) => {
  const h = await open(page);
  await h.locator("[data-preset]").selectOption("middle-down");
  let p = await save(page, h);
  expect(p.options).toMatchObject({ downscroll: true, middlescroll: true });
  expect(p.items.find((i) => i.id === "note4")).toMatchObject({
    x: 412,
    y: 570,
    downscroll: true,
  });
  await h.locator("[data-setting=hideOpponent]").check();
  p = await save(page, h);
  expect(
    p.items
      .filter((i) => i.type === "note" && i.lane < 4)
      .every((i) => !i.visible),
  ).toBe(true);
  await h.locator("[data-action=undo]").click();
  p = await save(page, h);
  expect(p.options.hideOpponent).toBe(false);
  expect(p.items[0].visible).toBe(true);
  await h.locator("[data-preset]").selectOption("normal");
  p = await save(page, h);
  expect(p.items.find((i) => i.id === "note4")).toMatchObject({
    x: 682,
    y: 50,
    downscroll: false,
  });
});
test("note-line resets preserve own code, full HUD reset removes images and remains undoable", async ({
  page,
}) => {
  const h = await open(page);
  await set(h, "x", 200);
  await shader(h);
  await h.locator("[data-action=reset-line]").click();
  let p = await save(page, h);
  expect(p.items[0].x).toBe(42);
  expect(p.items[0].shader).toBe(defaultShader);
  await image(page, h);
  page.once("dialog", (d) => d.accept());
  await h.locator("[data-action=reset-hud]").click();
  p = await save(page, h);
  expect(p.items.filter((i) => i.type === "image")).toHaveLength(0);
  expect(p.items[0].shader).toBe("");
  await h.locator("[data-action=undo]").click();
  p = await save(page, h);
  expect(p.items.filter((i) => i.type === "image")).toHaveLength(1);
  expect(p.items[0].shader).toBe(defaultShader);
});
test("preview settings include normal/random notes; changing options enables undo", async ({
  page,
}) => {
  const h = await open(page);
  await h.locator("[data-option=pattern]").selectOption("random");
  await expect(h.locator("[data-action=undo]")).toBeEnabled();
  let p = await save(page, h);
  expect(p.options.previewPattern).toBe("random");
  await h.locator("[data-action=undo]").click();
  p = await save(page, h);
  expect(p.options.previewPattern).toBe("sequence");
  await h.locator("[data-action=play]").click();
  const initial = await h.locator("canvas").evaluate((c) => c.toDataURL());
  await expect
    .poll(() => h.locator("canvas").evaluate((c) => c.toDataURL()))
    .not.toBe(initial);
  await h.locator("[data-action=play]").click();
});
test("own Lua is stored per note, image and HUD without running it in the browser", async ({
  page,
}) => {
  const h = await open(page),
    noteLua = "function onUpdate(dt) element.x = element.x + dt end";
  for (const [action, code] of [
    ["lua-item", noteLua],
    ["lua-hud", "function onBeatHit() elements.note0.alpha = 0.5 end"],
  ]) {
    await h.locator(`[data-action=${action}]`).click();
    await expect(h.locator(".cm-editor")).toBeVisible();
    await h.locator(".cm-content").click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.insertText(code);
    await h.locator("[data-action=apply-code]").click();
    await expect(h.locator("dialog")).not.toBeVisible();
  }
  await image(page, h);
  await h.locator("[data-action=lua-item]").click();
  await h
    .locator(".cm-content")
    .fill("function onCreatePost() element.y = 300 end");
  await h.locator("[data-action=apply-code]").click();
  const p = await save(page, h);
  expect(p.items[0].lua.trimEnd()).toBe(noteLua);
  expect(p.items[0].x).toBe(42);
  expect(p.items.at(-1).lua).toContain("element.y = 300");
  expect(p.hudLua).toContain("onBeatHit");
  await h.locator("[data-action=lua]").click();
  const event = page.waitForEvent("download");
  await h.locator("[data-action=download-lua]").click();
  const source = await readFile(await (await event).path(), "utf8");
  expect(source).toContain("installUserLua");
  expect(source).toContain(noteLua);
});
test("image layers interleave with native HUD layers and may render behind notes", async ({
  page,
}) => {
  const h = await open(page);
  await image(page, h);
  const id = (await save(page, h)).items.at(-1).id;
  await h.locator("[data-action=back]").click();
  let p = await save(page, h);
  expect(p.items.at(-2).id).toBe(id);
  await h.locator("[data-prop=plane]").selectOption("back");
  p = await save(page, h);
  expect(p.items.find((i) => i.id === id).plane).toBe("back");
  await h.locator("[data-select=healthBar]").click();
  await expect(h.locator("[data-action=front]")).toBeEnabled();
  await h.locator("[data-action=front]").click();
  await h.locator("[data-action=lua]").click();
  const event = page.waitForEvent("download");
  await h.locator("[data-action=download-lua]").click();
  const source = await readFile(await (await event).path(), "utf8");
  expect(source).toContain("game.noteGroup");
  expect(source).toContain("game.uiGroup.remove");
});
test("icons can follow a resized life bar or be fixed by manual positioning", async ({
  page,
}) => {
  const h = await open(page);
  await h.locator("[data-select=healthBar]").click();
  await expect(h.locator("[data-setting=followIcons]")).toBeChecked();
  await set(h, "w", 800);
  await set(h, "h", 30);
  let p = await save(page, h);
  expect(p.options.followIcons).toBe(true);
  await h.locator("[data-select=iconP1]").click();
  await set(h, "x", 920);
  p = await save(page, h);
  expect(p.options.followIcons).toBe(false);
  expect(p.items.find((i) => i.id === "iconP1").x).toBe(920);
  await h.locator("[data-setting=followIcons]").check();
  p = await save(page, h);
  expect(p.options.followIcons).toBe(true);
  await h.locator("[data-action=undo]").click();
  p = await save(page, h);
  expect(p.options.followIcons).toBe(false);
});
for (const file of ["index.html", "dist/index.html"])
  test(`built-in HUD shaders are origin-clean on file protocol from ${file}`, async ({
    page,
  }) => {
    const h = await open(page, pathToFileURL(resolve(file)).href);
    await shader(h);
    await shader(h, "shader-hud");
    await h.locator("[data-action=play]").click();
    await expect(h.locator("[data-action=diagnostics]")).toContainText(
      "Sin incidencias",
    );
    await expect(h.locator(".hud-preview-errors")).toHaveCount(0);
  });

test("preview visibly changes health fill while notes run", async ({
  page,
}) => {
  const h = await open(page);
  const green = () =>
    h.locator("canvas").evaluate((c) => {
      const data = c.getContext("2d").getImageData(340, 650, 600, 1).data;
      let count = 0;
      for (let n = 0; n < data.length; n += 4)
        if (data[n] === 108 && data[n + 1] === 203 && data[n + 2] === 187)
          count++;
      return count;
    });
  const before = await green();
  await h.locator("[data-action=play]").click();
  await expect.poll(green).not.toBe(before);
  await h.locator("[data-action=play]").click();
  expect(await green()).toBe(before);
});

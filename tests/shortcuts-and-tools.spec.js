import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { decodeProject, notesView } from "./project-helpers.js";

test.setTimeout(60000);
async function open(page, key, entry = "/") {
  await page.goto(entry);
  await page.locator(`[data-workspace-tab=${key}]`).click();
  await page.waitForFunction(
    (k) => document.querySelector(`funk-editor[data-editor=${k}]`)?.ready,
    key,
  );
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  return page.locator(`funk-editor[data-editor=${key}]`);
}
async function unfocus(page, h) {
  await h.evaluate((h) => h.shadowRoot.activeElement?.blur());
  await page.locator("[data-workspace-tab].active").focus();
}
async function save(page, h) {
  await unfocus(page, h);
  const pending = page.waitForEvent("download");
  await page.keyboard.press("Control+s");
  const file = await pending;
  expect(file.suggestedFilename()).toMatch(/\.funklab$/);
  return decodeProject(await readFile(await file.path(), "utf8"));
}
async function chord(page, h, keys) {
  await unfocus(page, h);
  await page.keyboard.press(keys);
}

test("Sprites: imported frames support copy/cut/paste, duplicate, undo and both redo chords", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const h = await open(page, "sprites");
  await h.locator("#filePngs").setInputFiles("public/fnf/bf.png");
  await expect(h.locator("#grid .frame")).toHaveCount(1);
  await chord(page, h, "Control+a");
  await chord(page, h, "Control+c");
  await chord(page, h, "Control+v");
  await expect(h.locator("#grid .frame")).toHaveCount(2);
  await chord(page, h, "Control+z");
  await expect(h.locator("#grid .frame")).toHaveCount(1);
  await chord(page, h, "Control+Shift+z");
  await expect(h.locator("#grid .frame")).toHaveCount(2);
  await chord(page, h, "Control+x");
  await expect(h.locator("#grid .frame")).toHaveCount(1);
  await chord(page, h, "Control+v");
  await expect(h.locator("#grid .frame")).toHaveCount(2);
  await chord(page, h, "Control+d");
  await expect(h.locator("#grid .frame")).toHaveCount(3);
  await chord(page, h, "Control+z");
  await chord(page, h, "Control+y");
  await expect(h.locator("#grid .frame")).toHaveCount(3);
  const project = await save(page, h);
  expect(project.version).toBe(1);
  const chooser = page.waitForEvent("filechooser");
  await chord(page, h, "Control+o");
  expect(await chooser).toBeTruthy();
  // Inputs keep the browser clipboard/select-all, rather than selecting/deleting frames.
  await h.locator("#charName").focus();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("solo_texto");
  await page.keyboard.press("Control+x");
  await expect(h.locator("#grid .frame")).toHaveCount(3);
  expect(errors).toEqual([]);
});

test("Notes: piece clipboard and history preserve editable geometry and reset actions", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const h = await open(page, "notes");
  await notesView(h, "edit");
  await h.locator(".notes-state-button").first().click();
  await h.locator("#matrix .card:visible").last().click();
  let field = h.locator("#inspectorControls .w");
  await field.fill("123");
  await field.press("Tab");
  await chord(page, h, "Control+z");
  await expect(field).not.toHaveValue("123");
  await chord(page, h, "Control+y");
  await expect(field).toHaveValue("123");
  await chord(page, h, "Control+c");
  await h.locator("#matrix .card:visible").first().click();
  await chord(page, h, "Control+v");
  await expect(field).toHaveValue("123");
  await chord(page, h, "Control+x");
  await expect(field).not.toHaveValue("123");
  await chord(page, h, "Control+v");
  await expect(field).toHaveValue("123");
  await h.locator("#inspectorControls .reset").click();
  await expect(field).not.toHaveValue("123");
  await chord(page, h, "Control+z");
  await expect(field).toHaveValue("123");
  await chord(page, h, "Control+Shift+z");
  await expect(field).not.toHaveValue("123");
  expect((await save(page, h)).version).toBe(1);
  expect(errors).toEqual([]);
});

test("Characters: offset clipboard, cut and redo preserve animation data", async ({
  page,
}) => {
  const h = await open(page, "character");
  const original = await save(page, h);
  await h.locator("#animations .anim-row").first().focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  const changed = await save(page, h);
  expect(changed.data).not.toEqual(original.data);
  await chord(page, h, "Control+c");
  await chord(page, h, "Control+x");
  await chord(page, h, "Control+v");
  expect((await save(page, h)).data).toEqual(changed.data);
  await chord(page, h, "Control+z");
  await chord(page, h, "Control+Shift+z");
  expect((await save(page, h)).data).toEqual(changed.data);
  const count = changed.data.animations.length;
  await chord(page, h, "Control+d");
  expect((await save(page, h)).data.animations).toHaveLength(count + 1);
  await chord(page, h, "Control+z");
  expect((await save(page, h)).data.animations).toHaveLength(count);
});

test("Stages: independent layer clipboard survives cut, uses fresh ids and respects text fields", async ({
  page,
}) => {
  const h = await open(page, "stages");
  await h.getByRole("button", { name: "Rect", exact: true }).click();
  const baseline = (await save(page, h)).project.layers.length;
  await chord(page, h, "Control+x");
  expect((await save(page, h)).project.layers).toHaveLength(baseline - 1);
  await chord(page, h, "Control+v");
  await chord(page, h, "Control+v");
  let p = (await save(page, h)).project;
  expect(p.layers).toHaveLength(baseline + 1);
  expect(new Set(p.layers.map((l) => l.id)).size).toBe(p.layers.length);
  await chord(page, h, "Control+z");
  expect((await save(page, h)).project.layers).toHaveLength(baseline);
  await chord(page, h, "Control+y");
  expect((await save(page, h)).project.layers).toHaveLength(baseline + 1);
  await h.getByLabel("Panel de Stages").selectOption("stage");
  const name = h
    .locator("input:not([type]),input[type=text]")
    .filter({ visible: true })
    .first();
  await name.focus();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("stage_keyboard");
  await page.keyboard.press("Control+x");
  expect((await save(page, h)).project.layers).toHaveLength(baseline + 1);
  const picker = page.waitForEvent("filechooser");
  await chord(page, h, "Control+o");
  expect(await picker).toBeTruthy();
});

for (const width of [1440, 390])
  test(`Stages tools stay separate and fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const h = await open(page, "stages");
    if (width < 1024)
      await h.getByRole("button", { name: "Capas", exact: true }).click();
    await h.getByRole("button", { name: "Rect", exact: true }).click();
    const tools = h.getByLabel("Panel de Stages");
    for (const [id, heading] of [
      ["props", "Posición y tamaño"],
      ["appearance", "Apariencia"],
      ["object-camera", "Profundidad (scroll factor)"],
      ["behaviors", "Comportamientos (0)"],
      ["shaders", "Shader Erect (adjustColor / dropShadow)"],
      ["rain", "Lluvia del escenario"],
      ["performance", "Optimización de la web"],
      ["events", 'Evento "Change Stage"'],
      ["saved", "Tus escenarios guardados"],
      ["import", "Importar y proyectos"],
      ["generated", "Código generado"],
      ["diagnostics", "Diagnóstico"],
    ]) {
      await tools.selectOption(id);
      await expect(
        h.getByRole("button", { name: heading, exact: true }),
      ).toBeVisible();
      if (id === "import")
        await expect(
          h.getByRole("button", {
            name: "Exportar para Psych Engine",
            exact: true,
          }),
        ).toHaveCount(0);
      if (id === "rain")
        await expect(
          h.getByRole("button", {
            name: "Optimización de la web",
            exact: true,
          }),
        ).toHaveCount(0);
    }
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
  });

for (const entry of ["index.html", "dist/index.html"])
  test(`shortcut adapters and help work offline in ${entry}`, async ({
    page,
  }) => {
    const h = await open(page, "sprites", pathToFileURL(resolve(entry)).href);
    await h.locator("#filePngs").setInputFiles("public/fnf/bf.png");
    await chord(page, h, "Control+a");
    await chord(page, h, "Control+d");
    await expect(h.locator("#grid .frame")).toHaveCount(2);
    await chord(page, h, "Control+z");
    await expect(h.locator("#grid .frame")).toHaveCount(1);
    await chord(page, h, "?");
    await expect(
      page.getByRole("dialog", { name: "Atajos de teclado" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    const saved = await save(page, h);
    expect(saved.version).toBe(1);
  });

test("shortcuts do not touch parked editors", async ({ page }) => {
  const h = await open(page, "sprites");
  await h.locator("#filePngs").setInputFiles("public/fnf/bf.png");
  await chord(page, h, "Control+a");
  await page.locator("[data-workspace-tab=notes]").click();
  await page.waitForFunction(
    () => document.querySelector("funk-editor[data-editor=notes]")?.ready,
  );
  await page.keyboard.press("Control+d");
  await page.keyboard.press("Control+x");
  await page.locator("[data-workspace-tab=sprites]").click();
  await expect(h.locator("#grid .frame")).toHaveCount(1);
});

test("splash clipboard keeps destination lane animation names and noteData", async ({
  page,
}) => {
  const h = await open(page, "notes");
  await notesView(h, "splash");
  await h.locator(".notes-state-button").first().click();
  const before = await save(page, h);
  await h.locator("#matrix .card:visible").last().click();
  await chord(page, h, "Control+c");
  await h.locator("#matrix .card:visible").first().click();
  await chord(page, h, "Control+v");
  const after = await save(page, h);
  expect(after.grids.splash[0][0].anim).toEqual(before.grids.splash[0][0].anim);
  expect(after.grids.splash[0][0].frames).toEqual(
    before.grids.splash[3][0].frames,
  );
});

test("Ctrl+S commits a focused Stage name before exporting the project", async ({
  page,
}) => {
  const h = await open(page, "stages");
  await h.getByLabel("Panel de Stages").selectOption("stage");
  const name = h
    .locator(".fl-section")
    .filter({ hasText: "Archivo y versión" })
    .locator("input")
    .first();
  await name.fill("keyboard_stage");
  const pending = page.waitForEvent("download");
  await page.keyboard.press("Control+s");
  const download = await pending;
  expect(download.suggestedFilename()).toBe("keyboard_stage.funklab");
  expect(
    decodeProject(await readFile(await download.path(), "utf8")).project
      .settings.name,
  ).toBe("keyboard_stage");
});

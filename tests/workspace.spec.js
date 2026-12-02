import { test, expect } from "@playwright/test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

test.setTimeout(120000);
const selectors = {
  character: "#frames .frame",
  notes: "#btnZip:not([disabled])",
  sprites: "#charName",
};
async function open(page, id) {
  await page.locator(`[data-workspace-tab="${id}"]`).click();
  const host = page.locator(`funk-editor[data-editor="${id}"]`);
  await expect(host.locator(selectors[id]).first()).toBeVisible({
    timeout: 90000,
  });
  return host;
}

test("filters tools and persists favorites", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".tool-card")).toHaveCount(3);
  await page.locator('[data-filter="notes"]').click();
  await expect(page.locator(".tool-card")).toHaveCount(1);
  await page.locator('[data-favorite="notes"]').click();
  await page.reload();
  await expect(page.locator('[data-favorite="notes"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator('[data-nav="favorites"]').click();
  await expect(page.locator(".tool-card")).toHaveCount(1);
});

test("searches tools and reports no matches", async ({ page }) => {
  await page.goto("/");
  await page.locator("#open-search").click();
  await page.locator("#search-input").fill("atlas");
  await expect(page.locator("[data-search-open]")).toHaveCount(1);
  await page.locator("#search-input").fill("not-a-tool");
  await expect(page.locator(".no-results")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).not.toBeVisible();
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1024, height: 720 },
]) {
  test(`desktop workspace needs no page scrolling at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
    expect(
      await page
        .locator("#main")
        .evaluate((el) => el.scrollHeight <= el.clientHeight),
    ).toBe(true);
    await expect(page.locator(".tool-card")).toHaveCount(3);
    for (const el of await page.locator(".tool-card").all())
      await expect(el).toBeInViewport({ ratio: 1 });
  });
}

for (const id of ["notes", "sprites", "character"]) {
  test(`native ${id} workspace loads without iframe`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await open(page, id);
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(
      page.locator("funk-editor").locator("button").first(),
    ).toHaveCSS("font-family", /Freckle Face/);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
    await page.locator('[data-workspace-tab="home"]').click();
    await expect(page.locator(".recent-item")).toHaveCount(1);
    expect(errors).toEqual([]);
  });
}

test("tabs preserve sessions, uploaded frames, names, and local export", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const sprites = await open(page, "sprites");
  await sprites.locator("#charName").fill("mi-personaje");
  await sprites
    .locator("#filePngs")
    .setInputFiles(resolve("public/fnf/bf.png"));
  await expect(sprites.locator("#grid .frame")).toHaveCount(1);
  const notes = await open(page, "notes");
  await notes.locator("#skinName").fill("mi-skin");
  await page.locator('[data-workspace-tab="home"]').click();
  await open(page, "sprites");
  await expect(sprites.locator("#charName")).toHaveValue("mi-personaje");
  await expect(sprites.locator("#grid .frame")).toHaveCount(1);
  await open(page, "notes");
  await expect(notes.locator("#skinName")).toHaveValue("mi-skin");
  const download = page.waitForEvent("download");
  await notes.locator("#btnZip").click();
  expect((await download).suggestedFilename()).toMatch(/\.zip$/);
  expect(errors).toEqual([]);
});

test("character engine keeps full catalog and exports JSON", async ({
  page,
}) => {
  await page.goto("/");
  const character = await open(page, "character");
  await expect(character.locator("#library .character")).toHaveCount(50);
  await character.locator("#export").click();
  const download = page.waitForEvent("download");
  await character.locator("#exportJsonOnly").click();
  expect((await download).suggestedFilename()).toMatch(/\.json$/);
  await character.locator("#export").click();
  const fullDownload = page.waitForEvent("download");
  await character.locator("#exportFull").click();
  expect((await fullDownload).suggestedFilename()).toMatch(/\.zip$/);
});

for (const entry of ["index.html", "dist/index.html"]) {
  test(`${entry} opens directly and runs native editors`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(pathToFileURL(resolve(entry)).href);
    await expect(page.locator(".tool-card")).toHaveCount(3);
    await expect(
      page.locator(".sidebar, .topbar, .workspace-tabs"),
    ).toHaveCount(0);
    for (const id of ["sprites", "notes", "character"]) await open(page, id);
    await expect(page.locator("iframe")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test("mobile navigation fits the width", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    await page
      .locator("#main")
      .evaluate((el) => el.scrollHeight <= el.clientHeight),
  ).toBe(true);
  for (const card of await page.locator(".tool-card").all())
    await expect(card).toBeInViewport({ ratio: 1 });
  await page.locator('[data-nav="favorites"]').click();
  await expect(page.locator("h1")).toHaveText("Tus herramientas favoritas.");
  await expect(page.locator(".empty-state")).toBeVisible();
});

test("tools still work when localStorage is blocked", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Storage blocked");
      },
    }),
  );
  await page.goto("/");
  await page.locator('[data-favorite="notes"]').click();
  await expect(page.locator('[data-favorite="notes"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await open(page, "sprites");
});

test("simple layout removes sidebar and header bands and uses Freckle Face everywhere", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.locator(".sidebar,.topbar,.workspace-tabs,.breadcrumb"),
  ).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(() => document.fonts.check('16px "Freckle Face"')),
  ).toBe(true);
  const families = await page
    .locator("body *")
    .evaluateAll((elements) =>
      elements.map((el) => getComputedStyle(el).fontFamily),
    );
  expect(families.every((font) => font.includes("Freckle Face"))).toBe(true);
  await page.locator("#open-search").click();
  await expect(page.locator("#search-input")).toHaveCSS(
    "font-family",
    /Freckle Face/,
  );
});

test("native editor inputs, code labels and canvas text use the requested font", async ({
  page,
}) => {
  await page.goto("/");
  const editor = await open(page, "sprites");
  const families = await editor
    .locator("*")
    .evaluateAll((elements) =>
      elements.map((el) => getComputedStyle(el).fontFamily),
    );
  expect(families.every((font) => font.includes("Freckle Face"))).toBe(true);
  const canvas = editor.locator("canvas").first();
  expect(
    await canvas.evaluate((el) => {
      const ctx = el.getContext("2d");
      ctx.font = "bold 14px monospace";
      return ctx.font;
    }),
  ).toContain("Freckle Face");
});

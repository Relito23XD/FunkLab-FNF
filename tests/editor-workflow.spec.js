import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { decodeProject } from "./project-helpers.js";
async function open(page, key, url = "/") {
  await page.goto(url);
  await page.locator(`[data-workspace-tab=${key}]`).click();
  const h = page.locator(`funk-editor[data-editor=${key}]`);
  await expect.poll(() => h.evaluate((e) => e.ready)).toBe(true);
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  return h;
}
async function saved(page, h, key) {
  const event = page.waitForEvent("download");
  await h
    .locator(
      key === "hud"
        ? "[data-action=save]"
        : key === "character"
          ? "#save"
          : "[data-project-save]",
    )
    .click();
  return decodeProject(await readFile(await (await event).path(), "utf8"));
}
for (const width of [1440, 390])
  test(`simple view keeps the canvas and essential actions reachable at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    for (const key of ["character", "notes", "sprites", "stages", "hud"]) {
      await page.locator(`[data-workspace-tab=${key}]`).click();
      const h = page.locator(`funk-editor[data-editor=${key}]`);
      await expect.poll(() => h.evaluate((e) => e.ready)).toBe(true);
      await expect(h).toHaveAttribute("data-ui-mode", "simple");
      await expect(page.locator("#workflow-mode")).toHaveText("Vista sencilla");
      await expect(
        h.locator(key === "sprites" ? ".grid-wrap" : "canvas:visible").first(),
      ).toBeVisible();
      expect((await h.boundingBox()).width).toBe(width);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.documentElement.scrollHeight <= innerHeight,
        ),
      ).toBe(true);
    }
  });
test("character camera is disclosed on demand; edits survive closing the group and switching view", async ({
  page,
}) => {
  const h = await open(page, "character");
  await expect(h.locator("#camX")).toBeHidden();
  await h
    .locator("#characterProps summary")
    .filter({ hasText: "Cámara" })
    .click();
  await h.locator("#camX").fill("37");
  await h.locator("#camX").press("Tab");
  await h
    .locator("#characterProps summary")
    .filter({ hasText: "Cámara" })
    .click();
  await page.locator("#workflow-mode").click();
  await expect(h.locator("#camX")).toHaveValue("37");
  const p = await saved(page, h, "character");
  expect(p.data.camera_position[0]).toBe(37);
  await page.locator("[data-workspace-tab=sprites]").click();
  await expect(
    page.locator("funk-editor[data-editor=sprites]"),
  ).toHaveAttribute("data-ui-mode", "complete");
  await page.locator("[data-workspace-tab=character]").click();
  await page.locator("#workflow-mode").click();
  await expect(h.locator("#camX")).toBeHidden();
  await h
    .locator("#characterProps summary")
    .filter({ hasText: "Cámara" })
    .click();
  await expect(h.locator("#camX")).toHaveValue("37");
});
test("sprites simplify packing settings and keep selection tools, edits and export functional", async ({
  page,
}) => {
  const h = await open(page, "sprites");
  await expect(h.locator("#padding")).toBeHidden();
  await h.getByText("Nombres y separación", { exact: true }).click();
  await h.locator("#padding").fill("6");
  await h.locator("#padding").press("Tab");
  await h.locator("#filePngs").setInputFiles("public/fnf/bf.png");
  await expect(h.locator("#grid .frame")).toHaveCount(1);
  await h.getByText("Organizar selección", { exact: true }).click();
  await h.locator(".toolbar [data-act=select-all]").click();
  await h.getByText("Organizar selección", { exact: true }).click();
  await h.locator(".toolbar [data-act=clone-sel]").click();
  await expect(h.locator("#grid .frame")).toHaveCount(2);
  expect((await saved(page, h, "sprites")).state.padding).toBe(6);
  const download = page.waitForEvent("download");
  await h.locator(".toolbar [data-act=gen-zip]").click();
  expect((await download).suggestedFilename()).toMatch(/\.zip$/);
});
test("pixel note types are available through a keyboard-operable menu", async ({
  page,
}) => {
  const h = await open(page, "notes");
  const menu = h.locator("[data-workflow-group=notes-pixel]");
  await expect(h.locator("[data-view=pixelNote]")).toBeHidden();
  await menu.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveAttribute("open", "");
  await page.keyboard.press("Escape");
  await expect(menu).not.toHaveAttribute("open", "");
  await expect(menu.locator("summary")).toBeFocused();
  await menu.locator("summary").click();
  await h.locator("[data-view=pixelNote]").click();
  await expect(h.locator("[data-view=pixelNote]")).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(h.locator("#matrix")).toBeVisible();
});
test("HUD Lua stays available in a collapsed group and persists after selection changes", async ({
  page,
}) => {
  const h = await open(page, "hud");
  await expect(h.locator("[data-action=lua-item]")).toBeHidden();
  await h.getByText("Lua del elemento", { exact: true }).click();
  await h.locator("[data-action=lua-item]").click();
  await h.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText("function onUpdate(dt) element.x = 77 end");
  await h.locator("[data-action=apply-code]").click();
  await h.locator("[data-select=note1]").click();
  await h.locator("[data-select=note0]").click();
  await expect(h.locator("[data-action=lua-item]")).toBeVisible();
  const p = await saved(page, h, "hud");
  expect(p.items[0].lua).toContain("element.x = 77");
  await page.locator("#workflow-mode").click();
  await expect(h.locator("[data-action=reset-hud]")).toBeVisible();
  await page.locator("#workflow-mode").click();
  await expect(h.locator("[data-action=reset-hud]")).toBeHidden();
  expect((await saved(page, h, "hud")).items[0].lua).toBe(p.items[0].lua);
});
test("Stages exposes advanced sections without removing basic positioning or shader editing", async ({
  page,
}) => {
  const h = await open(page, "stages");
  await h.getByRole("button", { name: "Rect", exact: true }).click();
  const advanced = h
    .locator(".fl-section")
    .filter({ hasText: "Profundidad (scroll factor)" });
  await expect(advanced.locator("button").first()).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await advanced.locator("button").first().click();
  await expect(advanced.locator("button").first()).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await page.locator("#workflow-mode").click();
  await expect(
    h.getByRole("button", { name: "Posición y tamaño", exact: true }),
  ).toHaveAttribute("aria-expanded", "true");
});
for (const file of ["index.html", "dist/index.html"])
  test(`simple menus and view mode work offline in ${file}`, async ({
    page,
  }) => {
    const h = await open(page, "sprites", pathToFileURL(resolve(file)).href);
    await h.getByText("Más herramientas", { exact: true }).click();
    await expect(h.locator("button[data-act=gen-fla]")).toBeVisible();
    await page.locator("#workflow-mode").click();
    await expect(h.locator("#padding")).toBeVisible();
    await page.locator("#workflow-mode").click();
    await expect(h.locator("#padding")).toBeHidden();
  });

test("character list tabs keep one clear list and return to animations after choosing a character", async ({
  page,
}) => {
  const h = await open(page, "character");
  await expect(h.locator("#animations")).toBeVisible();
  await expect(h.locator("#library")).toBeHidden();
  await h.locator("[data-character-list=characters]").click();
  await expect(h.locator("#library")).toBeVisible();
  await expect(h.locator("#animations")).toBeHidden();
  await h
    .locator("#library .character")
    .filter({ hasText: "Girlfriend" })
    .click();
  await expect(h.locator("#animations")).toBeVisible();
  await expect(h.locator("#library")).toBeHidden();
  await expect(h.locator("#charName")).toHaveValue("Girlfriend");
});

test("Space operates character disclosure without restarting the canvas and Ctrl+K reveals the search", async ({
  page,
}) => {
  const h = await open(page, "character");
  const camera = h
    .locator("#characterProps summary")
    .filter({ hasText: "Cámara" });
  await camera.focus();
  await page.keyboard.press("Space");
  await expect(h.locator("#camX")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(h.locator("#camX")).toBeHidden();
  await h.locator("#canvas").focus();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(h.locator("#search")).toBeVisible();
  await expect(h.locator("#search")).toBeFocused();
});

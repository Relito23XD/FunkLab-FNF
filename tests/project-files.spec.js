import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { decodeProject, editorReady } from "./project-helpers.js";
test.setTimeout(90000);
const valid = {
  notes: "#btnZip:not([disabled])",
  sprites: "#charName",
  character: "#frames .frame",
};
async function open(page, key) {
  await page.goto("/");
  await page.locator(`[data-workspace-tab=${key}]`).click();
  const h = page.locator("funk-editor");
  await expect(h.locator(valid[key]).first()).toBeVisible();
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  await editorReady(page);
  return h;
}
async function save(page, h, key) {
  const event = page.waitForEvent("download");
  await h
    .locator(key === "character" ? "#save" : "[data-project-save]")
    .click();
  const d = await event;
  expect(d.suggestedFilename()).toMatch(/\.funklab$/);
  const text = await readFile(await d.path(), "utf8");
  expect(text.startsWith("FUNKLAB/1\n")).toBe(true);
  const env = JSON.parse(text.slice(10));
  expect(env.editor).toBe(key);
  return { text, data: decodeProject(text) };
}
for (const key of ["notes", "sprites", "character"]) {
  test(`${key} saves a complete .funklab project and restores it`, async ({
    page,
  }) => {
    const h = await open(page, key);
    if (key === "sprites") {
      await h.locator("#filePngs").setInputFiles("public/fnf/bf.png");
      await expect(h.locator("#grid .frame")).toHaveCount(1);
      await h.locator("#charName").fill("mi_sprites");
    }
    const first = await save(page, h, key);
    if (key === "character") {
      expect(first.data.format).toBe("slice-studio");
      expect(first.data.assets.length).toBeGreaterThan(0);
      await h.locator("#fileInput").setInputFiles({
        name: "restored.funklab",
        mimeType: "application/x-funklab",
        buffer: Buffer.from(first.text),
      });
      await expect(h.locator("#status")).toHaveText(
        "Proyecto restaurado con todos sus recursos",
      );
    } else {
      if (key === "sprites") await h.locator("#charName").fill("temporal");
      page.once("dialog", (d) => d.accept());
      await h.locator("[data-project-input]").setInputFiles({
        name: "restored.funklab",
        mimeType: "application/x-funklab",
        buffer: Buffer.from(first.text),
      });
      await expect(h.locator(".funklab-project-controls span")).toHaveText(
        "Proyecto restaurado",
      );
    }
    const second = await save(page, h, key);
    if (key === "sprites") {
      expect(second.data.state.frames).toEqual(first.data.state.frames);
      expect(second.data.state.charName).toBe("mi_sprites");
    }
    if (key === "notes") {
      expect(second.data.grids).toEqual(first.data.grids);
      expect(second.data.palette).toEqual(first.data.palette);
    }
    if (key === "character") {
      expect(second.data.assets).toEqual(first.data.assets);
      expect(second.data.data).toEqual(first.data.data);
    }
  });
}
test("a project from a different editor is rejected without clearing sprites", async ({
  page,
}) => {
  const h = await open(page, "sprites");
  await h.locator("#charName").fill("conservar");
  const text =
    "FUNKLAB/1\n" +
    JSON.stringify({
      format: "funklab",
      version: 1,
      editor: "character",
      payload: {},
    });
  await h.locator("[data-project-input]").setInputFiles({
    name: "wrong.funklab",
    mimeType: "application/x-funklab",
    buffer: Buffer.from(text),
  });
  await expect(h.locator(".funklab-project-controls span")).toContainText(
    "pertenece a character",
  );
  await expect(h.locator("#charName")).toHaveValue("conservar");
});

test("Sprites .funklab preserves Adobe source pieces, frame geometry and editable FLA export", async ({
  page,
}) => {
  page.on("dialog", async (d) => {
    expect(d.message()).toContain("sustituir el trabajo actual");
    await d.accept();
  });
  const { djAnimation } = await import("./fixtures/dj-animation.js");
  const h = await open(page, "sprites");
  await h.locator("#fileAtlas").setInputFiles([
    {
      name: "spritemap1.png",
      mimeType: "image/png",
      buffer: await readFile("tests/fixtures/dj-spritemap.png"),
    },
    {
      name: "spritemap1.json",
      mimeType: "application/json",
      buffer: await readFile("tests/fixtures/dj-spritemap.json"),
    },
    {
      name: "Animation.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(djAnimation)),
    },
  ]);
  await expect(h.locator("#statusText")).toContainText("14 fotogramas");
  const first = await save(page, h, "sprites");
  await h.locator("[data-project-input]").setInputFiles({
    name: "adobe.funklab",
    mimeType: "application/x-funklab",
    buffer: Buffer.from(first.text),
  });
  await expect(h.locator(".funklab-project-controls span")).toHaveText(
    "Proyecto restaurado",
  );
  await expect(h.locator("#grid .frame")).toHaveCount(14);
  const second = await save(page, h, "sprites");
  expect(second.data.state.frames).toEqual(first.data.state.frames);
  expect(second.data.state.adobeImport).toEqual(first.data.state.adobeImport);
  await h.getByText("Más herramientas", { exact: true }).click();
  const download = page.waitForEvent("download", { timeout: 10000 });
  await h.locator(".toolbar button[data-act=gen-fla]").click();
  expect((await download).suggestedFilename()).toMatch(/\.fla$/);
  await expect(h.locator("#statusText")).toContainText("Generado");
});

test.describe("mobile project actions", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  for (const key of ["notes", "sprites"])
    test(`${key} project actions remain reachable on Android`, async ({
      page,
    }) => {
      const h = await open(page, key);
      const saved = await save(page, h, key);
      expect(saved.text.startsWith("FUNKLAB/1\n")).toBe(true);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    });
});

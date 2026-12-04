import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { decodeProject, notesView } from "./project-helpers.js";

for (const [width, entry] of [
  [1440, "/"],
  [375, "/"],
  [1440, "index.html"],
  [375, "dist/index.html"],
]) {
  test(`rebuilt Notes retains editing, preview, frames and project data at ${width}px in ${entry}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 375 ? 667 : 900 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(entry === "/" ? entry : pathToFileURL(resolve(entry)).href);
    await expect(page.locator("#workflow-mode")).toHaveCount(0);
    await page.locator("[data-workspace-tab=notes]").click();
    await expect(page.locator(".editor-entry")).toHaveCount(0);
    const h = page.locator("funk-editor[data-editor=notes]");
    await expect(h.locator("#btnZip")).toBeEnabled();
    await expect(h.locator('link[href="./src/editor-theme.css"]')).toHaveCount(
      0,
    );
    for (const [view, states] of [
      ["edit", 6],
      ["splash", 2],
      ["pixelNote", 6],
      ["pixelSplash", 2],
    ]) {
      await notesView(h, view);
      await expect(h.locator(".notes-state-button")).toHaveCount(states);
      for (const state of await h.locator(".notes-state-button").all()) {
        await state.click();
        await expect(state).toHaveAttribute("aria-pressed", "true");
        await expect(h.locator("#matrix .card:visible")).toHaveCount(4);
      }
    }
    await notesView(h, "edit");
    await h.locator(".notes-state-button").first().click();
    await h.locator("#matrix .card:visible").last().click();
    await expect(h.locator("#selectionLane")).toHaveText("Derecha");
    const field = h.locator("#inspectorControls .w");
    await field.fill("123");
    await field.press("Tab");
    const background = h.locator(".notes-preview-background");
    await background.click();
    await expect(h.locator(".inspector-preview")).toHaveClass(
      /notes-preview-light/,
    );
    const chooser = page.waitForEvent("filechooser");
    await h.locator("#inspectorControls .upload").click();
    await (await chooser).setFiles("public/fnf/bf.png");
    await expect(h.locator("#inspectorControls .reset")).toBeEnabled();
    if (width < 761) await h.locator("[data-panel-target=canvas]").click();
    await notesView(h, "splash");
    if (width < 761) await h.locator("[data-panel-target=right]").click();
    const frames = page.waitForEvent("filechooser");
    await h.locator("#inspectorControls .upload").click();
    await (
      await frames
    ).setFiles(
      Array.from({ length: 8 }, (_, i) => ({
        name: `frame-${i}.png`,
        mimeType: "image/png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII=",
          "base64",
        ),
      })),
    );
    await expect(h.locator("#inspectorControls .reset")).toBeEnabled();
    if (width < 761) {
      await h.locator("[data-panel-target=canvas]").click();
      await h.locator(".notes-timeline-toggle").click();
    }
    await expect(h.locator("#splashFrames .splash-frame:visible")).toHaveCount(
      4,
    );
    const next = h
      .locator('nav[aria-label="Fotogramas del splash"]')
      .getByText("Siguiente →", { exact: true });
    await next.click();
    await expect(
      h.locator('nav[aria-label="Fotogramas del splash"]'),
    ).toContainText("2 /");
    await h.locator("#splashFrames .splash-frame:visible").first().click();
    if (width < 761) {
      await h.locator(".notes-timeline-toggle").click();
      await h.locator("[data-panel-target=right]").click();
    }
    await h.locator("#previewSplash").click();
    await expect(h.locator("#previewSplash")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await notesView(h, "edit");
    await expect(field).toHaveValue("123");
    const download = page.waitForEvent("download");
    await h.locator("[data-project-save]").click();
    const project = decodeProject(
      await readFile(await (await download).path(), "utf8"),
    );
    expect(project.grids.note[3][0].box.w).toBe(123);
    expect(project.grids.note[3][0].custom).toBe(true);
    await page.locator("[data-workspace-tab=home]").click();
    await page.locator("[data-workspace-tab=notes]").click();
    await expect(page.locator(".editor-entry")).toHaveCount(0);
    await expect(field).toHaveValue("123");
    expect(errors).toEqual([]);
  });
}

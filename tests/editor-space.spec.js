import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const editors = ["character", "notes", "sprites", "stages", "hud"];
for (const viewport of [
  { width: 2560, height: 1440 },
  { width: 1366, height: 768 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(`editors use the full workspace at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    for (const key of editors) {
      await page.locator(`[data-workspace-tab=${key}]`).click();
      const h = page.locator(`funk-editor[data-editor=${key}]`);
      await expect.poll(() => h.evaluate((e) => e.ready)).toBe(true);
      await expect(page.locator(".editor-entry")).toHaveCount(0);
      const rect = await h.boundingBox();
      expect(rect.x, key).toBe(0);
      expect(rect.width, key).toBe(viewport.width);
      expect(rect.height, key).toBeGreaterThan(
        viewport.height - (viewport.width <= 760 ? 145 : 78),
      );
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.documentElement.scrollHeight <= innerHeight,
        ),
        key,
      ).toBe(true);
      if (key === "notes") {
        const main = await h.locator(".shell > main").boundingBox();
        expect(main.width).toBeGreaterThan(
          viewport.width - (viewport.width <= 760 ? 14 : 26),
        );
        const bar = await h.locator(".topbar").boundingBox(),
          project = await h.locator(".funklab-project-controls").boundingBox(),
          heading = await h.locator(".workspace-heading:visible").boundingBox();
        expect(project.y + project.height).toBeLessThanOrEqual(
          bar.y + bar.height + 1,
        );
        expect(project.y + project.height).toBeLessThanOrEqual(heading.y + 1);
        expect(project.x + project.width).toBeLessThanOrEqual(viewport.width);
      }
    }
    await page.locator("[data-workspace-tab=home]").click();
    await expect(page.locator(".dashboard")).toBeVisible();
    expect(
      await page
        .locator(".app-body")
        .evaluate((e) => getComputedStyle(e).paddingLeft),
    ).not.toBe("0px");
  });
}
for (const file of ["index.html", "dist/index.html"])
  test(`full-width editors work offline in ${file}`, async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(pathToFileURL(resolve(file)).href);
    for (const key of ["notes", "sprites"]) {
      await page.locator(`[data-workspace-tab=${key}]`).click();
      const h = page.locator(`funk-editor[data-editor=${key}]`);
      await expect.poll(() => h.evaluate((e) => e.ready)).toBe(true);
      expect((await h.boundingBox()).width).toBe(1920);
      await expect(h.locator("[data-project-save]")).toBeVisible();
    }
  });

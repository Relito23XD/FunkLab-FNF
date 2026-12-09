import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { editorReady } from "./project-helpers.js";

for (const entry of ["/", "index.html", "dist/index.html"])
  test(`Funkfiles keeps one display typeface in web ${entry}`, async ({
    page,
  }) => {
    await page.goto(entry === "/" ? "/" : pathToFileURL(resolve(entry)).href);
    await page.locator("[data-workspace-tab=funkfiles]").click();
    await expect(page.locator(".ff-heading h1")).toHaveCSS(
      "font-family",
      /Freckle Face/,
    );
    await expect(page.locator(".ff-heading h1 > span")).toHaveCSS(
      "font-family",
      await page
        .locator(".ff-heading h1")
        .evaluate((e) => getComputedStyle(e).fontFamily),
    );
  });
for (const scale of [1, 1.25, 1.5, 2])
  test(`web Stages canvas fits display scaling ${scale}`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      deviceScaleFactor: scale,
    });
    try {
      const page = await context.newPage();
      await page.goto(pathToFileURL(resolve("dist/index.html")).href);
      await page.locator("[data-workspace-tab=stages]").click();
      await editorReady(page);
      const canvas = page.locator(
        "funk-editor[data-editor=stages] .studio-stage-scene canvas",
      );
      await expect(canvas).toBeVisible();
      const view = await canvas.evaluate((c) => {
        const b = c.getBoundingClientRect();
        const data = c
          .getContext("2d")
          .getImageData(0, 0, c.width, c.height).data;
        let colored = 0;
        for (let i = 0; i < data.length; i += 400)
          if (
            Math.max(data[i], data[i + 1], data[i + 2]) -
              Math.min(data[i], data[i + 1], data[i + 2]) >
            20
          )
            colored++;
        return {
          x: b.x,
          y: b.y,
          right: b.right,
          bottom: b.bottom,
          w: b.width,
          h: b.height,
          colored,
        };
      });
      expect(view.x).toBeGreaterThanOrEqual(0);
      expect(view.y).toBeGreaterThanOrEqual(0);
      expect(view.right).toBeLessThanOrEqual(1366);
      expect(view.bottom).toBeLessThanOrEqual(768);
      expect(view.w).toBeGreaterThan(200);
      expect(view.h).toBeGreaterThan(200);
      expect(view.colored).toBeGreaterThan(5);
    } finally {
      await context.close();
    }
  });

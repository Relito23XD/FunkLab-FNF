import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test("extracted arrow is a transparent PNG, not a copy of the sprite sheet", async ({
  page,
}) => {
  await page.goto("/");
  const info = await page.evaluate(async () => {
    const image = new Image();
    image.src = "./public/cursors/fnf-arrow.png";
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
    let transparent = 0,
      white = 0,
      black = 0,
      colored = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] === 0) transparent++;
      else if (pixels[i + 3] > 240) {
        if (
          Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) -
            Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) >
          8
        )
          colored++;
        if (pixels[i] > 230) white++;
        if (pixels[i] < 10) black++;
      }
    }
    return {
      width: image.width,
      height: image.height,
      transparent,
      white,
      black,
      colored,
      corners: [
        pixels[3],
        pixels[(image.width - 1) * 4 + 3],
        pixels[image.width * (image.height - 1) * 4 + 3],
        pixels[pixels.length - 1],
      ],
    };
  });
  expect(info.width).toBe(93);
  expect(info.height).toBe(93);
  expect(info.transparent).toBeGreaterThan(4000);
  expect(info.white).toBeGreaterThan(1000);
  expect(info.black).toBeGreaterThan(300);
  expect(info.colored).toBe(0);
  expect(info.corners).toEqual([0, 0, 0, 0]);
});

for (const entry of ["/", "index.html", "dist/index.html"])
  test(`FNF cursor works in Home and all isolated editors in ${entry}`, async ({
    page,
  }) => {
    test.setTimeout(60000);
    const missing = [];
    page.on("requestfailed", (request) => {
      if (request.url().includes("cursor")) missing.push(request.url());
    });
    await page.goto(entry === "/" ? "/" : pathToFileURL(resolve(entry)).href);
    await expect(
      page.getByRole("button", { name: "Notas", exact: true }),
    ).toHaveCSS("cursor", /(?:fnf-arrow-32\.png|data:image\/png).*2 2/);
    // Vite may inline the small PNG as a data URL in the production shell.
    // The URL is resolved relative to the sheet, not to each ShadowRoot or iframe.
    for (const key of ["notes", "sprites", "character", "stages"]) {
      await page.locator(`[data-workspace-tab=${key}]`).click();
      await expect(page.locator(".editor-entry")).toHaveCount(0, {
        timeout: 30000,
      });
      const host = page.locator(`funk-editor[data-editor=${key}]`);
      const button = host.locator("button:visible:not(:disabled)").first();
      await expect(button).toHaveCSS(
        "cursor",
        /(?:fnf-arrow-32\.png|data:image\/png).*2 2/,
      );
      const image = await host.evaluate(async (h) => {
        const match = getComputedStyle(h).cursor.match(/url\("?([^"\)]+)/);
        const image = new Image();
        image.src = match[1];
        await image.decode();
        return [image.width, image.height];
      });
      expect(image).toEqual([32, 32]);
      const text = host
        .locator(
          "textarea:visible,input[type=text]:visible,input:not([type]):visible,input[type=number]:visible",
        )
        .first();
      if (await text.count()) await expect(text).toHaveCSS("cursor", "text");
    }
    expect(missing).toEqual([]);
  });

test("touch-only screens keep native cursors and controls", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto("/");
  expect(
    await page.evaluate(() => matchMedia("(any-pointer: fine)").matches),
  ).toBe(false);
  await expect(
    page.getByRole("button", { name: "Notas", exact: true }),
  ).not.toHaveCSS("cursor", /fnf-arrow/);
  await context.close();
});

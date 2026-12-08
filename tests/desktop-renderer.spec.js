/* Uses the exact packaged renderer and CSP in Chromium. This is not a claim
 * that Electron/Windows has been launched; the native protocol has unit tests.
 */
import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { editorReady, stageTool } from "./project-helpers.js";
const png = readFileSync("public/fnf/stages-preview.png");
const entry = pathToFileURL(resolve("desktop/web/index.html")).href;

test("Windows CSP permits stage thumbnails, image mirrors, and canvas/blob previews without opening remote scripts", async ({
  page,
}) => {
  const violations = [];
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) =>
      window.__csp.push({ directive: e.effectiveDirective, uri: e.blockedURI }),
    );
  });
  await page.route("https://raw.githubusercontent.com/**", (r) =>
    r.fulfill({ contentType: "image/png", body: png }),
  );
  await page.route("https://cdn.jsdelivr.net/**", (r) =>
    r.fulfill({ contentType: "image/png", body: png }),
  );
  await page.route("https://github.com/**", (r) =>
    r.fulfill({ body: "archive" }),
  );
  await page.goto(entry);
  await page.locator("[data-workspace-tab=stages]").click();
  await editorReady(page);
  const host = page.locator("funk-editor[data-editor=stages]");
  await expect(host.locator("canvas").first()).toBeVisible();
  await stageTool(host, "templates");
  const thumbs = host.locator('img[src^="https://raw.githubusercontent.com/"]');
  expect(await thumbs.count()).toBeGreaterThan(5);
  for (const image of await thumbs.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect
      .poll(() => image.evaluate((i) => i.complete && i.naturalWidth > 0))
      .toBe(true);
  }
  const checks = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "red";
    ctx.fillRect(0, 0, 16, 16);
    const data = canvas.toDataURL(),
      blob = await (await fetch(data)).blob(),
      url = URL.createObjectURL(blob);
    const stored = await (await fetch(url)).blob();
    const image = new Image();
    image.src = url;
    await image.decode();
    ctx.drawImage(image, 0, 0);
    const red = ctx.getImageData(0, 0, 1, 1).data[0];
    URL.revokeObjectURL(url);
    const mirror = new Image();
    mirror.src = "https://cdn.jsdelivr.net/gh/test/repo@pin/thumb.png";
    await mirror.decode();
    const archive = await fetch(
      "https://github.com/test/repo/raw/main/stage.zip",
    );
    return {
      size: stored.size,
      red,
      mirror: mirror.naturalWidth,
      archive: archive.ok,
      violations: window.__csp,
    };
  });
  expect(checks.size).toBeGreaterThan(0);
  expect(checks.red).toBe(255);
  expect(checks.mirror).toBeGreaterThan(0);
  expect(checks.archive).toBe(true);
  violations.push(...checks.violations);
  expect(violations).toEqual([]);
  const blocked = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const script = document.createElement("script");
        script.src = "https://cdn.jsdelivr.net/remote.js";
        script.onerror = () => resolve(true);
        script.onload = () => resolve(false);
        document.head.append(script);
      }),
  );
  expect(blocked).toBe(true);
});

test("Funkfiles uses the same display typeface for Funk and files in packaged Windows renderer", async ({
  page,
}) => {
  await page.goto(entry);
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
  await expect(page.locator(".ff-heading h1 > span")).toHaveCSS(
    "color",
    "rgb(155, 214, 255)",
  );
});

for (const scale of [1, 1.25, 1.5, 2])
  test(`packaged Stages canvas fits Windows display scaling ${scale}`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      deviceScaleFactor: scale,
    });
    try {
      const page = await context.newPage();
      await page.goto(entry);
      await page.locator("[data-workspace-tab=stages]").click();
      await editorReady(page);
      const canvas = page
        .locator("funk-editor[data-editor=stages] .studio-stage-scene canvas")
        .first();
      await expect(canvas).toBeVisible();
      const view = await canvas.evaluate((c) => {
        const box = c.getBoundingClientRect();
        let colored = 0;
        const pixels = c
          .getContext("2d")
          .getImageData(0, 0, c.width, c.height).data;
        for (let i = 0; i < pixels.length; i += 4 * 100)
          if (
            Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) -
              Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) >
            20
          )
            colored++;
        return {
          x: box.x,
          y: box.y,
          right: box.right,
          bottom: box.bottom,
          w: box.width,
          h: box.height,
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

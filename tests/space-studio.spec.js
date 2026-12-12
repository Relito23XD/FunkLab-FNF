import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { editorReady } from "./project-helpers.js";
const panels = {
  character: ".left-panel",
  notes: ".library",
  sprites: ".left",
  stages: "aside.fl-panel",
};
async function open(page, key) {
  await page.locator(`[data-workspace-tab=${key}]`).click();
  await editorReady(page);
  return page.locator(`funk-editor[data-editor=${key}]`);
}
for (const entry of ["/", "index.html", "dist/index.html"])
  test(`space-gray appearance loads in the page and all four editors: ${entry}`, async ({
    page,
  }) => {
    await page.goto(entry === "/" ? "/" : pathToFileURL(resolve(entry)).href);
    // Vite combines page styles in dist; Shadow DOM styles stay separate.
    await expect
      .poll(() =>
        page.evaluate(() =>
          getComputedStyle(document.documentElement)
            .getPropertyValue("--space-panel")
            .trim(),
        ),
      )
      .toBe("#202125");
    await expect(page.locator(".intro")).toHaveCSS("border-radius", "20px");
    await expect(page.locator(".tool-card")).toHaveCount(4);
    await expect(page.locator(".sidebar,iframe")).toHaveCount(0);
    await expect(page.locator(".simple-links button").first()).toHaveCSS(
      "font-family",
      /Freckle Face/,
    );
    for (const [key, selector] of Object.entries(panels)) {
      const host = await open(page, key);
      await expect(host.locator('link[href$="space-studio.css"]')).toHaveCount(
        1,
      );
      const panel = host.locator(selector).first();
      await expect(panel).toHaveCSS("border-radius", "20px");
      await expect(panel).toHaveCSS("background-color", "rgb(32, 33, 37)");
      const button = host.locator("button").first();
      await expect(button).toHaveCSS("font-family", /Tiny5 Duo/);
      await expect(button).toHaveCSS(
        "scrollbar-color",
        "rgb(112, 112, 112) rgb(38, 38, 38)",
      );
      await expect(host.locator("canvas").first()).toHaveCSS("filter", "none");
    }
  });
test("the reference skin does not move editor panels or alter editor typography", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  for (const [key, selector] of Object.entries(panels)) {
    const host = await open(page, key);
    const compare = await host.evaluate((h, selector) => {
      const nodes = [
        h,
        h.shadowRoot.querySelector(selector),
        ...h.shadowRoot.querySelectorAll("canvas"),
      ].filter((e) => e.clientWidth > 0);
      const measure = () =>
        nodes.map((e) => {
          const r = e.getBoundingClientRect();
          return {
            x: r.x,
            y: r.y,
            w: r.width,
            h: r.height,
            font: getComputedStyle(e).fontFamily,
          };
        });
      const before = measure(),
        link = h.shadowRoot.querySelector('link[href$="space-studio.css"]');
      link.disabled = true;
      const without = measure();
      link.disabled = false;
      return { before, without };
    }, selector);
    expect(compare.before, key).toEqual(compare.without);
  }
});
for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
])
  test(`rounded surfaces keep the mobile workspace within ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    for (const key of [
      "home",
      "character",
      "notes",
      "sprites",
      "stages",
      "funkfiles",
    ]) {
      await page.locator(`[data-workspace-tab=${key}]`).click();
      await editorReady(page);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.documentElement.scrollHeight <= innerHeight,
        ),
        key,
      ).toBe(true);
      await expect(
        page.locator(`[data-workspace-tab=${key}]`),
      ).toBeInViewport();
    }
  });

import { test, expect } from "@playwright/test";

test("filters the three tools and persists favorites", async ({ page }) => {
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
  await page.locator('.sidebar [data-nav="favorites"]').click();
  await expect(page.locator(".tool-card")).toHaveCount(1);
});

test("searches by tool and shows an empty state", async ({ page }) => {
  await page.goto("/");
  await page.locator("#open-search").click();
  await page.locator("#search-input").fill("atlas");
  await expect(page.locator("[data-search-open]")).toHaveCount(1);
  await page.locator("#search-input").fill("not-a-tool");
  await expect(page.locator(".no-results")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).not.toBeVisible();
});

for (const [id, title, ready] of [
  ["character", "Character Editor", "#canvas"],
  ["notes", "NoteSkin Editor", "#btnZip:not([disabled])"],
  ["sprites", "Spritesheet & XML", "#charName"],
]) {
  test(`loads ${id} editor and records activity`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await page.locator(`.sidebar [data-nav="${id}"]`).click();
    const frame = page.frameLocator("#editor-frame");
    await expect(frame.locator("title")).toHaveJSProperty("textContent", title);
    await expect(frame.locator(ready)).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator("#back-home").click();
    await expect(page.locator(".recent-item")).toHaveCount(1);
    expect(errors).toEqual([]);
  });
}

test("mobile layout fits and navigation works", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".tool-card")).toHaveCount(3);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.locator("#mobile-menu").click();
  await page.locator('.sidebar [data-nav="favorites"]').click();
  await expect(page.locator("h1")).toHaveText("Tus herramientas favoritas");
  await expect(page.locator(".empty-state")).toBeVisible();
});

for (const entry of ["index.html", "dist/index.html"]) {
  test(`opens ${entry} directly without a server`, async ({ page }) => {
    const { pathToFileURL } = await import("node:url");
    const { resolve } = await import("node:path");
    const errors = [];
    const failedRequests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("requestfailed", (request) => failedRequests.push(request.url()));
    await page.goto(pathToFileURL(resolve(entry)).href);
    await expect(page.locator(".tool-card")).toHaveCount(3);
    await expect(page.locator(".sidebar")).toHaveCSS("position", "fixed");
    expect(
      await page
        .locator(".brand img")
        .evaluate((img) => img.complete && img.naturalWidth > 0),
    ).toBe(true);
    await page.locator("#open-search").click();
    await page.locator("#search-input").fill("atlas");
    await expect(page.locator("[data-search-open]")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await page.locator('[data-favorite="notes"]').click();
    await expect(page.locator('[data-favorite="notes"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    for (const id of ["character", "notes", "sprites"]) {
      await page.locator(`.sidebar [data-nav="${id}"]`).click();
      const frame = page.frameLocator("#editor-frame");
      await expect(
        frame.locator(
          {
            character: "#canvas",
            notes: "#btnZip:not([disabled])",
            sprites: "#charName",
          }[id],
        ),
      ).toBeVisible();
      await frame.locator("body").evaluate(
        () =>
          new Promise((resolve) => {
            if (document.readyState === "complete") resolve();
            else window.addEventListener("load", resolve, { once: true });
          }),
      );
      expect(await page.locator("#editor-frame").getAttribute("src")).toMatch(
        /^\.\//,
      );
      page.once("dialog", (dialog) => dialog.accept());
      await page.locator("#back-home").click();
    }
    expect(errors).toEqual([]);
    expect(failedRequests).toEqual([]);
  });
}

test("still opens tools when browser storage is unavailable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Storage blocked");
      },
    });
  });
  await page.goto("/");
  await page.locator('[data-favorite="notes"]').click();
  await expect(page.locator('[data-favorite="notes"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator('.sidebar [data-nav="sprites"]').click();
  await expect(
    page.frameLocator("#editor-frame").locator("#charName"),
  ).toBeVisible();
});

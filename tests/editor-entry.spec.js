import { test, expect } from "@playwright/test";

test.setTimeout(60000);
for (const id of ["character", "notes", "sprites", "stages", "hud"]) {
  test(`${id} shows loading on first entry and every cached return`, async ({
    page,
  }) => {
    await page.goto("/");
    for (let i = 0; i < 2; i++) {
      // Keep a record even when a warm transition completes between browser calls.
      await page.evaluate(() => {
        window.entries = [];
        window.entryObserver?.disconnect();
        window.entryObserver = new MutationObserver((records) => {
          for (const record of records)
            for (const node of record.addedNodes)
              if (node.nodeType === 1 && node.matches(".editor-entry"))
                window.entries.push(node.textContent);
        });
        window.entryObserver.observe(document.querySelector("#main"), {
          childList: true,
        });
      });
      await page.locator(`[data-workspace-tab="${id}"]`).click();
      await expect
        .poll(() => page.evaluate(() => window.entries.length))
        .toBe(1);
      await expect(page.locator(".editor-entry")).toHaveCount(0, {
        timeout: 30000,
      });
      const editor = page.locator(`funk-editor[data-editor="${id}"]`);
      expect(await editor.evaluate((e) => e.ready && !e.inert)).toBe(true);
      await expect(page.locator("#main")).not.toHaveAttribute("aria-busy");
      await page.locator('[data-workspace-tab="home"]').click();
    }
  });
}

test("a slow editor never leaves a stale loader after rapid navigation", async ({
  page,
}) => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/src/editors/stages.js", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/");
  await page.locator('[data-workspace-tab="stages"]').click();
  await expect(page.getByRole("progressbar")).toBeVisible();
  await expect(page.locator("#main")).toHaveAttribute("aria-busy", "true");
  await page.locator('[data-workspace-tab="sprites"]').click();
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  await expect(page.locator("funk-editor")).toHaveAttribute(
    "data-editor",
    "sprites",
  );
  release();
  await page.locator('[data-workspace-tab="home"]').click();
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  await expect(page.locator(".tool-card")).toHaveCount(5);
  await page.locator('[data-workspace-tab="stages"]').click();
  await expect(page.locator(".editor-entry")).toHaveCount(0, {
    timeout: 30000,
  });
  await expect(
    page.locator('funk-editor[data-editor="stages"]').locator("canvas").first(),
  ).toBeVisible();
});

test("a failed engine dismisses loading and its retry can complete", async ({
  page,
}) => {
  await page.route("**/src/editors/sprites.js", (route) => route.abort());
  await page.goto("/");
  await page.locator('[data-workspace-tab="sprites"]').click();
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  const host = page.locator("funk-editor");
  await expect(host.getByText("No se pudo iniciar el editor.")).toBeVisible();
  await page.unroute("**/src/editors/sprites.js");
  await host.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  await expect(host.locator("#charName")).toBeVisible();
  expect(await host.evaluate((e) => e.ready && !e.inert)).toBe(true);
});

test("Stages draws while the three parked editor sessions do not consume canvas frames", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => {
    window.editorPaints = { character: 0, notes: 0, sprites: 0, stages: 0 };
    for (const method of ["drawImage", "fillRect"]) {
      const original = CanvasRenderingContext2D.prototype[method];
      CanvasRenderingContext2D.prototype[method] = function (...args) {
        const key = this.canvas.getRootNode().host?.dataset.editor;
        if (key) window.editorPaints[key]++;
        return original.apply(this, args);
      };
    }
  });
  for (const id of ["character", "notes", "sprites", "stages"]) {
    await page.locator(`[data-workspace-tab="${id}"]`).click();
    await expect(page.locator(".editor-entry")).toHaveCount(0, {
      timeout: 30000,
    });
    expect(await page.locator("funk-editor").evaluate((e) => e.ready)).toBe(
      true,
    );
  }
  await page
    .locator("funk-editor")
    .getByRole("button", { name: "Probar", exact: true })
    .click();
  const start = await page.evaluate(() => ({ ...window.editorPaints }));
  await expect
    .poll(() => page.evaluate(() => window.editorPaints.stages))
    .toBeGreaterThan(start.stages + 2);
  const end = await page.evaluate(() => ({ ...window.editorPaints }));
  for (const id of ["character", "notes", "sprites"])
    expect(end[id]).toBe(start[id]);
});

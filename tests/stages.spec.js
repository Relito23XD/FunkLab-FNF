import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import JSZip from "jszip";

test.setTimeout(60000);
async function openStages(page) {
  await page.locator('[data-workspace-tab="stages"]').click();
  const host = page.locator('funk-editor[data-editor="stages"]');
  await expect(host.locator("canvas").first()).toBeVisible();
  // The original boot routine restores IndexedDB or prepares its local demo.
  if (
    await host
      .getByRole("button", { name: "Personaje extra", exact: true })
      .count()
  )
    await expect(
      host.getByRole("button", { name: "Personaje extra", exact: true }),
    ).toBeEnabled();
  return host;
}
async function stageName(host, value) {
  await host.getByRole("button", { name: "Escenario", exact: true }).click();
  const input = host
    .getByText("Nombre del escenario", { exact: true })
    .locator("..")
    .locator("input");
  await input.fill(value);
  await input.press("Enter");
  return input;
}
async function expectStageName(host, value, negate = false) {
  await host.getByRole("button", { name: "Escenario", exact: true }).click();
  const input = host
    .getByText("Nombre del escenario", { exact: true })
    .locator("..")
    .locator("input");
  if (negate) await expect(input).not.toHaveValue(value);
  else await expect(input).toHaveValue(value);
}
async function downloadedBytes(download) {
  return readFileSync(await download.path());
}

test("Stages loads lazily, uses gray chrome and leaves scene artwork in color", async ({
  page,
}) => {
  const requests = [],
    errors = [];
  page.on("request", (r) => requests.push(r.url()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  expect(requests.some((url) => /editors\/stages\./.test(url))).toBe(false);
  const host = await openStages(page);
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(host.locator("header")).toHaveCount(0);
  await expect(
    host.getByText("Psych Stage Studio", { exact: true }),
  ).toHaveCount(0);
  await expect(
    host.getByRole("button", { name: "Rect", exact: true }),
  ).toBeVisible();
  await expect(
    host.getByRole("button", { name: "Exportar", exact: true }).first(),
  ).toBeVisible();
  const styles = await host.evaluate((host) => {
    const root = host.shadowRoot;
    const controls = getComputedStyle(
      root.querySelector(
        '[role="toolbar"][aria-label="Controles del escenario"]',
      ),
    );
    const canvas = [...root.querySelectorAll("canvas")].find(
      (c) => c.width > 300,
    );
    const context = canvas.getContext("2d");
    const colors = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let colored = 0;
    for (let i = 0; i < colors.length; i += 40)
      if (
        Math.max(colors[i], colors[i + 1], colors[i + 2]) -
          Math.min(colors[i], colors[i + 1], colors[i + 2]) >
        40
      )
        colored++;
    return {
      background: controls.backgroundColor,
      font: controls.fontFamily,
      filter: getComputedStyle(canvas).filter,
      colored,
    };
  });
  const rgb = styles.background.match(/\d+/g).map(Number);
  expect(rgb[0]).toBe(rgb[1]);
  expect(rgb[1]).toBe(rgb[2]);
  expect(styles.font).toContain("Freckle Face");
  expect(styles.filter).toBe("none");
  expect(styles.colored).toBeGreaterThan(100);
  await page.locator('[data-workspace-tab="home"]').click();
  await expect(page.locator(".tool-card")).toHaveCount(3);
  await expect(page.locator("#main button,#main a")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Erect badges stay light blue while the rest of Stages stays neutral", async ({
  page,
}) => {
  await page.goto("/");
  const host = await openStages(page);
  await host.getByRole("button", { name: "Escenario", exact: true }).click();
  const badges = host.locator(".pss-erect-badge");
  await expect(badges.first()).toBeAttached();
  const colors = await badges.evaluateAll((nodes) =>
    nodes.map((node) => ({
      text: node.textContent.trim(),
      background: getComputedStyle(node).backgroundColor,
      color: getComputedStyle(node).color,
    })),
  );
  expect(colors.length).toBeGreaterThan(1);
  for (const badge of colors) {
    expect(badge.text).toBe("Erect");
    expect(badge.background).toBe("rgb(155, 220, 255)");
    expect(badge.color).toBe("rgb(16, 44, 60)");
  }
});

test("original stage editing, undo, project save/open and Psych ZIP export work natively", async ({
  page,
}) => {
  await page.goto("/");
  const host = await openStages(page);
  await stageName(host, "gray stage");
  await expectStageName(host, "gray_stage");
  // Typing in a shadow-root input must not activate the space/play shortcut.
  await expect(
    host.getByRole("button", { name: "Probar", exact: true }),
  ).toBeVisible();
  await host
    .getByRole("button", { name: "Deshacer (Ctrl+Z)", exact: true })
    .click();
  await expectStageName(host, "gray_stage", true);
  await host
    .getByRole("button", { name: "Rehacer (Ctrl+Y)", exact: true })
    .click();
  await expectStageName(host, "gray_stage");
  await host.getByRole("button", { name: "Rect", exact: true }).click();
  await host
    .getByRole("button", { name: "Exportar", exact: true })
    .first()
    .click();
  const saveEvent = page.waitForEvent("download");
  await host
    .getByRole("button", { name: "Guardar proyecto", exact: true })
    .click();
  const saved = await saveEvent;
  expect(saved.suggestedFilename()).toBe("gray_stage.psychstage");
  const bytes = await downloadedBytes(saved);
  const project = JSON.parse(bytes.toString());
  expect(project.format).toBe("psych-stage-studio");
  expect(project.project.settings.name).toBe("gray_stage");
  expect(project.project.layers.some((l) => l.kind === "square")).toBe(true);
  const zipEvent = page.waitForEvent("download");
  await host
    .getByRole("button", { name: "Descargar ZIP (gray_stage)", exact: true })
    .click();
  const zip = await JSZip.loadAsync(await downloadedBytes(await zipEvent));
  const paths = Object.keys(zip.files);
  expect(paths.some((p) => /stages\/gray_stage\.json$/.test(p))).toBe(true);
  expect(paths.some((p) => /stages\/gray_stage\.lua$/.test(p))).toBe(true);
  expect(paths.some((p) => /images\/.+\.png$/.test(p))).toBe(true);
  const json = JSON.parse(
    await zip
      .file(paths.find((p) => /stages\/gray_stage\.json$/.test(p)))
      .async("string"),
  );
  expect(json.objects).toBeUndefined(); // Original engine's Psych 1.0 startup compatibility.
  await stageName(host, "temporary");
  await host
    .getByRole("button", { name: "Exportar", exact: true })
    .first()
    .click();
  await host
    .locator('input[type=file][accept=".psychstage,.json"]')
    .setInputFiles({
      name: "gray_stage.psychstage",
      mimeType: "application/json",
      buffer: bytes,
    });
  await expectStageName(host, "gray_stage");
});

test("stage sessions and canvas playback survive navigation without running in other tabs", async ({
  page,
}) => {
  await page.goto("/");
  const host = await openStages(page);
  await stageName(host, "session_stage");
  await host.evaluate((host) => {
    const canvas = [...host.shadowRoot.querySelectorAll("canvas")].find(
      (c) => c.width > 300,
    );
    const ctx = canvas.getContext("2d"),
      original = ctx.fillRect;
    window.stagePaints = 0;
    ctx.fillRect = function (...args) {
      window.stagePaints++;
      return original.apply(this, args);
    };
  });
  await host.getByRole("button", { name: "Probar", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.stagePaints))
    .toBeGreaterThan(2);
  await page.locator('[data-workspace-tab="home"]').click();
  const parked = await page.evaluate(() => window.stagePaints);
  await page.keyboard.press("Space");
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.stagePaints)).toBe(parked);
  await openStages(page);
  await expectStageName(host, "session_stage");
  await expect(
    host.getByRole("button", { name: "Detener", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.stagePaints))
    .toBeGreaterThan(parked);
});

for (const entry of ["index.html", "dist/index.html"]) {
  test(`Stages opens directly from ${entry} with no iframe or server`, async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(pathToFileURL(resolve(entry)).href);
    const host = await openStages(page);
    await expect(
      host.getByRole("button", { name: "Rect", exact: true }),
    ).toBeVisible();
    await stageName(host, "local_stage");
    await expectStageName(host, "local_stage");
    expect(errors).toEqual([]);
  });
}

test("Stage source stays searchable from the existing tool search", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#open-search").click();
  await page.locator("#search-input").fill("escenarios");
  await page.locator('[data-search-open="stages"]').click();
  await expect(
    page.locator('funk-editor[data-editor="stages"] canvas').first(),
  ).toBeVisible();
});

test.describe("Stages on Android-sized touch screens", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  test("keeps its original bottom panels and fits the FunkLab workspace", async ({
    page,
  }) => {
    await page.goto("/");
    const host = await openStages(page);
    const nav = host.locator("nav");
    for (const name of [
      "Capas",
      "Editar",
      "Escenario",
      "Recursos",
      "Exportar",
    ]) {
      await nav.getByRole("button", { name, exact: true }).tap();
      await expect(
        host.getByRole("button", { name: "Cerrar", exact: true }),
      ).toBeVisible();
    }
    await expect(
      host.getByRole("button", { name: "Guardar proyecto", exact: true }),
    ).toBeAttached();
    const bounds = await host.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(391);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(844);
    const scroll = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
      innerHeight,
    }));
    expect(scroll.width).toBeLessThanOrEqual(390);
    expect(scroll.height).toBeLessThanOrEqual(scroll.innerHeight);
  });
});

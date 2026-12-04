import { decodeProject, editorReady } from "./project-helpers.js";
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
  await editorReady(page);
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
  // The old website-name strip is gone; the new header is project navigation.
  await expect(host.locator(".studio-stage-project")).toBeVisible();
  await expect(host.locator(".studio-stage-document strong")).not.toBeEmpty();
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
      background: getComputedStyle(host).backgroundColor,
      font: controls.fontFamily,
      filter: getComputedStyle(canvas).filter,
      colored,
    };
  });
  const rgb = styles.background.match(/\d+/g).map(Number);
  expect(Math.max(...rgb) - Math.min(...rgb)).toBeLessThan(8);
  expect(styles.font).toContain("Tiny5 Duo");
  expect(styles.filter).toBe("none");
  expect(styles.colored).toBeGreaterThan(100);
  await page.locator('[data-workspace-tab="home"]').click();
  await expect(page.locator(".tool-card")).toHaveCount(4);
  await expect(page.locator("#main button,#main a")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Erect badges stay light blue while the rest of Stages stays neutral", async ({
  page,
}) => {
  await page.goto("/");
  const host = await openStages(page);
  await host.getByRole("button", { name: "Biblioteca", exact: true }).click();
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
  await host.getByLabel("Panel de Stages").selectOption("import");
  const saveEvent = page.waitForEvent("download");
  await host
    .getByRole("button", { name: "Guardar proyecto", exact: true })
    .click();
  const saved = await saveEvent;
  expect(saved.suggestedFilename()).toBe("gray_stage.funklab");
  const bytes = await downloadedBytes(saved);
  const project = decodeProject(bytes.toString());
  expect(project.format).toBe("psych-stage-studio");
  expect(project.project.settings.name).toBe("gray_stage");
  expect(project.project.layers.some((l) => l.kind === "square")).toBe(true);
  await host.getByLabel("Panel de Stages").selectOption("export");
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
  await host.getByLabel("Panel de Stages").selectOption("import");
  await host
    .locator('input[type=file][accept=".funklab,.json"]')
    .setInputFiles({
      name: "gray_stage.funklab",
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
    await host.getByLabel("Panel de Stages").selectOption("import");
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

test("paused scene cache reuses static layers, preserves pixels and bypasses special effects", async ({
  page,
}) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const { PausedSceneCache } =
      await import("/src/stages/src/lib/pausedSceneCache.ts");
    const cached = document.createElement("canvas"),
      reference = document.createElement("canvas");
    for (const c of [cached, reference]) {
      c.width = 96;
      c.height = 64;
    }
    const ctx = cached.getContext("2d"),
      ref = reference.getContext("2d");
    const cache = new PausedSceneCache();
    const layer = {};
    const item = (id, x, color) => ({
      id,
      layer,
      blend: "source-over",
      box: new DOMMatrix([1, 0, 0, 1, x, 0]),
      fill: color,
    });
    let calls = 0;
    const paint = (g, d) => {
      calls++;
      g.save();
      g.setTransform(d.box);
      g.fillStyle = d.fill;
      g.fillRect(0, 0, 35, 60);
      g.restore();
    };
    const items = [
      item("a", 0, "#ff0088"),
      item("selected", 20, "#00ff99"),
      item("b", 50, "#0000ff"),
    ];
    cache.draw(ctx, items, "selected", 96, 64, 1, "nitido", paint);
    const first = calls;
    const moved = items.map((d) => ({
      ...d,
      box: new DOMMatrix(d.box.toString()),
    }));
    moved[1].box.e += 8;
    calls = 0;
    ctx.clearRect(0, 0, 96, 64);
    cache.draw(ctx, moved, "selected", 96, 64, 1, "nitido", paint);
    const repeat = calls;
    for (const d of moved) paint(ref, d);
    const a = ctx.getImageData(0, 0, 96, 64).data,
      b = ref.getImageData(0, 0, 96, 64).data;
    const equal = a.every((v, i) => v === b[i]);
    moved[0] = { ...moved[0], fill: "#ffffff" };
    calls = 0;
    cache.draw(ctx, moved, "selected", 96, 64, 1, "nitido", paint);
    const invalidated = calls;
    moved[0] = { ...moved[0], blend: "multiply" };
    calls = 0;
    cache.draw(ctx, moved, "selected", 96, 64, 1, "nitido", paint);
    const fallback = calls;
    return { first, repeat, equal, invalidated, fallback };
  });
  expect(result).toEqual({
    first: 3,
    repeat: 1,
    equal: true,
    invalidated: 2,
    fallback: 3,
  });
});

test.describe("HiDPI interaction", () => {
  test.use({ deviceScaleFactor: 2 });
  test("coalesced dragging keeps the final position, undo and sharpness after release", async ({
    page,
  }) => {
    await page.goto("/");
    const host = await openStages(page);
    await expect(page.locator(".editor-entry")).toHaveCount(0);
    await host.getByRole("button", { name: "Rect", exact: true }).click();
    const canvas = host.locator("canvas.touch-none");
    const box = await canvas.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    // Export snapshots avoid coupling the test to the inspector's layout/labels.
    const save = async () => {
      await host
        .getByRole("button", { name: "Exportar", exact: true })
        .first()
        .click();
      await host.getByLabel("Panel de Stages").selectOption("import");
      const event = page.waitForEvent("download");
      await host
        .getByRole("button", { name: "Guardar proyecto", exact: true })
        .click();
      const project = decodeProject(
        (await downloadedBytes(await event)).toString(),
      ).project;
      return project.layers.find((l) => l.name === "rect");
    };
    const before = await save();
    await page.mouse.move(x, y);
    await page.mouse.down();
    // A burst in one task must be coalesced, but its release position must not be lost.
    await canvas.evaluate(
      (c, { x, y }) => {
        for (let i = 1; i <= 100; i++)
          c.dispatchEvent(
            new PointerEvent("pointermove", {
              bubbles: true,
              composed: true,
              pointerId: 1,
              clientX: x + i * 0.6,
              clientY: y + i * 0.2,
              buttons: 1,
            }),
          );
      },
      { x, y },
    );
    await expect
      .poll(() => canvas.evaluate((c) => c.width / c.clientWidth))
      .toBeCloseTo(1.5, 1);
    await page.mouse.move(x + 60, y + 20);
    await page.mouse.up();
    const after = await save();
    expect(after.x).toBeGreaterThan(before.x);
    expect(after.y).toBeGreaterThan(before.y);
    await host
      .getByRole("button", { name: "Deshacer (Ctrl+Z)", exact: true })
      .click();
    const undone = await save();
    expect(undone.x).toBe(before.x);
    expect(undone.y).toBe(before.y);
    const resolution = await canvas.evaluate((c) => ({
      ratio: c.width / c.clientWidth,
      dpr: Math.min(devicePixelRatio, 2.5),
    }));
    expect(resolution.ratio).toBeCloseTo(resolution.dpr, 1);
  });
});

test("secondary previews pause during gestures, offscreen and outside Stages", async ({
  page,
}) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const lifecycle = await import("/src/stages/src/workspace-host.ts");
    const { startPreviewLoop } =
      await import("/src/stages/src/lib/previewLoop.ts");
    const host = document.createElement("div");
    host.style.cssText =
      "position:fixed;top:0;left:0;width:40px;height:40px;z-index:100";
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 40;
    canvas.style.cssText = "width:40px;height:40px";
    host.attachShadow({ mode: "open" }).append(canvas);
    document.body.append(host);
    lifecycle.setStageHost(host);
    let draws = 0;
    const stop = startPreviewLoop(canvas, () => draws++);
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    for (let i = 0; i < 20 && draws < 2; i++) await delay(30);
    const running = draws >= 2;
    lifecycle.setStageInteracting(true);
    const dragging = draws;
    await delay(100);
    const gesturePaused = draws === dragging;
    lifecycle.setStageInteracting(false);
    await delay(100);
    const resumed = draws > dragging;
    host.style.top = "-10000px";
    await delay(80);
    const outside = draws;
    await delay(100);
    const offscreenPaused = draws === outside;
    host.style.top = "0";
    await delay(100);
    host.remove();
    document.dispatchEvent(new Event(lifecycle.STAGE_VISIBILITY));
    const parked = draws;
    await delay(100);
    const parkedPaused = draws === parked;
    stop();
    document.body.append(host);
    document.dispatchEvent(new Event(lifecycle.STAGE_VISIBILITY));
    await delay(100);
    const disposed = draws === parked;
    host.remove();
    return {
      running,
      gesturePaused,
      resumed,
      offscreenPaused,
      parkedPaused,
      disposed,
    };
  });
  expect(result).toEqual({
    running: true,
    gesturePaused: true,
    resumed: true,
    offscreenPaused: true,
    parkedPaused: true,
    disposed: true,
  });
});

test.describe("Stages touch gestures", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  test("coalescing preserves two-finger pinch zoom", async ({ page }) => {
    await page.goto("/");
    const host = await openStages(page);
    await expect(page.locator(".editor-entry")).toHaveCount(0);
    const zoom = host
      .locator("span")
      .filter({ hasText: /^\d+%$/ })
      .first();
    const before = parseInt(await zoom.textContent());
    const canvas = host.locator("canvas.touch-none");
    const box = await canvas.boundingBox();
    const cx = box.x + box.width / 2,
      cy = box.y + box.height / 2;
    const client = await page.context().newCDPSession(page);
    const points = (distance) => [
      { x: cx - distance, y: cy, id: 1 },
      { x: cx + distance, y: cy, id: 2 },
    ];
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: points(30),
    });
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: points(60),
    });
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect
      .poll(async () => parseInt(await zoom.textContent()))
      .toBeGreaterThan(before);
  });
});

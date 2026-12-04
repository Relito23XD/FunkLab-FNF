import { test, expect } from "@playwright/test";
async function editor(page, key) {
  await page.locator(`[data-workspace-tab=${key}]`).click();
  const h = page.locator(`funk-editor[data-editor=${key}]`);
  await expect.poll(() => h.evaluate((e) => e.ready)).toBe(true);
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  return h;
}
test("Home has a genuinely new asymmetric gallery with original art and no extra navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const cards = page.locator(".tool-card");
  await expect(cards).toHaveCount(5);
  const hero = await cards.first().boundingBox(),
    small = await cards.nth(1).boundingBox();
  expect(hero.height).toBeGreaterThan(small.height * 1.8);
  expect(small.x).toBeGreaterThan(hero.x + hero.width);
  await expect(page.locator("#main button,#main a")).toHaveCount(0);
  await expect(page.locator(".studio-eyebrow")).toHaveText(
    "FUNKLAB · ESTUDIO CREATIVO",
  );
});
test("new editor composition separates the project strip, list, canvas and inspector into cards", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  for (const [key, left, center, right] of [
    ["character", ".left-panel", ".center", ".right-panel"],
    ["sprites", ".left", ".center", ".right"],
    ["hud", ".hud-layers", ".hud-center", ".hud-properties"],
    [
      "stages",
      "aside.fl-panel:first-child",
      "main",
      "aside.fl-panel:last-child",
    ],
  ]) {
    const h = await editor(page, key);
    await expect(h.locator('link[href="./src/studio-design.css"]')).toHaveCount(
      1,
    );
    const a = await h.locator(left).boundingBox(),
      b = await h.locator(center).boundingBox(),
      c = await h.locator(right).boundingBox();
    expect(b.x - (a.x + a.width), key).toBeGreaterThanOrEqual(10);
    expect(c.x - (b.x + b.width), key).toBeGreaterThanOrEqual(10);
    await expect(h.locator(left)).toHaveCSS("border-radius", "14px");
    await expect(h.locator(center)).toHaveCSS("border-radius", "14px");
    expect(c.width, key).toBeLessThanOrEqual(315);
  }
  const n = await editor(page, "notes");
  const lib = await n.locator(".library").boundingBox(),
    props = await n.locator(".inspector").boundingBox();
  expect(props.x - (lib.x + lib.width)).toBeGreaterThanOrEqual(10);
  await expect(n.locator(".library")).toHaveCSS("border-radius", "14px");
});
test("Stages layer names use the recovered label width; actions remain keyboard reachable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const h = await editor(page, "stages"),
    layer = h.locator(".fl-layer").first();
  await expect(layer.locator(".truncate").first()).toBeVisible();
  expect(
    await layer
      .locator(".truncate")
      .first()
      .evaluate((e) => e.parentElement.clientWidth),
  ).toBeGreaterThan(100);
  const action = layer.getByTitle("Editar propiedades");
  await action.focus();
  await expect(layer.locator(".studio-layer-actions")).toHaveCSS(
    "opacity",
    "1",
  );
  await action.press("Enter");
  await expect(
    h.getByRole("button", { name: "Posición y tamaño", exact: true }),
  ).toBeVisible();
});
test("character entry waits for its initial atlas before allowing property edits", async ({
  page,
}) => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let requested;
  const firstAtlas = new Promise((resolve) => {
    requested = resolve;
  });
  await page.route("**/src/editors/resources/*.js", async (route) => {
    requested();
    await gate;
    await route.continue();
  });
  try {
    await page.goto("/");
    await page.locator("[data-workspace-tab=character]").click();
    await firstAtlas;
    const h = page.locator("funk-editor[data-editor=character]");
    await expect(page.locator(".editor-entry")).toBeVisible();
    expect(await h.evaluate((e) => !!e.ready)).toBe(false);
    release();
    await expect.poll(() => h.evaluate((e) => e.ready)).toBe(true);
    await expect(page.locator(".editor-entry")).toHaveCount(0);
    await expect(h.locator("#charName")).toHaveValue("Boyfriend");
    await h
      .locator("#characterProps summary")
      .filter({ hasText: "Cámara" })
      .click();
    await h.locator("#camX").fill("37");
    await h.locator("#camX").press("Tab");
    await page.locator("#workflow-mode").click();
    await expect(h.locator("#camX")).toHaveValue("37");
  } finally {
    release();
  }
});

for (const width of [1440, 390]) {
  test(`Notes uses a four-lane resource gallery with every piece reachable at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const h = await editor(page, "notes");
    await expect(h.locator(".studio-notes-modes .view-nav")).toBeVisible();
    expect(await h.locator(".topbar .view-nav").count()).toBe(0);
    await expect(h.locator("#matrix .card")).toHaveCount(24);
    const columns = await h
      .locator("#matrix")
      .evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(" "));
    expect(columns).toHaveLength(4);
    await expect(h.locator("#matrix .rowhead").first()).toHaveCSS(
      "grid-column",
      "1 / -1",
    );
    await expect(h.locator("#matrix .row-kicker").first()).toBeHidden();
    const last = h.locator("#matrix .card").last();
    await last.scrollIntoViewIfNeeded();
    await last.click();
    await expect(h.locator(".inspector")).toBeVisible();
    await expect(h.locator("#selectionName")).not.toHaveText(
      "Selecciona una pieza",
    );
    await expect(
      h.locator("#inspectorControls input[type=number]").first(),
    ).toBeVisible();
    if (width < 761) await h.locator("[data-panel-target=canvas]").click();
    await h.locator("[data-view=splash]").click();
    await expect(h.locator("#matrix .card")).toHaveCount(8);
    expect(
      await h
        .locator("#matrix")
        .evaluate(
          (e) => getComputedStyle(e).gridTemplateColumns.split(" ").length,
        ),
    ).toBe(4);
  });
  test(`Stages camera and playback controls are docked outside the drawing area at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const h = await editor(page, "stages");
    const c = await h.locator("canvas").first().boundingBox(),
      tools = await h.locator(".studio-stage-canvasbar").boundingBox(),
      transport = await h.locator(".studio-stage-transport").boundingBox();
    expect(tools.y + tools.height).toBeLessThanOrEqual(c.y + 1);
    expect(transport.y).toBeGreaterThanOrEqual(c.y + c.height - 1);
    await h.getByRole("button", { name: "Probar", exact: true }).click();
    await expect(
      h.getByRole("button", { name: "Detener", exact: true }),
    ).toBeVisible();
    await h.getByRole("button", { name: "Detener", exact: true }).click();
    if (width < 1024) {
      await h.getByRole("button", { name: "Capas", exact: true }).click();
      await expect(h.locator(".pss-sheet")).toBeVisible();
      await h
        .getByRole("button", { name: "Expandir panel", exact: true })
        .click();
      expect(
        (await h.locator("canvas").first().boundingBox()).height,
      ).toBeGreaterThan(25);
      await h.getByRole("button", { name: "Cerrar", exact: true }).click();
      await expect(h.locator(".studio-stage-canvasbar")).toBeVisible();
    } else {
      await expect(h.locator(".studio-stage-project")).toBeVisible();
      await expect(
        h.locator("aside.fl-panel:last-child .fl-panel-tabs"),
      ).toHaveCount(0);
      await h.getByRole("button", { name: "Escenario", exact: true }).click();
      await expect(
        h.getByText("Nombre del escenario", { exact: true }),
      ).toBeVisible();
    }
  });
}
test("editor heading hints have no decorative step numbers", async ({
  page,
}) => {
  await page.goto("/");
  for (const key of ["character", "sprites", "notes", "hud"]) {
    const h = await editor(page, key);
    for (const text of await h
      .locator(
        ".workflow-hint strong,#pieces,.inspector .panel-title,.hud-layers>.hint",
      )
      .allTextContents())
      expect(text).not.toMatch(/^\s*\d+\s*·/);
    if (key === "notes")
      expect(
        await h
          .locator("#pieces")
          .evaluate((e) => getComputedStyle(e, "::before").content),
      ).toBe("none");
  }
});

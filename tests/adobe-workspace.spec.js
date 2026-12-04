import { test, expect } from "@playwright/test";
async function open(page, key) {
  await page.locator(`[data-workspace-tab=${key}]`).click();
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  const h = page.locator(`funk-editor[data-editor=${key}]`);
  await expect.poll(() => h.evaluate((e) => e.ready)).toBe(true);
  return h;
}
for (const [width, height] of [
  [1366, 768],
  [375, 667],
  [390, 844],
])
  test(`Notes modes fit without scrolling or clipped controls at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const h = await open(page, "notes");
    const fits = async () => {
      const overflow = await h.evaluate((h) =>
        [
          ...h.shadowRoot.querySelectorAll(
            ".native-body,.shell,main,[data-panel],.edit-layout,.library,.matrix-wrap,.matrix,.inspector-body,.panel-content,.sheet-wrap,.guide",
          ),
        ]
          .filter((e) => e.clientWidth && e.clientHeight)
          .filter(
            (e) =>
              e.scrollWidth > e.clientWidth + 2 ||
              e.scrollHeight > e.clientHeight + 2,
          )
          .map((e) => e.className),
      );
      expect(overflow).toEqual([]);
    };
    for (const view of [
      "edit",
      "splash",
      "pixelNote",
      "pixelSplash",
      "play",
      "atlas",
      "help",
    ]) {
      if (view.startsWith("pixel"))
        await h
          .locator("[data-workflow-group=notes-pixel]")
          .evaluate((e) => (e.open = true));
      await h.locator(`[data-view=${view}]`).click();
      await fits();
      if (view === "edit" || view === "pixelNote") {
        const wrap = await h.locator(".matrix-wrap").boundingBox();
        for (const card of await h.locator("#matrix .card").all()) {
          const r = await card.boundingBox();
          expect(r.y + r.height).toBeLessThanOrEqual(wrap.y + wrap.height + 1);
          expect(r.height).toBeGreaterThan(20);
        }
        if (width < 761) {
          await h.locator("[data-panel-target=right]").click();
          await fits();
          await expect(
            h.getByRole("button", { name: "Restaurar pieza", exact: true }),
          ).toBeInViewport();
          await h.locator("[data-panel-target=canvas]").click();
        }
      }
      if (view === "atlas") {
        await expect(h.locator("#btnPng")).toBeVisible();
        await h.locator(".coordinates>summary").click();
        await expect(h.locator("#coordTable tbody tr:visible")).toHaveCount(4);
        await fits();
        await h
          .locator('nav[aria-label="Coordenadas del atlas"]')
          .getByText("Siguiente →", { exact: true })
          .click();
        await fits();
      }
      if (view === "help")
        for (let i = 0; i < 4; i++) {
          await expect(h.locator(".guide li:visible")).toHaveCount(1);
          await h
            .locator('nav[aria-label="Pasos de instalación"]')
            .getByText("Siguiente →", { exact: true })
            .click();
          await fits();
        }
    }
  });
test("only four tools remain; Stages no longer exposes credits", async ({
  page,
}) => {
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("/");
  await expect(page.locator(".tool-card")).toHaveCount(4);
  await expect(page.locator("[data-workspace-tab=hud]")).toHaveCount(0);
  await expect(page.locator("#main")).not.toContainText("HUD");
  const h = await open(page, "stages");
  await expect(
    h.getByRole("button", { name: "Créditos", exact: true }),
  ).toHaveCount(0);
  expect(
    requests.some((u) => u.includes("/hud") || u.includes("credits")),
  ).toBe(false);
});
for (const width of [1440, 375])
  test(`music is in the top strip and its popover fits at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(
      page.locator(".simple-navigation #music-toggle"),
    ).toBeVisible();
    const t = await page.locator("#music-toggle").boundingBox();
    expect(t.y).toBeLessThan(60);
    expect(t.x).toBeGreaterThan(width / 3);
    await page.locator("#music-toggle").click();
    await expect(page.locator("#music-panel")).toBeInViewport({ ratio: 1 });
    const p = await page.locator("#music-panel").boundingBox();
    expect(p.y).toBeGreaterThanOrEqual(t.y + t.height);
    expect(p.y).toBeLessThan(100);
    await expect(page.locator("#music-play")).toBeVisible();
    await expect(page.locator("#music-volume")).toBeVisible();
  });
test("buttons and fonts are shared, primary exports are blue, scrollbars stay gray even on hover", async ({
  page,
}) => {
  await page.goto("/");
  for (const [key, selector] of [
    ["character", "#export"],
    ["notes", "#btnZip"],
    ["sprites", ".toolbar button[data-act=gen-zip]"],
    ["stages", ".fl-variant-primary"],
  ]) {
    const h = await open(page, key),
      button = h.locator(selector).first();
    await expect(button).toHaveCSS("background-color", "rgb(77, 131, 213)");
    await expect(button).toHaveCSS("border-radius", "5px");
    await expect(button).toHaveCSS("font-family", /Tiny5 Duo/);
    await expect(button).toHaveCSS(
      "scrollbar-color",
      "rgb(102, 105, 112) rgb(39, 40, 44)",
    );
    await button.hover();
    expect(
      await button.evaluate(
        (e) =>
          getComputedStyle(e, "::-webkit-scrollbar-thumb:hover")
            .backgroundColor,
      ),
    ).not.toBe("rgb(155, 220, 255)");
  }
});

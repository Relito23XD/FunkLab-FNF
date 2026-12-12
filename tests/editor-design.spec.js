import { test, expect } from "@playwright/test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const editors = ["character", "notes", "sprites", "stages"];
async function open(page, key) {
  await page.locator(`[data-workspace-tab=${key}]`).click();
  const h = page.locator(`funk-editor[data-editor=${key}]`);
  await expect.poll(() => h.evaluate((e) => e.ready)).toBe(true);
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  return h;
}
const buttonSelectors = {
  character: "#save",
  notes: "[data-project-save]",
  sprites: "[data-project-save]",
  stages: ".fl-variant-soft",
};
const headers = {
  character: ".workspace-bar",
  notes: ".topbar",
  sprites: ".topbar",
  stages: ".fl-panel-tabs",
};
const panels = {
  character: ".left-panel",
  notes: ".library",
  sprites: ".left",
  stages: ".fl-panel",
};
for (const url of ["/", "index.html", "dist/index.html"])
  test(`four editors share chrome and controls in ${url}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(url === "/" ? url : pathToFileURL(resolve(url)).href);
    for (const key of editors) {
      const h = await open(page, key);
      await expect(
        h.locator(
          `link[href="./src/${key === "notes" ? "notes-workspace" : "editor-theme"}.css"]`,
        ),
      ).toHaveCount(1);
      const button = h.locator(buttonSelectors[key]).first();
      await expect(button).toHaveCSS("background-color", "rgb(52, 53, 60)");
      await expect(button).toHaveCSS("border-radius", "11px");
      await expect(button).toHaveCSS("font-size", "13px");
      await expect(button).toHaveCSS("font-family", /Tiny5 Duo/);
      await expect(h.locator(headers[key]).first()).toHaveCSS(
        "background-color",
        key === "stages" ? "rgb(48, 50, 55)" : "rgb(66, 68, 74)",
      );
      await expect(h.locator(panels[key]).first()).toHaveCSS(
        "background-color",
        "rgb(32, 33, 37)",
      );
      expect((await h.boundingBox()).width).toBe(1440);
    }
  });
test("active tabs and selected layers have the same neutral highlight", async ({
  page,
}) => {
  await page.goto("/");
  for (const [key, selector] of [
    ["character", ".property-tabs button.active"],
    ["notes", ".view-nav button[aria-current=page]"],
    ["stages", ".fl-tab.fl-selected"],
  ]) {
    const h = await open(page, key);
    await expect(h.locator(selector).first()).toHaveCSS(
      "background-color",
      key === "character" ? "rgb(208, 211, 219)" : "rgb(59, 62, 71)",
    );
    await expect(h.locator(selector).first()).toHaveCSS(
      "color",
      key === "character" ? "rgb(32, 33, 38)" : "rgb(241, 242, 244)",
    );
  }
});
test("shared controls remain touch-sized and panel switches work on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  for (const key of editors) {
    const h = await open(page, key);
    const button = h
      .locator(
        key === "stages" ? ".fl-toolbar .fl-button" : buttonSelectors[key],
      )
      .first();
    await expect(button).toBeVisible();
    expect((await button.boundingBox()).height, key).toBeGreaterThanOrEqual(38);
    const props =
      key === "stages"
        ? h.getByRole("button", { name: "Editar", exact: true })
        : h.getByRole("button", {
            name: key === "sprites" ? "Animación" : "Propiedades",
            exact: true,
          });
    await props.click();
    await expect(props).toHaveAttribute("aria-pressed", "true");
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
  }
});
test("a failed shared stylesheet can be retried without leaving the editor blank", async ({
  page,
}) => {
  await page.route("**/src/notes-workspace.css", (r) => r.abort());
  await page.goto("/");
  await page.locator("[data-workspace-tab=notes]").click();
  const h = page.locator("funk-editor[data-editor=notes]");
  await expect(h.getByText("No se pudo cargar la interfaz.")).toBeVisible();
  await page.unroute("**/src/notes-workspace.css");
  await h.getByRole("button", { name: "Reintentar" }).click();
  await expect.poll(() => h.evaluate((e) => e.ready)).toBe(true);
  await expect(h.locator("[data-project-save]")).toHaveCSS(
    "border-radius",
    "11px",
  );
});

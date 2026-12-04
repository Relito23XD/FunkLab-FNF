import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { decodeProject, stageTool } from "./project-helpers.js";
test.setTimeout(60000);
async function open(page, width = 1440, entry = "/") {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(entry);
  await page.locator("[data-workspace-tab=stages]").click();
  await expect(page.locator(".editor-entry")).toHaveCount(0, {
    timeout: 30000,
  });
  const h = page.locator("funk-editor[data-editor=stages]");
  if (!(await h.getByRole("button", { name: "Rect", exact: true }).isVisible()))
    await h.getByRole("button", { name: "Capas", exact: true }).click();
  await h.getByRole("button", { name: "Rect", exact: true }).click();
  await stageTool(h, "behaviors");
  return h;
}
async function add(h, name, category) {
  await h
    .getByRole("button", { name: "Añadir comportamiento", exact: true })
    .click();
  if (category)
    await h
      .getByRole("navigation", { name: "Categorías de comportamientos" })
      .getByRole("button", { name: category, exact: true })
      .click();
  else
    await h.getByRole("textbox", { name: "Buscar comportamiento" }).fill(name);
  await h
    .locator(".behavior-catalog")
    .getByRole("button", { name: new RegExp("^" + name) })
    .click();
}
async function snapshot(page, h) {
  await h.evaluate((h) => h.shadowRoot.activeElement?.blur());
  await page.locator("[data-workspace-tab=stages]").focus();
  const pending = page.waitForEvent("download");
  await page.keyboard.press("Control+s");
  const text = await readFile(await (await pending).path(), "utf8");
  return { text, data: decodeProject(text) };
}
for (const width of [1440, 390])
  test(`behavior catalog, new effects and card ordering work at ${width}px`, async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const h = await open(page, width);
    for (const name of [
      "Balanceo",
      "Respiración",
      "Vibración",
      "Intermitencia",
    ])
      await add(h, name);
    await expect(h.locator(".behavior-card")).toHaveCount(4);
    await expect(
      h.locator(".behavior-card-title[aria-expanded=true]"),
    ).toHaveCount(1);
    await expect(
      h.getByRole("button", { name: "Intermitencia", exact: true }),
    ).toHaveAttribute("aria-expanded", "true");
    await h
      .getByRole("button", { name: "Subir Intermitencia", exact: true })
      .click();
    await expect(h.locator(".behavior-card-title").nth(2)).toHaveText(
      "Intermitencia",
    );
    await h
      .getByRole("switch", { name: "Activar Vibración", exact: true })
      .click();
    await expect(
      h.getByRole("switch", { name: "Activar Vibración", exact: true }),
    ).toHaveAttribute("aria-checked", "false");
    const p = (await snapshot(page, h)).data.project;
    expect(
      p.layers.find((l) => l.name === "rect").behaviors.map((b) => b.type),
    ).toEqual(["swing", "breathe", "blink", "shake"]);
    expect(p.layers.find((l) => l.name === "rect").behaviors[3].enabled).toBe(
      false,
    );
    // Each effect is available only once; unrelated duplicate presets are gone.
    await h
      .getByRole("button", { name: "Añadir comportamiento", exact: true })
      .click();
    await h
      .getByRole("textbox", { name: "Buscar comportamiento" })
      .fill("lluvia");
    await expect(h.locator(".behavior-catalog-item")).toHaveCount(1);
    await h
      .getByRole("navigation", { name: "Categorías de comportamientos" })
      .getByRole("button", { name: "Presets FNF", exact: true })
      .click();
    await expect(h.locator(".behavior-catalog-item")).toHaveCount(2);
    await h
      .getByRole("textbox", { name: "Buscar comportamiento" })
      .fill("no-existe-efecto");
    await expect(h.locator(".behavior-catalog")).toContainText(
      "No hay resultados",
    );
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });

test("rain is not added twice and legacy duplicate cleanup is explicit and undoable", async ({
  page,
}) => {
  const h = await open(page);
  await add(h, "Lluvia");
  await h
    .getByRole("switch", { name: "Activar Lluvia (P-Slice)", exact: true })
    .click();
  await add(h, "Lluvia");
  await expect(h.locator(".behavior-card")).toHaveCount(1);
  await expect(
    h.getByRole("switch", { name: "Activar Lluvia (P-Slice)", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  const { text } = await snapshot(page, h),
    envelope = JSON.parse(text.slice(10));
  const rect = envelope.payload.project.layers.find((l) => l.name === "rect");
  rect.behaviors[0].enabled = false;
  rect.behaviors.push({
    ...rect.behaviors[0],
    id: "legacy-copy",
    enabled: true,
    rainIntensity: 0.73,
  });
  page.once("dialog", (d) => d.accept());
  await h
    .locator("[data-shortcut-project]")
    .setInputFiles({
      name: "legacy.funklab",
      mimeType: "application/x-funklab",
      buffer: Buffer.from("FUNKLAB/1\n" + JSON.stringify(envelope)),
    });
  await expect(h.getByText("Proyecto abierto", { exact: true })).toBeVisible();
  await h.locator(".fl-layer").filter({ hasText: /^rect/ }).first().click();
  await stageTool(h, "behaviors");
  await expect(
    h.getByRole("button", { name: "Quitar duplicados", exact: true }),
  ).toBeVisible();
  await h
    .getByRole("button", { name: "Quitar duplicados", exact: true })
    .click();
  await expect(h.locator(".behavior-card")).toHaveCount(1);
  const p = (await snapshot(page, h)).data.project.layers.find(
    (l) => l.name === "rect",
  );
  expect(p.behaviors[0].rainIntensity).toBe(0.73);
  await page.keyboard.press("Control+z");
  await expect(h.locator(".behavior-card")).toHaveCount(2);
});

for (const entry of ["index.html", "dist/index.html"])
  test(`new behaviors save and reopen without a server in ${entry}`, async ({
    page,
  }) => {
    const h = await open(page, 1440, pathToFileURL(resolve(entry)).href);
    await add(h, "Respiración");
    const { text, data } = await snapshot(page, h);
    expect(
      data.project.layers.find((l) => l.name === "rect").behaviors[0].type,
    ).toBe("breathe");
    page.once("dialog", (d) => d.accept());
    await h
      .locator("[data-shortcut-project]")
      .setInputFiles({
        name: "motion.funklab",
        mimeType: "application/x-funklab",
        buffer: Buffer.from(text),
      });
    await expect(
      h.getByText("Proyecto abierto", { exact: true }),
    ).toBeVisible();
    const reopened = (await snapshot(page, h)).data;
    expect(
      reopened.project.layers.find((l) => l.name === "rect").behaviors[0].type,
    ).toBe("breathe");
  });

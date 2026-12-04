import { decodeProject, editorReady } from "./project-helpers.js";
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test.setTimeout(60000);
const lua =
  "-- Comentario de prueba\nfunction onUpdate(elapsed)\n  setProperty(TAG .. '.alpha', 0.75)\nend";
const glsl =
  "#pragma header\nvoid main() {\n  gl_FragColor = flixel_texture2D(bitmap, openfl_TextureCoordv);\n}";
async function openStages(page, entry = "/") {
  await page.goto(entry);
  await page.locator('[data-workspace-tab="stages"]').click();
  await expect(page.locator(".editor-entry")).toHaveCount(0, {
    timeout: 30000,
  });
  await editorReady(page);
  const host = page.locator('funk-editor[data-editor="stages"]');
  if (
    !(await host
      .getByRole("button", { name: "Personaje extra", exact: true })
      .count())
  )
    await host.getByRole("button", { name: "Capas", exact: true }).click();
  await expect(
    host.getByRole("button", { name: "Personaje extra", exact: true }),
  ).toBeEnabled();
  return host;
}
async function character(host, mobile = false) {
  if (
    mobile &&
    !(await host
      .getByRole("button", { name: "Personaje extra", exact: true })
      .isVisible())
  )
    await host.getByRole("button", { name: "Capas", exact: true }).click();
  const row = host
    .locator("div.absolute.left-0.right-0")
    .filter({ hasText: "Boyfriend (jugador)" });
  if (!mobile) await row.hover();
  await row.getByTitle("Editar propiedades").click();
  await host
    .getByRole("button", {
      name: "Comportamiento y shader propio",
      exact: true,
    })
    .click();
}
async function edit(page, host, title, code) {
  await host
    .getByRole("button", { name: `Ampliar editor: ${title}`, exact: true })
    .click();
  const dialog = host.getByRole("dialog", { name: title, exact: true });
  await expect(dialog).toBeVisible();
  await dialog.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(code);
  await expect(dialog).toContainText("Cambios sin aplicar");
  await expect(
    dialog
      .locator(".cm-lineNumbers .cm-gutterElement")
      .filter({ hasText: /^1$/ }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Aplicar cambios", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
}
async function savedProject(page, host) {
  await host
    .getByRole("button", { name: "Exportar", exact: true })
    .first()
    .click();
  const downloaded = page.waitForEvent("download");
  await host
    .getByRole("button", { name: "Guardar proyecto", exact: true })
    .click();
  return decodeProject(readFileSync(await (await downloaded).path(), "utf8"))
    .project;
}
for (const field of ["lua", "glsl"]) {
  test(`character ${field} expands, applies and exports unchanged source`, async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const host = await openStages(page);
    await character(host);
    const title =
      field === "lua"
        ? "Lua propio del personaje"
        : "Shader propio del personaje";
    const code = field === "lua" ? lua : glsl;
    await edit(page, host, title, code);
    const project = await savedProject(page, host);
    expect(
      project.characters.boyfriend[
        field === "lua" ? "customCode" : "customFrag"
      ],
    ).toBe(code);
    expect(errors).toEqual([]);
  });
  test(`layer ${field} expands and preserves scenario behavior export`, async ({
    page,
  }) => {
    const host = await openStages(page);
    await host.getByRole("button", { name: "Rect", exact: true }).click();
    await host.getByRole("button", { name: /^Comportamientos \(0\)$/ }).click();
    await host
      .getByRole("button", { name: "Añadir comportamiento", exact: true })
      .click();
    await host
      .getByRole("button", {
        name:
          field === "lua"
            ? /^Comportamiento propio \(código\)/
            : /^Shader propio \(\.frag\)/,
      })
      .click();
    const title =
      field === "lua"
        ? "Lua propio de la capa / escenario"
        : "Shader propio de la capa / escenario";
    const code = field === "lua" ? lua : glsl;
    await edit(page, host, title, code);
    const project = await savedProject(page, host);
    const behavior = project.layers
      .find((layer) => layer.name === "rect")
      .behaviors.find((b) => b.type === (field === "lua" ? "custom" : "frag"));
    expect(behavior[field === "lua" ? "code" : "fragCode"]).toBe(code);
  });
}

test("draft cancellation, search, wrap and font sizing do not alter stored code", async ({
  page,
}) => {
  const host = await openStages(page);
  await character(host);
  await host
    .getByRole("button", {
      name: "Ampliar editor: Lua propio del personaje",
      exact: true,
    })
    .click();
  const dialog = host.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "Ajustar líneas", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Ajustar líneas", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await dialog.getByLabel("Tamaño del código").selectOption("21");
  await expect(dialog.locator(".cm-editor")).toHaveCSS("font-size", "21px");
  await dialog
    .getByRole("button", { name: "Buscar / reemplazar", exact: true })
    .click();
  await expect(dialog.locator(".cm-search")).toBeVisible();
  await dialog.locator(".cm-content").click();
  await page.keyboard.insertText(lua);
  page.once("dialog", (native) => native.accept());
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const project = await savedProject(page, host);
  expect(project.characters.boyfriend.customCode ?? "").toBe("");
});

test.describe("mobile code dialog", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  test("fits the touch viewport and applies a character shader", async ({
    page,
  }) => {
    const host = await openStages(page);
    await character(host, true);
    await host
      .getByRole("button", {
        name: "Ampliar editor: Shader propio del personaje",
        exact: true,
      })
      .tap();
    const dialog = host.getByRole("dialog");
    const box = await dialog.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    await dialog.locator(".cm-content").fill(glsl);
    await dialog
      .getByRole("button", { name: "Aplicar cambios", exact: true })
      .tap();
    await expect(dialog).toHaveCount(0);
  });
});
for (const entry of ["index.html", "dist/index.html"]) {
  test(`expanded editor works without a server from ${entry}`, async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const host = await openStages(page, pathToFileURL(resolve(entry)).href);
    await character(host);
    await edit(page, host, "Lua propio del personaje", lua);
    const project = await savedProject(page, host);
    expect(project.characters.boyfriend.customCode).toBe(lua);
    expect(errors).toEqual([]);
  });
}

test("code engine is lazy, and a failed download can be retried without losing the project", async ({
  page,
}) => {
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.route("**/src/editors/code-editor.js", (route) => route.abort());
  const host = await openStages(page);
  await character(host);
  expect(requests.some((url) => url.includes("/editors/code-editor.js"))).toBe(
    false,
  );
  const expand = host.getByRole("button", {
    name: "Ampliar editor: Lua propio del personaje",
    exact: true,
  });
  await expand.click();
  const dialog = host.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText("No se pudo cargar");
  await expect(
    dialog.getByRole("button", { name: "Aplicar cambios", exact: true }),
  ).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await page.unroute("**/src/editors/code-editor.js");
  await edit(page, host, "Lua propio del personaje", lua);
  const project = await savedProject(page, host);
  expect(project.characters.boyfriend.customCode).toBe(lua);
});

test("editing pauses preview playback, restores it on close and isolates draft undo", async ({
  page,
}) => {
  const host = await openStages(page);
  await character(host);
  await host.getByRole("button", { name: "Probar", exact: true }).click();
  await host
    .getByRole("button", {
      name: "Ampliar editor: Lua propio del personaje",
      exact: true,
    })
    .click();
  const dialog = host.getByRole("dialog");
  // The outer stage is stopped while CodeMirror edits its own document.
  await expect(
    host.getByRole("button", { name: "Probar", exact: true }),
  ).toBeAttached();
  const content = dialog.locator(".cm-content");
  await content.click();
  await page.keyboard.insertText(lua);
  await page.keyboard.press("ControlOrMeta+Z");
  await expect(content).toHaveText("");
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(
    host.getByRole("button", { name: "Detener", exact: true }),
  ).toBeVisible();
});

import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { notesView } from "./project-helpers.js";

async function open(page, key) {
  await page.locator(`[data-workspace-tab=${key}]`).click();
  await expect(page.locator(".editor-entry")).toHaveCount(0);
  const h = page.locator(`funk-editor[data-editor=${key}]`);
  await expect.poll(() => h.evaluate((e) => e.ready)).toBe(true);
  return h;
}

test("note generator respects selected directions, tap/hold filters and spacing", () => {
  const w = {};
  vm.runInNewContext(readFileSync("src/editors/notes.js", "utf8"), {
    window: w,
  });
  const source = w.FunkLabEditors.notes.code;
  const restart = source.slice(
    source.indexOf("function restart(){"),
    source.indexOf("  const playFrame="),
  );
  const generate = (holds, taps, spacing) => {
    const play = { held: [false, false, false, false], raf: 0 };
    const fields = {
      testLane0: { checked: false },
      testLane1: { checked: false },
      testLane2: { checked: false },
      testLane3: { checked: true },
      testHolds: { checked: holds },
      testTaps: { checked: taps },
      testSpacing: { value: spacing },
      btnPlay: {},
    };
    vm.runInNewContext(restart + "restart();", {
      play,
      $: (s) => fields[s.slice(1)],
      score() {},
      drawPlay() {},
      cancelAnimationFrame() {},
    });
    return play.notes;
  };
  const taps = generate(false, true, 0.5),
    holds = generate(true, false, 0.5),
    sparse = generate(false, true, 1);
  expect(taps.length).toBeGreaterThan(40);
  expect(taps.every((n) => n.lane === 3 && n.dur === 0)).toBe(true);
  expect(holds.every((n) => n.lane === 3 && n.dur > 0)).toBe(true);
  expect(sparse[10].t).toBeGreaterThan(taps[10].t);
});

test("rain is scoped to the owner image in both preview and generated Lua", async ({
  page,
}) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const { emptyProject, newLayer, newBehavior } =
      await import("/src/stages/src/lib/defaults.ts");
    const { buildDrawables } = await import("/src/stages/src/lib/render.ts");
    const { buildStageLua } =
      await import("/src/stages/src/lib/exportStage.ts");
    const p = emptyProject();
    const wet = newLayer("sprite", {
      name: "trees",
      image: "trees",
      behaviors: [newBehavior("rain")],
    });
    const dry = newLayer("sprite", { name: "floor", image: "floor" });
    p.layers.unshift(wet, dry);
    const draw = () =>
      buildDrawables({
        project: p,
        assets: [],
        cam: { cx: 0, cy: 0, s: 1, ox: 640, oy: 360, parallax: true },
        time: 1,
        playing: true,
        lowQuality: false,
        storyMode: false,
        gameView: false,
        hudFrame: { left: 0, top: 0, w: 1280, h: 720, s: 1 },
      });
    const result = draw().map((d) => ({
      name: d.layer.name,
      kind: d.layer.kind,
      rain: !!d.rain,
    }));
    return { result, lua: buildStageLua(p) };
  });
  expect(result.result.find((d) => d.name === "trees").rain).toBe(true);
  expect(
    result.result.filter((d) => d.name !== "trees").every((d) => !d.rain),
  ).toBe(true);
  expect(result.lua).toContain("setSpriteShader(P .. 'trees', 'rain')");
  expect(result.lua).not.toMatch(
    /setSpriteShader\(['"](?:boyfriend|dad|gf)['"], 'rain'\)/,
  );
});

for (const width of [1440, 375])
  test(`long note runway, configurable tests and neutral sliders at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 375 ? 667 : 900 });
    await page.goto("/");
    const h = await open(page, "notes");
    await notesView(h, "play");
    const canvas = await h.locator("#playCanvas").boundingBox();
    expect(canvas.height).toBeGreaterThan(width === 375 ? 280 : 550);
    if (width < 761) await h.locator(".notes-test-toggle").click();
    await h.locator("#testLane0").uncheck({ force: true });
    await expect(h.locator("#testLane0")).not.toBeChecked();
    await h.locator("#testLane1").uncheck({ force: true });
    await h.locator("#testLane2").uncheck({ force: true });
    await h.locator("#testLane3").click({ force: true });
    await expect(h.locator("#testLane3")).toBeChecked();
    await h.locator("#testHolds").uncheck();
    await h.locator("#testTravel").fill("4");
    await h.locator("#testTravel").dispatchEvent("change");
    if (width < 761) await h.locator(".notes-test-toggle").click();
    await h.locator("#btnPlay").click();
    await expect(h.locator("#btnPlay")).toContainText("Pausa");
    await page.locator("#music-toggle").click();
    const thumb = await page
      .locator("#music-volume")
      .evaluate((e) => getComputedStyle(e).accentColor);
    const rgb = thumb.match(/\d+/g).map(Number);
    expect(Math.max(...rgb) - Math.min(...rgb)).toBeLessThan(16);
    expect(thumb).toBe("rgb(184, 187, 194)");
  });

test("character toggles announce and visibly distinguish on/off states", async ({
  page,
}) => {
  await page.goto("/");
  const h = await open(page, "character");
  for (const id of ["grid", "bounds", "cameraGuide", "repeat"]) {
    const button = h.locator("#" + id);
    const before = await button.getAttribute("aria-pressed");
    const background = await button.evaluate(
      (e) => getComputedStyle(e).backgroundColor,
    );
    await button.click();
    await expect(button).toHaveAttribute(
      "aria-pressed",
      before === "true" ? "false" : "true",
    );
    await expect
      .poll(() => button.evaluate((e) => getComputedStyle(e).backgroundColor), {
        message: id,
      })
      .not.toBe(background);
  }
});

test("Stages provides independent camera, library, effects and preview panels", async ({
  page,
}) => {
  await page.goto("/");
  const h = await open(page, "stages");
  for (const [name, text] of [
    ["Cámara", "Zoom por defecto"],
    ["Biblioteca", "Escenarios"],
    ["Efectos", "Lluvia del escenario"],
    ["Prueba", "Optimización de la web"],
  ]) {
    await h
      .locator(".studio-stage-navigation")
      .getByRole("button", { name, exact: true })
      .click();
    await expect(h.locator("aside").last()).toContainText(text);
    if (name !== "Cámara")
      await expect(h.locator("aside").last()).not.toContainText(
        "Zoom por defecto",
      );
  }
});

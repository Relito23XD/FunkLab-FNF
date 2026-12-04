import { editorReady, notesView } from "./project-helpers.js";
import { test, expect } from "@playwright/test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { statSync } from "node:fs";

test.setTimeout(60000);
const selectors = {
  character: "#frames .frame",
  notes: "#btnZip:not([disabled])",
  sprites: "#charName",
};
async function open(page, id) {
  await page.locator(`[data-workspace-tab="${id}"]`).click();
  const host = page.locator(`funk-editor[data-editor="${id}"]`);
  await expect(host.locator(selectors[id]).first()).toBeVisible({
    timeout: 30000,
  });
  await editorReady(page);
  return host;
}

test("home is informative and includes all four editor illustrations", async ({
  page,
}) => {
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("/");
  await expect(page.locator(".tool-card")).toHaveCount(4);
  await expect(page.locator(".card-art")).toHaveCount(4);
  await expect(
    page.locator(
      "#main button,#main a,[data-favorite],[data-filter],.favorite,.recent-section",
    ),
  ).toHaveCount(0);
  await expect(page.locator("#main")).toContainText("PNG");
  await expect(page.locator("#main")).toContainText("Exporta");
  expect(
    requests.some(
      (url) => url.includes("/editors/") || url.includes("youtube"),
    ),
  ).toBe(false);
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 720 },
  { width: 390, height: 844 },
  { width: 375, height: 667 },
]) {
  test(`Stages card uses the supplied image without overlays at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const preview = page.locator(".stages-preview");
    const image = preview.locator(".stage-card-image");
    await expect(image).toHaveAttribute(
      "src",
      "./public/fnf/stages-preview.png",
    );
    await expect(image).toBeVisible();
    await expect
      .poll(() => image.evaluate((img) => img.complete && img.naturalWidth > 0))
      .toBe(true);
    await expect(image).toHaveCSS("object-fit", "cover");
    await expect(
      preview.locator(".stage-cast,.stage-lights,.preview-chip"),
    ).toHaveCount(0);
    const bounds = await preview.boundingBox(),
      box = await image.boundingBox();
    expect(Math.abs(box.width - bounds.width)).toBeLessThanOrEqual(1);
    expect(box.height).toBeLessThanOrEqual(bounds.height);
  });
}

test("search still opens a tool and handles no matches", async ({ page }) => {
  await page.goto("/");
  await page.locator("#open-search").click();
  await page.locator("#search-input").fill("atlas");
  await expect(page.locator("[data-search-open]")).toHaveCount(1);
  await page.locator("#search-input").fill("not-a-tool");
  await expect(page.locator(".no-results")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).not.toBeVisible();
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1024, height: 720 },
  { width: 390, height: 844 },
  { width: 375, height: 667 },
]) {
  test(`home fits ${viewport.width}x${viewport.height} without scrolling`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollHeight <= innerHeight &&
          document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await page
        .locator("#main")
        .evaluate((e) => e.scrollHeight <= e.clientHeight),
    ).toBe(true);
    for (const card of await page.locator(".tool-card").all())
      await expect(card).toBeInViewport({ ratio: 1 });
  });
}

for (const id of ["notes", "sprites", "character"]) {
  test(`native ${id} editor loads and preserves its session on navigation`, async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    const host = await open(page, id);
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(host.locator("button").first()).toHaveCSS(
      "font-family",
      /Tiny5 Duo/,
    );
    await page.locator('[data-workspace-tab="home"]').click();
    await expect(page.locator("h1")).toContainText("espacio de creación");
    await open(page, id);
    expect(await host.evaluate((el) => el.ready)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("sessions keep imported PNGs and names and export a notes ZIP", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const sprites = await open(page, "sprites");
  await sprites.locator("#charName").fill("mi-personaje");
  await sprites
    .locator("#filePngs")
    .setInputFiles(resolve("public/fnf/bf.png"));
  await expect(sprites.locator("#grid .frame")).toHaveCount(1);
  const notes = await open(page, "notes");
  await notes.locator("#skinName").fill("mi-skin");
  await open(page, "sprites");
  await expect(sprites.locator("#charName")).toHaveValue("mi-personaje");
  await expect(sprites.locator("#grid .frame")).toHaveCount(1);
  await open(page, "notes");
  await expect(notes.locator("#skinName")).toHaveValue("mi-skin");
  const download = page.waitForEvent("download");
  await notes.locator("#btnZip").click();
  expect((await download).suggestedFilename()).toMatch(/\.zip$/);
  expect(errors).toEqual([]);
});

test("catalog loads only the selected atlas and keeps JSON/mod ZIP export", async ({
  page,
}) => {
  const resources = [];
  page.on("request", (r) => {
    if (r.url().includes("/editors/resources/")) resources.push(r.url());
  });
  await page.goto("/");
  const character = await open(page, "character");
  await expect(character.locator("#library .character")).toHaveCount(50);
  expect(resources.length).toBe(1);
  expect(
    statSync(resolve("src/editors/character-assets.js")).size,
  ).toBeLessThan(1000000);
  await character.locator("#export").click();
  const json = page.waitForEvent("download");
  await character.locator("#exportJsonOnly").click();
  expect((await json).suggestedFilename()).toMatch(/\.json$/);
  await character.locator("#export").click();
  const zip = page.waitForEvent("download");
  await character.locator("#exportFull").click();
  expect((await zip).suggestedFilename()).toMatch(/\.zip$/);
});

for (const entry of ["index.html", "dist/index.html"]) {
  test(`${entry} opens directly and runs all editors`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(pathToFileURL(resolve(entry)).href);
    await expect(page.locator(".tool-card")).toHaveCount(4);
    await expect(page.locator(".sidebar,.workspace-tabs")).toHaveCount(0);
    for (const id of ["sprites", "notes", "character"]) await open(page, id);
    expect(errors).toEqual([]);
  });
}

test("UI typography is consistent while navigation retains Freckle Face", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator(".intro h1")).toHaveCSS("font-family", /Tiny5 Duo/);
  await expect(page.locator(".intro p").first()).toHaveCSS(
    "font-family",
    /Tiny5 Duo/,
  );
  await expect(page.locator(".simple-links button").first()).toHaveCSS(
    "font-family",
    /Freckle Face/,
  );
  const host = await open(page, "sprites");
  await expect(host.locator("button").first()).toHaveCSS(
    "font-family",
    /Tiny5 Duo/,
  );
  expect(
    await host
      .locator("canvas")
      .first()
      .evaluate((el) => {
        const c = el.getContext("2d");
        c.font = "14px monospace";
        return c.font;
      }),
  ).toContain("Tiny5 Duo");
});

test.describe("Android touch layout", () => {
  test.use({
    viewport: { width: 393, height: 851 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  for (const id of ["sprites", "notes", "character"]) {
    test(`${id} uses screen-width panels with reachable controls`, async ({
      page,
    }) => {
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto("/");
      const host = await open(page, id);
      await expect(host.locator(".mobile-editor-nav")).toBeVisible();
      expect(
        await host
          .locator(".native-body")
          .evaluate((e) => e.scrollWidth <= e.clientWidth + 2),
      ).toBe(true);
      await host.locator('[data-panel-target="right"]').tap();
      await expect(
        host.locator(
          id === "character"
            ? ".right-panel"
            : id === "sprites"
              ? ".right"
              : ".inspector",
        ),
      ).toBeVisible();
      if (id !== "notes") {
        await host.locator('[data-panel-target="left"]').tap();
        await expect(
          host.locator(id === "character" ? ".left-panel" : ".left"),
        ).toBeVisible();
      }
      await host.locator('[data-panel-target="canvas"]').tap();
      await expect(
        host.locator(id === "notes" ? ".library" : ".center"),
      ).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
  test("notes select a piece into properties and provide touch play keys", async ({
    page,
  }) => {
    await page.goto("/");
    const notes = await open(page, "notes");
    await notes.locator("#matrix .card:visible").first().tap();
    await expect(notes).toHaveAttribute("data-mobile-panel", "right");
    await expect(notes.locator(".inspector")).toBeVisible();
    await notesView(notes, "play");
    await expect(notes.locator(".touch-note-keys button")).toHaveCount(4);
    await notes.locator("#btnPlay").tap();
    await notes.locator(".touch-note-keys button").first().tap();
    expect(
      await notes
        .locator("#playCanvas")
        .evaluate((e) => e.getBoundingClientRect().width <= innerWidth),
    ).toBe(true);
  });
  test("sprites allow PNG import and settings on touch devices", async ({
    page,
  }) => {
    await page.goto("/");
    const sprites = await open(page, "sprites");
    await sprites
      .locator("#filePngs")
      .setInputFiles(resolve("public/fnf/bf.png"));
    await expect(sprites.locator("#grid .frame")).toHaveCount(1);
    await sprites.locator('[data-panel-target="left"]').tap();
    await sprites.getByText("Nombres y separación", { exact: true }).tap();
    await sprites.locator("#padding").fill("6");
    await sprites.locator('[data-panel-target="canvas"]').tap();
    await expect(sprites.locator("#grid .frame")).toHaveCount(1);
  });
});

test("music uses only the bundled MP3 with minimal controls and no initial download", async ({
  page,
}) => {
  const audioRequests = [];
  page.on("request", (request) => {
    if (request.url().endsWith("EditorMusic.mp3"))
      audioRequests.push(request.url());
  });
  await page.goto("/");
  await expect(page.locator("#music-panel")).not.toBeVisible();
  await expect(page.locator("#background-music")).not.toHaveAttribute("src");
  await page.locator("#music-toggle").click();
  await expect(page.locator("#music-panel")).toBeVisible();
  await expect(page.locator("#music-panel button")).toHaveCount(1);
  await expect(page.locator("#music-panel input")).toHaveCount(1);
  await expect(
    page.locator('#music-panel a,input[type="file"][accept="audio/*"],iframe'),
  ).toHaveCount(0);
  expect(audioRequests).toEqual([]);
});

test("the actual EditorMusic MP3 plays, loops and continues across navigation", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#music-toggle").click();
  await page.locator("#music-play").click();
  const audio = page.locator("#background-music");
  await expect(page.locator("#music-play")).toHaveAttribute(
    "aria-label",
    "Pausar música",
  );
  await expect
    .poll(() => audio.evaluate((a) => a.currentTime))
    .toBeGreaterThan(0);
  expect(await audio.evaluate((a) => a.loop)).toBe(true);
  expect(await audio.evaluate((a) => new URL(a.src).pathname)).toBe(
    "/EditorMusic.mp3",
  );
  await audio.evaluate((a) => {
    a.currentTime = a.duration - 0.15;
  });
  await expect
    .poll(() => audio.evaluate((a) => a.currentTime < 3 && !a.paused), {
      timeout: 10000,
    })
    .toBe(true);
  await page.locator("#music-toggle").click();
  await expect(page.locator("#music-panel")).not.toBeVisible();
  await open(page, "sprites");
  expect(await audio.evaluate((a) => a.paused)).toBe(false);
  await page.locator("#music-toggle").click();
  await page.locator("#music-play").click();
  await expect(page.locator("#music-play")).toHaveAttribute(
    "aria-label",
    "Reproducir música",
  );
  expect(await audio.evaluate((a) => a.paused)).toBe(true);
});

test("volume persists and Escape closes the compact panel", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#music-toggle").click();
  await page.locator("#music-volume").fill("42");
  expect(
    await page.locator("#background-music").evaluate((a) => a.volume),
  ).toBe(0.42);
  await expect(page.locator("#music-level")).toHaveText("42%");
  await page.locator("#music-volume").focus();
  await page.keyboard.press("Escape");
  await expect(page.locator("#music-panel")).not.toBeVisible();
  await expect(page.locator("#music-toggle")).toBeFocused();
  await page.reload();
  await page.locator("#music-toggle").click();
  await expect(page.locator("#music-volume")).toHaveValue("42");
});

for (const entry of ["index.html", "dist/index.html"]) {
  test(`the bundled music also plays from ${entry} without a server`, async ({
    page,
  }) => {
    await page.goto(pathToFileURL(resolve(entry)).href);
    await page.locator("#music-toggle").click();
    await page.locator("#music-play").click();
    await expect(page.locator("#music-play")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      await page
        .locator("#background-music")
        .evaluate(
          (a) =>
            a.src.startsWith("file:") &&
            a.src.endsWith("/EditorMusic.mp3") &&
            a.loop &&
            !a.paused,
        ),
    ).toBe(true);
  });
}

test("missing audio shows a short error without an upload or external fallback", async ({
  page,
}) => {
  await page.route("**/EditorMusic.mp3", (route) =>
    route.fulfill({ status: 404, body: "Not found" }),
  );
  await page.goto("/");
  await page.locator("#music-toggle").click();
  await page.locator("#music-play").click();
  await expect(page.locator("#music-status")).toHaveText(
    "No se pudo cargar EditorMusic.mp3.",
  );
  await expect(page.locator("#music-play")).toBeEnabled();
  await expect(
    page.locator("#music-panel input[type=file],#music-panel a"),
  ).toHaveCount(0);
});

test("compact music controls work on Android-sized touch screens", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 360, height: 640 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:5173/");
  await page.locator("#music-toggle").tap();
  await expect(page.locator("#music-panel")).toBeInViewport({ ratio: 1 });
  await page.locator("#music-play").tap();
  await expect(page.locator("#music-play")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("#music-volume").fill("0");
  expect(
    await page.locator("#background-music").evaluate((a) => a.volume),
  ).toBe(0);
  await context.close();
});

test("blocked browser storage does not prevent editors or music controls", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("blocked");
      },
    }),
  );
  await page.goto("/");
  await open(page, "sprites");
  await page.locator("#music-toggle").click();
  await expect(page.locator("#music-volume")).toHaveValue("25");
  await page.locator("#music-volume").fill("0");
  await expect(page.locator("#music-level")).toHaveText("0%");
});

test("navigation stays neutral and blue is limited to small accents", async ({
  page,
}) => {
  await page.goto("/");
  const home = page.locator('[data-workspace-tab="home"]');
  await expect(home).toHaveCSS("background-color", "rgb(59, 57, 65)");
  await expect(home).toHaveCSS("font-family", /Freckle Face/);
  await expect(page.locator('[data-workspace-tab="notes"]')).toHaveCSS(
    "color",
    "rgb(164, 161, 175)",
  );
  for (const id of ["character", "notes", "sprites", "stages"]) {
    await page.locator(`[data-workspace-tab="${id}"]`).click();
    await expect(page.locator(".editor-entry")).toHaveCount(0);
    const host = page.locator(`funk-editor[data-editor="${id}"]`);
    const colors = await host
      .locator("button")
      .first()
      .evaluate((button) => ({
        background: getComputedStyle(button).backgroundColor,
        color: getComputedStyle(button).color,
        scroll: getComputedStyle(button).scrollbarColor,
      }));
    expect(colors.background).not.toBe("rgb(155, 220, 255)");
    expect(colors.color).not.toBe("rgb(155, 220, 255)");
    expect(colors.scroll).not.toContain("155, 220, 255");
  }
});

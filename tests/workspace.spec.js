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
  return host;
}

test("home is informative and retains all three editor illustrations", async ({
  page,
}) => {
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("/");
  await expect(page.locator(".tool-card")).toHaveCount(3);
  await expect(page.locator(".card-art")).toHaveCount(3);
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
      /Freckle Face/,
    );
    await page.locator('[data-workspace-tab="home"]').click();
    await expect(page.locator("h1")).toContainText("laboratorio");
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
    await expect(page.locator(".tool-card")).toHaveCount(3);
    await expect(page.locator(".sidebar,.workspace-tabs")).toHaveCount(0);
    for (const id of ["sprites", "notes", "character"]) await open(page, id);
    expect(errors).toEqual([]);
  });
}

test("Freckle Face covers the UI, controls and canvas labels", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page
      .locator("body *")
      .evaluateAll((els) =>
        els.every((el) =>
          getComputedStyle(el).fontFamily.includes("Freckle Face"),
        ),
      ),
  ).toBe(true);
  const host = await open(page, "sprites");
  expect(
    await host
      .locator("*:not(link)")
      .evaluateAll((els) =>
        els.every((el) =>
          getComputedStyle(el).fontFamily.includes("Freckle Face"),
        ),
      ),
  ).toBe(true);
  expect(
    await host
      .locator("canvas")
      .first()
      .evaluate((el) => {
        const c = el.getContext("2d");
        c.font = "14px monospace";
        return c.font;
      }),
  ).toContain("Freckle Face");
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
    await notes.locator("#matrix .card").first().tap();
    await expect(notes).toHaveAttribute("data-mobile-panel", "right");
    await expect(notes.locator(".inspector")).toBeVisible();
    await notes.locator('[data-view="play"]').tap();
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
    await sprites.locator("#padding").fill("6");
    await sprites.locator('[data-panel-target="canvas"]').tap();
    await expect(sprites.locator("#grid .frame")).toHaveCount(1);
  });
});

async function fakeYouTube(page) {
  await page.addInitScript(() => {
    window.__yt = {};
    window.YT = {
      Player: class {
        constructor(id, options) {
          this.options = options;
          window.__yt.options = options;
          window.__yt.player = this;
          const frame = document.createElement("iframe");
          frame.title = "YouTube test";
          document.getElementById(id).replaceWith(frame);
          setTimeout(() => options.events.onReady(), 0);
        }
        setVolume(v) {
          window.__yt.volume = v;
        }
        playVideo() {
          window.__yt.playing = true;
          this.options.events.onStateChange({ data: 1 });
        }
        pauseVideo() {
          window.__yt.playing = false;
          this.options.events.onStateChange({ data: 2 });
        }
        seekTo(v) {
          window.__yt.seek = v;
        }
      },
    };
  });
}

test("music is user-initiated, loops the requested song and saves volume", async ({
  page,
}) => {
  await fakeYouTube(page);
  await page.goto("/");
  await expect(page.locator("#music-panel")).not.toBeVisible();
  expect(await page.locator("iframe").count()).toBe(0);
  await page.locator("#music-toggle").click();
  await page.locator("#music-play").click();
  await expect(page.locator("#music-play")).toContainText("Pausar");
  expect(await page.evaluate(() => window.__yt.options.videoId)).toBe(
    "rjJhvb3P8ic",
  );
  expect(
    await page.evaluate(() => window.__yt.options.playerVars),
  ).toMatchObject({ loop: 1, playlist: "rjJhvb3P8ic", playsinline: 1 });
  await page.locator("#music-volume").fill("42");
  expect(await page.evaluate(() => window.__yt.volume)).toBe(42);
  await page.locator('[data-workspace-tab="sprites"]').click();
  await expect(page.locator("#music-play")).toContainText("Pausar");
  await page.evaluate(() =>
    window.__yt.options.events.onStateChange({ data: 0 }),
  );
  expect(await page.evaluate(() => window.__yt.seek)).toBe(0);
  await page.locator("#close-music").click();
  expect(await page.evaluate(() => window.__yt.playing)).toBe(false);
  await page.reload();
  await page.locator("#music-toggle").click();
  await expect(page.locator("#music-volume")).toHaveValue("42");
});

test("YouTube errors provide a clear fallback instead of pretending to play", async ({
  page,
}) => {
  await fakeYouTube(page);
  await page.goto("/");
  await page.locator("#music-toggle").click();
  await page.locator("#music-play").click();
  await expect(page.locator("#music-play")).toContainText("Pausar");
  await page.evaluate(() => window.__yt.options.events.onError());
  await expect(page.locator("#music-status")).toContainText("bloqueado");
  await expect(page.locator("#music-play")).toContainText("Reproducir");
  await expect(page.locator("#music-file")).toHaveAttribute(
    "accept",
    "audio/*",
  );
});

test("local audio alternative works without YouTube and keeps loop and volume", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__audio = null;
    window.Audio = class extends EventTarget {
      constructor() {
        super();
        window.__audio = this;
        this.loop = false;
        this.volume = 1;
        this.preload = "";
        this.paused = true;
      }
      async play() {
        this.paused = false;
      }
      pause() {
        this.paused = true;
        this.dispatchEvent(new Event("pause"));
      }
    };
  });
  await page.goto("/");
  await page.locator("#music-toggle").click();
  await page
    .locator("#music-file")
    .setInputFiles({
      name: "mi-cancion.wav",
      mimeType: "audio/wav",
      buffer: Buffer.from("test-audio"),
    });
  await expect(page.locator("#music-play")).toContainText("Pausar");
  expect(await page.evaluate(() => window.__audio.loop)).toBe(true);
  await page.locator("#music-volume").fill("60");
  expect(await page.evaluate(() => window.__audio.volume)).toBe(0.6);
  await page.locator("#close-music").click();
  expect(await page.evaluate(() => window.__audio.paused)).toBe(false);
  expect(await page.locator('script[src*="youtube"]').count()).toBe(0);
  await page.locator("#music-toggle").click();
  await page.locator("#music-play").click();
  expect(await page.evaluate(() => window.__audio.paused)).toBe(true);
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

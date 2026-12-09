import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const vlq = (v) => {
  const a = [v & 127];
  while ((v >>= 7)) a.unshift((v & 127) | 128);
  return a;
};
const chunk = (name, data) => [
  ...Buffer.from(name),
  0,
  0,
  data.length >> 8,
  data.length & 255,
  ...data,
];
const tr = (n) => [
  0,
  255,
  3,
  5,
  ...Buffer.from("Piano"),
  0,
  144,
  n,
  100,
  ...vlq(20000),
  128,
  n,
  0,
  0,
  255,
  47,
  0,
];
const fixture = Buffer.from([
  ...chunk("MThd", [0, 1, 0, 2, 1, 224]),
  ...chunk("MTrk", tr(60)),
  ...chunk("MTrk", tr(64)),
]);
const blob = { encoding: "base64", content: fixture.toString("base64") };
const open = async (page) => {
  await page.locator("[data-workspace-tab=funkfiles]").click();
  await expect(page.locator(".ff-portals")).toBeVisible();
};
for (const entry of ["/", "index.html", "dist/index.html"])
  test(`native Funkfiles works in ${entry}`, async ({ page }) => {
    await page.goto(entry === "/" ? "/" : pathToFileURL(resolve(entry)).href);
    await open(page);
    await expect(page.locator(".ff-portal")).toHaveCount(2);
    await expect(page.locator(".ff-page")).toContainText("27 archivos");
    await expect(page.locator(".ff-page")).toContainText("22 archivos");
    await page.locator("[data-ff-project=midi]").click();
    await expect(page.locator(".ff-file")).toHaveCount(27);
    await expect(page.locator("iframe")).toHaveCount(0);
    await page
      .getByRole("searchbox", { name: "Buscar archivos" })
      .fill("tutorial");
    await expect(page.locator(".ff-file")).toHaveCount(1);
    await page.getByRole("searchbox").fill("nada-xyz");
    await expect(page.locator(".ff-empty")).toBeVisible();
    await page.locator("[data-ff-home]").click();
    await page.locator("[data-ff-project=pack]").click();
    await expect(page.locator(".ff-file")).toHaveCount(22);
    await expect(page.locator(".ff-listen")).toHaveCount(0);
    await expect(page.locator(".ff-download").first()).toHaveAttribute(
      "href",
      /raw\.githubusercontent\.com\/Relito23XD\/Pack-Fla-FNF-Base\/main\/Pack%20Fla\//,
    );
  });
for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
  { width: 375, height: 667 },
  { width: 844, height: 390 },
])
  test(`downloads stay within viewport at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await open(page);
    for (const fits of await page
      .locator(".simple-links button")
      .evaluateAll((buttons) =>
        buttons.map((b) => b.scrollWidth <= b.clientWidth),
      ))
      expect(fits).toBe(true);
    await page.locator("[data-ff-project=midi]").click();
    const sizes = await page.evaluate(() => ({
      w: innerWidth,
      h: innerHeight,
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      list: document
        .querySelector(".ff-content")
        .getBoundingClientRect()
        .toJSON(),
    }));
    expect(sizes.scrollW).toBeLessThanOrEqual(sizes.w);
    expect(sizes.scrollH).toBeLessThanOrEqual(sizes.h);
    expect(sizes.list.height).toBeGreaterThan(65);
    await page
      .locator(".ff-content")
      .evaluate((el) => (el.scrollTop = el.scrollHeight));
    await expect(page.locator(".ff-download").last()).toBeInViewport();
    await expect(page.locator("[data-workspace-tab=home]")).toBeInViewport();
  });
test("MIDI preview, pause, seek, volume, track muting, close and downloads", async ({
  page,
}) => {
  await page.route("https://api.github.com/repos/**/git/blobs/**", (r) =>
    r.fulfill({ json: blob }),
  );
  await page.goto("/");
  await open(page);
  await page.locator("[data-ff-project=midi]").click();
  await page.locator(".ff-listen").first().click();
  await expect(page.locator(".ff-p-name")).toContainText("2 pistas");
  await expect(
    page.getByRole("button", { name: "Pausar MIDI", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Pausar MIDI", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Reproducir MIDI", exact: true }),
  ).toBeEnabled();
  await page.locator(".ff-seek").fill("3");
  await expect(page.locator(".ff-time")).toContainText("0:03");
  await page
    .getByRole("slider", { name: "Volumen MIDI", exact: true })
    .fill("25");
  await page.getByRole("button", { name: "Pistas MIDI", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("[data-ff-track]")).toHaveCount(2);
  await page.locator("[data-ff-track]").first().uncheck();
  await expect(page.locator("[data-ff-track]").first()).not.toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Pistas MIDI", exact: true }).click();
  await expect(page.locator("[data-ff-track]").first()).not.toBeChecked();
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  const downloaded = page.waitForEvent("download");
  await page.locator(".ff-download").first().click();
  expect((await downloaded).suggestedFilename()).toMatch(/\.mid$/);
  await page
    .getByRole("button", { name: "Cerrar reproductor MIDI", exact: true })
    .click();
  await expect(page.locator(".ff-player")).toHaveCount(0);
});
test("switching MIDI while loading or leaving cannot start stale playback", async ({
  page,
}) => {
  let n = 0;
  await page.route(
    "https://api.github.com/repos/**/git/blobs/**",
    async (r) => {
      const seq = ++n;
      if (seq === 1) await new Promise((resolve) => setTimeout(resolve, 500));
      await r.fulfill({ json: blob }).catch(() => {});
    },
  );
  await page.goto("/");
  await open(page);
  await page.locator("[data-ff-project=midi]").click();
  await page.locator(".ff-listen").nth(0).click();
  await page.locator(".ff-listen").nth(1).click();
  await expect(page.locator(".ff-p-name")).toContainText("2 pistas");
  const title = await page.locator(".ff-info strong").nth(1).innerText();
  await expect(page.locator(".ff-p-name")).toContainText(title);
  await page.locator("[data-workspace-tab=home]").click();
  await expect(page.locator(".ff-player")).toHaveCount(0);
  await page.locator("[data-workspace-tab=funkfiles]").click();
  await expect(page.locator(".ff-page")).toBeVisible();
  await expect(page.locator(".ff-player")).toHaveCount(0);
});
test("offline and rate-limit errors keep the included catalogue", async ({
  page,
}) => {
  await page.route("https://api.github.com/**", (r) =>
    r.fulfill({ status: 403, json: { message: "API rate limit exceeded" } }),
  );
  await page.goto("/");
  await open(page);
  await page.locator("[data-ff-refresh]").click();
  await expect(page.locator(".ff-status")).toContainText("Se conserva");
  await expect(page.locator(".ff-page")).toContainText("27 archivos");
  await page.locator("[data-ff-project=midi]").click();
  await page.locator(".ff-listen").first().click();
  await expect(page.locator(".ff-p-name")).toContainText("HTTP 403");
  await page.getByRole("button", { name: "Cerrar reproductor MIDI" }).click();
});
test("refresh persists renamed files even when counts do not change", async ({
  page,
}) => {
  await page.goto("/");
  const seed = await page.evaluate(() => window.FunkfilesCatalog);
  for (const p of seed)
    await page.route(
      `https://api.github.com/repos/${p.repo}/git/trees/**`,
      (r) =>
        r.fulfill({
          json: {
            tree: p.items.map((i, n) => ({
              ...i,
              type: "blob",
              path:
                n === 0
                  ? i.path.replace(
                      i.file,
                      "Renombrado." + i.file.split(".").pop(),
                    )
                  : i.path,
              sha: n === 0 ? "b".repeat(40) : i.sha,
            })),
          },
        }),
    );
  await open(page);
  await page.locator("[data-ff-refresh]").click();
  await expect(page.locator(".ff-status")).toHaveText(
    "Catálogo actualizado desde GitHub.",
  );
  await page.reload();
  await open(page);
  await page.locator("[data-ff-project=midi]").click();
  await expect(page.locator(".ff-file")).toHaveCount(27);
  await expect(page.locator(".ff-list")).toContainText("Renombrado");
});

for (const control of ["player", "row"])
  test(`Funkfiles ${control} pauses during download without waiting for the response`, async ({
    page,
  }) => {
    let release;
    const responseReady = new Promise((resolve) => (release = resolve));
    await page.route(
      "https://api.github.com/repos/**/git/blobs/**",
      async (route) => {
        await responseReady;
        await route.fulfill({ json: blob }).catch(() => {});
      },
    );
    try {
      await page.goto("/");
      await page.evaluate(() => {
        const Base = window.MidiPlayer;
        window.MidiPlayer = class extends Base {
          constructor() {
            super();
            window.__midi = this;
          }
        };
      });
      await page.locator("#music-toggle").click();
      await page.locator("#music-play").click();
      await expect
        .poll(() =>
          page.locator("#background-music").evaluate((audio) => audio.paused),
        )
        .toBe(false);
      await open(page);
      await page.locator("[data-ff-project=midi]").click();
      // Observe the pause synchronously, in the same click that starts fetching.
      expect(
        await page
          .locator(".ff-listen")
          .first()
          .evaluate((button) => {
            button.click();
            return document.querySelector("#background-music").paused;
          }),
      ).toBe(true);
      await expect(page.locator(".ff-p-name")).toContainText("Cargando");
      await expect(
        page.getByRole("button", { name: "Pausar MIDI", exact: true }),
      ).toBeEnabled();
      if (control === "player")
        await page
          .getByRole("button", { name: "Pausar MIDI", exact: true })
          .click();
      else await page.locator(".ff-listen").first().click();
      await expect(
        page.getByRole("button", { name: "Reproducir MIDI", exact: true }),
      ).toBeEnabled();
      release();
      await expect(page.locator(".ff-p-name")).toContainText("2 pistas");
      expect(
        await page.evaluate(() => ({
          playing: window.__midi.playing,
          voices: window.__midi.voices.size,
        })),
      ).toEqual({ playing: false, voices: 0 });
      await page
        .getByRole("button", { name: "Reproducir MIDI", exact: true })
        .click();
      await expect
        .poll(() => page.evaluate(() => window.__midi.playing))
        .toBe(true);
      expect(
        await page.locator(".ff-p-play").evaluate((button) => {
          button.click();
          return {
            playing: window.__midi.playing,
            voices: window.__midi.voices.size,
          };
        }),
      ).toEqual({ playing: false, voices: 0 });
    } finally {
      release();
    }
  });

test("pause cancels a delayed AudioContext resume instead of starting later", async ({
  page,
}) => {
  await page.route("https://api.github.com/repos/**/git/blobs/**", (route) =>
    route.fulfill({ json: blob }),
  );
  await page.goto("/");
  await page.evaluate(() => {
    const Base = window.MidiPlayer;
    window.MidiPlayer = class extends Base {
      constructor() {
        super();
        window.__midi = this;
      }
      async activate() {
        await super.activate();
        if (!window.__allowMidiResume)
          await new Promise((resolve) => (window.__finishMidiResume = resolve));
      }
    };
  });
  await open(page);
  await page.locator("[data-ff-project=midi]").click();
  await page.locator(".ff-listen").first().click();
  await expect
    .poll(() => page.evaluate(() => typeof window.__finishMidiResume))
    .toBe("function");
  await page.getByRole("button", { name: "Pausar MIDI", exact: true }).click();
  await page.evaluate(() => {
    window.__allowMidiResume = true;
    window.__finishMidiResume();
  });
  await expect(page.locator(".ff-p-name")).toContainText("2 pistas");
  expect(await page.evaluate(() => window.__midi.playing)).toBe(false);
  await page
    .getByRole("button", { name: "Reproducir MIDI", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => window.__midi.playing))
    .toBe(true);
  expect(
    await page.locator(".ff-p-play").evaluate((button) => {
      button.click();
      return window.__midi.playing;
    }),
  ).toBe(false);
});

test("playing MIDI does not rebuild pause buttons on every animation frame", async ({
  page,
}) => {
  await page.route("https://api.github.com/repos/**/git/blobs/**", (route) =>
    route.fulfill({ json: blob }),
  );
  await page.goto("/");
  await open(page);
  await page.locator("[data-ff-project=midi]").click();
  await page.locator(".ff-listen").first().click();
  await expect(page.locator(".ff-p-name")).toContainText("2 pistas");
  const mutations = await page
    .locator(".ff-listen")
    .first()
    .evaluate(async (button) => {
      let count = 0;
      const observer = new MutationObserver(
        (records) =>
          (count += records.filter((r) => r.type === "childList").length),
      );
      observer.observe(button, { childList: true, subtree: true });
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      observer.disconnect();
      return count;
    });
  expect(mutations).toBe(0);
});

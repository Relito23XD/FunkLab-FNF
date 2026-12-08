// Run only with a real Electron runtime (npm run desktop:smoke).
// On CI, point FUNKLAB_EXE at the built Windows executable.
import { _electron as electron, expect } from "@playwright/test";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
const app = await electron.launch(
  process.env.FUNKLAB_EXE
    ? {
        executablePath: resolve(process.env.FUNKLAB_EXE),
        args: [],
      }
    : { args: [resolve("desktop")] },
);
try {
  const page = await app.firstWindow();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const png = readFileSync("public/fnf/stages-preview.png");
  await page
    .context()
    .route("https://raw.githubusercontent.com/**", (r) =>
      r.fulfill({ contentType: "image/png", body: png }),
    );
  await expect(page).toHaveURL("funklab://app/index.html");
  await expect(page.locator(".tool-card")).toHaveCount(4);
  for (const id of ["character", "notes", "sprites", "stages"]) {
    await page.locator(`[data-workspace-tab=${id}]`).click();
    await expect(page.locator(".editor-entry")).toHaveCount(0, {
      timeout: 30000,
    });
    await expect(
      page.locator(`funk-editor[data-editor=${id}] canvas`).first(),
    ).toBeVisible();
  }
  const host = page.locator("funk-editor[data-editor=stages]");
  await host
    .locator(".studio-stage-navigation")
    .getByRole("button", { name: "Biblioteca", exact: true })
    .click();
  const thumb = host
    .locator('img[src^="https://raw.githubusercontent.com/"]')
    .first();
  await thumb.scrollIntoViewIfNeeded();
  await expect
    .poll(() => thumb.evaluate((i) => i.complete && i.naturalWidth > 0))
    .toBe(true);
  const runtime = await page.evaluate(async () => {
    const data = await (await fetch("data:text/plain,preview")).text();
    const url = URL.createObjectURL(new Blob(["preview"]));
    const blob = await (await fetch(url)).text();
    URL.revokeObjectURL(url);
    const local = await (await fetch("./src/funkfiles-catalog.js")).text();
    const db = await new Promise((resolve, reject) => {
      const r = indexedDB.open("funklab-native-smoke");
      r.onsuccess = () => {
        r.result.close();
        resolve(true);
      };
      r.onerror = () => reject(r.error);
    });
    return {
      data,
      blob,
      local: local.includes("FunkfilesCatalog"),
      db,
      node: typeof window.require,
    };
  });
  expect(runtime).toEqual({
    data: "preview",
    blob: "preview",
    local: true,
    db: true,
    node: "undefined",
  });
  await page.locator("[data-workspace-tab=funkfiles]").click();
  await expect(page.locator(".ff-heading h1 > span")).toHaveCSS(
    "font-family",
    /Freckle Face/,
  );
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(errors).toEqual([]);
  console.log(
    "Electron native smoke passed: private protocol, four editors, Stages thumbnails, CSP/blob, IndexedDB, Funkfiles typography, no renderer Node.",
  );
} finally {
  await app.close();
}

import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import http from "node:http";
import { editorReady } from "./project-helpers.js";
let launcher, url;
test.beforeAll(async () => {
  launcher = spawn(process.execPath, ["desktop/node-launcher.cjs"], {
    env: { ...process.env, FUNKLAB_HEADLESS_TEST: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  url = await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Launcher did not start")),
      10000,
    );
    launcher.once("error", reject);
    launcher.stdout.once("data", (data) => {
      clearTimeout(timer);
      resolve(data.toString().trim());
    });
    launcher.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error("Launcher exited " + code));
    });
  });
});
test.afterAll(() => launcher?.kill());
test("local Node app serves the complete interface with CSP and no renderer errors", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  await expect(page.locator(".tool-card")).toHaveCount(4);
  for (const id of ["character", "notes", "sprites", "stages"]) {
    await page.locator(`[data-workspace-tab=${id}]`).click();
    await editorReady(page);
    await expect(
      page.locator(`funk-editor[data-editor="${id}"]`),
    ).toBeVisible();
  }
  await page.locator("[data-workspace-tab=funkfiles]").click();
  await page.locator("[data-ff-project=midi]").click();
  await expect(page.locator(".ff-file")).toHaveCount(27);
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("local server rejects outside paths, untrusted Host, methods and symlinks", async () => {
  const current = new URL(url),
    base = current.origin,
    prefix = current.pathname.replace(/index.html$/, "");
  expect((await fetch(base + "/")).status).toBe(404);
  expect(
    (await fetch(base + prefix + "%2e%2e%2fnode-launcher.cjs")).status,
  ).toBe(403);
  expect((await fetch(url, { method: "POST" })).status).toBe(405);
  expect(
    (await fetch(base + prefix + "src/main.js")).headers.get("content-type"),
  ).toContain("text/javascript");
  const malicious = await new Promise((resolve, reject) => {
    const req = http.get(url, { headers: { host: "evil.test" } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on("error", reject);
  });
  expect(malicious).toBe(403);
  const { symlink, unlink } = await import("node:fs/promises");
  const name = "desktop/web/__outside_test__";
  await symlink("../node-launcher.cjs", name);
  try {
    expect((await fetch(base + prefix + "__outside_test__")).status).toBe(403);
  } finally {
    await unlink(name);
  }
});

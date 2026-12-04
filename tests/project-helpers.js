export function decodeProject(text) {
  const str = String(text);
  return str.startsWith("FUNKLAB/1\n")
    ? JSON.parse(str.slice("FUNKLAB/1\n".length)).payload
    : JSON.parse(str);
}

// Legacy feature regressions exercise every control in the optional complete view.
// editor-workflow.spec.js separately covers the default, simpler paths.
export async function completeView(page) {
  await page.locator(".editor-entry").waitFor({ state: "detached" });
  const toggle = page.locator("#workflow-mode");
  if ((await toggle.getAttribute("aria-pressed")) === "false")
    await toggle.click();
}

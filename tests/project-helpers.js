export function decodeProject(text) {
  const str = String(text);
  return str.startsWith("FUNKLAB/1\n")
    ? JSON.parse(str.slice("FUNKLAB/1\n".length)).payload
    : JSON.parse(str);
}

// Wait for the actual workspace. Feature tests disclose their own controls.
export async function editorReady(page) {
  await page.locator(".editor-entry").waitFor({ state: "detached" });
}
export async function notesView(host, view) {
  const select = host.locator(".notes-mobile-view");
  if (await select.isVisible()) await select.selectOption(view);
  else await host.locator(`[data-view=${view}]`).click();
}

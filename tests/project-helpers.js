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

// Main panel first, then its own local options (no global all-tools dropdown).
export async function stageTool(host, id) {
  const groups = {
    props:['props','appearance','object-camera','animations','behaviors','shaders','character-code'],
    stage:['stage','events','reset'], camera:['camera'], templates:['templates','saved'],
    effects:['effects','rain'],preview:['preview','performance'],export:['export','import','generated','diagnostics','guide'],
  };
  const labels={props:'Editar',stage:'Escenario',camera:'Cámara',templates:'Biblioteca',effects:'Efectos',preview:'Prueba',export:'Exportar'};
  const parent=Object.keys(groups).find(key=>groups[key].includes(id));
  const mobile=host.getByLabel('Panel de Stages');
  if(await mobile.isVisible())await mobile.selectOption(parent);
  else await host.locator('.studio-stage-navigation').getByRole('button',{name:labels[parent],exact:true}).click();
  const local=host.locator(`[data-stage-tool="${id}"]`);
  if(await local.count())await local.click();
}

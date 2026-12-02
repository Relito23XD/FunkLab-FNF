import type { AssetMeta, ExtraChar, Project, TargetVersion } from '../types';
import { isCharKind } from './defaults';
import { charAssetIdsOf } from './charthumb';
import { ensureRuntime } from './assets';
import { getRuntime, type RuntimeAsset } from './runtime';
import { resolveAnim } from './sparrow';
import { sharedNoteIssues } from './sharedNotes';
import { extraNoteVariantIssues } from './singingVariants';

/** The preview can display a plain PNG; native Character requires a working atlas. */
export function extraAtlasIssues(extra: ExtraChar, target: TargetVersion, sheets: readonly (RuntimeAsset | undefined)[]): string[] {
  const c = extra.custom;
  if (!c) return [];
  const issues: string[] = [];
  if (target !== '1.0' && charAssetIdsOf(c).length > 1) issues.push(`"${extra.name}" usa varias hojas: Psych 0.6/0.7 busca un solo atlas. Usa 1.0/P-Slice o importa un atlas combinado.`);
  if (!sheets.length || sheets.some((sheet) => !sheet)) issues.push(`Falta cargar una imagen de "${extra.name}". Vuelve a elegir su personaje.`);
  if (sheets.some((sheet) => sheet && (!sheet.xml || !sheet.frames?.length))) issues.push(`"${extra.name}" necesita su atlas XML/TXT valido. Un PNG sin atlas funciona en la vista previa, pero no como Character del motor.`);
  for (const sheet of sheets) {
    if (!sheet) continue;
    if (Math.max(sheet.img.naturalWidth, sheet.img.naturalHeight) > 8192) issues.push(`Una hoja de "${extra.name}" supera 8192 px y puede cerrar el juego al cargar la textura.`);
    if (sheet.frames?.some((frame) => frame.w < 0 || frame.h < 0)) issues.push(`El atlas de "${extra.name}" contiene cuadros de tamano negativo.`);
  }
  if (!(Number.isFinite(c.scale) && c.scale > 0 && Number.isFinite(extra.scale) && extra.scale > 0)) issues.push(`"${extra.name}" necesita una escala positiva y finita.`);
  if (sheets.length && sheets.every((sheet) => !!sheet?.frames?.length)) {
    const hasFrames = (name: string) => {
      const anim = c.animations.find((entry) => entry.anim === name);
      return !!anim && sheets.some((sheet) => !!sheet?.frames && resolveAnim(sheet.frames, anim.name, anim.indices).length > 0);
    };
    const dancePair = c.animations.some((a) => a.anim === 'danceLeft') && c.animations.some((a) => a.anim === 'danceRight');
    if (dancePair ? !hasFrames('danceLeft') || !hasFrames('danceRight') : !hasFrames('idle')) issues.push(`"${extra.name}" no tiene cuadros validos para ${dancePair ? 'danceLeft / danceRight' : 'idle'}. Revisa que el JSON corresponda a su PNG y XML/TXT.`);
  }
  return issues;
}

export function criticalExportIssues(p: Project, assets: AssetMeta[]): string[] {
  const issues: string[] = [...sharedNoteIssues(p), ...extraNoteVariantIssues(p)];
  for (const layer of p.layers) {
    if (isCharKind(layer.kind) || layer.kind === 'extra' || layer.kind === 'square') continue;
    const meta = assets.find((asset) => asset.path === layer.image && asset.role === 'stage');
    const rt = meta ? getRuntime(meta.id) : undefined;
    if (!layer.image || !meta || !rt) issues.push(`Falta la imagen de la capa "${layer.name}". No se generara un ZIP con rutas rotas.`);
    else {
      if (layer.kind === 'animated' && !rt.frames?.length) issues.push(`La capa animada "${layer.name}" necesita un atlas XML/TXT valido.`);
      if (Math.max(meta.width, meta.height) > 8192) issues.push(`La imagen de "${layer.name}" supera 8192 px y no es segura para la GPU.`);
    }
  }
  for (const extra of p.extraChars) {
    if (!extra.custom) continue;
    const ids = charAssetIdsOf(extra.custom);
    issues.push(...extraAtlasIssues(extra, p.settings.target, ids.map((id) => assets.some((a) => a.id === id) ? getRuntime(id) : undefined)));
  }
  return [...new Set(issues)];
}

export async function assertSafeExport(p: Project, assets: AssetMeta[]) {
  const ids = new Set(p.extraChars.flatMap((extra) => charAssetIdsOf(extra.custom)));
  for (const layer of p.layers) {
    const asset = layer.image ? assets.find((a) => a.role === 'stage' && a.path === layer.image) : undefined;
    if (asset) ids.add(asset.id);
  }
  await Promise.all([...ids].map((id) => ensureRuntime(id)));
  const issues = criticalExportIssues(p, assets);
  if (issues.length) throw new Error('Corrige estos recursos antes de instalar el escenario: ' + issues.slice(0, 5).join(' '));
}
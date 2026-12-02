import type { CustomChar, ExtraChar, ExtraNoteVariant, Project, SingingAnimationSettings, TargetVersion } from '../types';
import { uid } from './util';

export const SING_ANIMATIONS = ['singLEFT', 'singDOWN', 'singUP', 'singRIGHT'] as const;
export const RESERVED_NOTE_TYPES = new Set(['hurt note', 'hurt notes', 'hey!', 'gf sing', 'no animation', 'alt animation']);
export const noteTypeName = (value: string, fallback: string) => value.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/\.lua$/i, '').replace(/[. ]+$/, '') || fallback;

export function animationSuffix(value: string): string {
  const suffix = value.trim().replace(/[\x00-\x1f]/g, '');
  return !suffix || /^[-_]/.test(suffix) ? suffix : '-' + suffix;
}

/** null means use the chart's suffix; an empty string explicitly means normal singing. */
export function singingSuffix(settings: SingingAnimationSettings): string | null {
  if (settings.animation === 'normal') return '';
  if (settings.animation === 'alt') return '-alt';
  if (settings.animation === 'custom') return animationSuffix(settings.animationSuffix ?? '-custom');
  return null;
}

export function normalizeSingingAnimation(raw: SingingAnimationSettings): SingingAnimationSettings {
  const result: SingingAnimationSettings = {};
  if (raw.animation !== undefined) result.animation = ['chart', 'normal', 'alt', 'custom'].includes(raw.animation) ? raw.animation : 'chart';
  if (typeof raw.animationSuffix === 'string') result.animationSuffix = animationSuffix(raw.animationSuffix);
  if (typeof raw.fallbackToNormal === 'boolean') result.fallbackToNormal = raw.fallbackToNormal;
  return result;
}

export function missingSingingAnimations(c: CustomChar, settings: SingingAnimationSettings): string[] {
  const suffix = singingSuffix(settings);
  if (suffix === null) return [];
  return SING_ANIMATIONS.map((name) => name + suffix).filter((name) => !c.animations.some((anim) => anim.anim === name));
}

export function singingAnimationIssues(settings: SingingAnimationSettings): string[] {
  return settings.animation === 'custom' && !singingSuffix(settings) ? ['Escribe un sufijo para la animacion personalizada, por ejemplo -angry.'] : [];
}

export function newExtraNoteVariant(p: Project, extra: ExtraChar, kind: 'alt' | 'custom'): ExtraNoteVariant {
  const names = new Set([
    ...(p.sharedNotes ?? []).map((note) => note.noteType.toLowerCase()),
    ...p.extraChars.flatMap((entry) => [
      ...(entry.singMode === 'noteType' ? [entry.noteType.toLowerCase()] : []),
      ...(entry.noteVariants ?? []).map((variant) => variant.noteType.toLowerCase()),
    ]),
  ]);
  const base = noteTypeName(`${extra.name} ${kind === 'alt' ? 'Alt' : 'Personalizada'}`, 'Nota alternativa');
  let name = base;
  for (let i = 2; names.has(name.toLowerCase()); i++) name = `${base} ${i}`;
  const side = extra.singMode === 'dad' || extra.singMode === 'boyfriend' ? extra.singMode : extra.singMode === 'noteType' ? extra.noteSide : 'both';
  return { id: uid(), noteType: name, side, animation: kind, ...(kind === 'custom' ? { animationSuffix: '-custom' } : {}), fallbackToNormal: true, exclusive: true };
}

export function normalizeExtraNoteVariants(raw: unknown): ExtraNoteVariant[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  return raw.filter((item) => item && typeof item === 'object').map((item) => {
    const value = item as Partial<ExtraNoteVariant>;
    const id = typeof value.id === 'string' && !ids.has(value.id) ? value.id : uid();
    ids.add(id);
    return {
      ...normalizeSingingAnimation(value),
      id,
      noteType: noteTypeName(typeof value.noteType === 'string' ? value.noteType : '', 'Nota alternativa'),
      animation: value.animation === 'alt' ? 'alt' : 'custom',
      side: value.side === 'dad' || value.side === 'boyfriend' ? value.side : 'both',
      exclusive: value.exclusive !== false,
    };
  });
}

export function extraNoteVariantIssues(p: Project): string[] {
  const issues: string[] = [];
  const casing = new Map<string, string>();
  for (const extra of p.extraChars) if (extra.singMode === 'noteType') casing.set(extra.noteType.toLowerCase(), extra.noteType);
  for (const extra of p.extraChars) {
    const own = new Set(extra.singMode === 'noteType' ? [extra.noteType.toLowerCase()] : []);
    for (const variant of extra.noteVariants ?? []) {
      const key = variant.noteType.trim().toLowerCase();
      if (!key || noteTypeName(variant.noteType, '') !== variant.noteType) issues.push(`La variante de "${extra.name}" necesita un nombre de nota valido.`);
      if (RESERVED_NOTE_TYPES.has(key)) issues.push(`"${variant.noteType}" es un tipo reservado. Para el Alt del motor usa Alt Animation; para esta variante elige otro nombre.`);
      if (own.has(key)) issues.push(`"${extra.name}" tiene repetido el tipo "${variant.noteType}". Usa nombres distintos para sus notas.`);
      own.add(key);
      if (casing.has(key) && casing.get(key) !== variant.noteType) issues.push(`Usa las mismas mayusculas para "${variant.noteType}" en todas sus variantes.`);
      casing.set(key, variant.noteType);
      if (!extra.custom) issues.push(`Elige el personaje de "${extra.name}" antes de exportar sus variantes.`);
      for (const message of singingAnimationIssues(variant)) issues.push(`"${variant.noteType}": ${message}`);
    }
  }
  return [...new Set(issues)];
}

/** One resolver is shared by extras and native main characters, including Animate atlases. */
export function singingResolverHaxe(target: TargetVersion): string[] {
  return [
    'function pssSingHas(c:Dynamic, anim:String) {',
    '  if (c == null) return false;',
    ...(target !== '0.6' ? ['  if (c.isAnimateAtlas) return c.hasAnimation(anim);'] : []),
    '  return c.animation != null && c.animation.getByName(anim) != null;',
    '}',
    'function pssResolveSing(c:Dynamic, requested:String, base:String, sustain:Bool, fallback:Bool):String {',
    '  var selected = requested;',
    '  if (sustain && pssSingHas(c, requested + "-hold")) selected = requested + "-hold";',
    '  if (!pssSingHas(c, selected) && fallback) {',
    '    selected = base;',
    '    if (sustain && pssSingHas(c, base + "-hold")) selected = base + "-hold";',
    '  }',
    '  return pssSingHas(c, selected) ? selected : null;',
    '}',
  ];
}
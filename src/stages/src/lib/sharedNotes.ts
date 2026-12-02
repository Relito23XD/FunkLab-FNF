import type { CharacterSlot, Project, SharedNote } from '../types';
import { uid } from './util';
import { noteTypeName, normalizeSingingAnimation, RESERVED_NOTE_TYPES, singingAnimationIssues } from './singingVariants';

export const sharedNoteName = (value: string) => noteTypeName(value, 'Canto compartido');

export function newSharedNote(p: Project, slot: CharacterSlot): SharedNote {
  const names = new Set([
    ...(p.sharedNotes ?? []).map((note) => note.noteType.toLowerCase()),
    ...p.extraChars.filter((extra) => extra.singMode === 'noteType').map((extra) => extra.noteType.toLowerCase()),
    ...p.extraChars.flatMap((extra) => (extra.noteVariants ?? []).map((variant) => variant.noteType.toLowerCase())),
  ]);
  let noteType = 'Canto compartido';
  for (let i = 2; names.has(noteType.toLowerCase()); i++) noteType = `Canto compartido ${i}`;
  return { id: uid(), noteType, side: 'both', singers: [slot] };
}

export function normalizeSharedNotes(raw: unknown, slots: ReadonlySet<string>): SharedNote[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  return raw.filter((item) => item && typeof item === 'object').map((item) => {
    const note = item as Partial<SharedNote>;
    const id = typeof note.id === 'string' && !ids.has(note.id) ? note.id : uid();
    ids.add(id);
    return {
      ...normalizeSingingAnimation(note),
      id,
      noteType: sharedNoteName(typeof note.noteType === 'string' ? note.noteType : ''),
      side: note.side === 'dad' || note.side === 'boyfriend' ? note.side : 'both',
      singers: [...new Set(Array.isArray(note.singers) ? note.singers.filter((slot): slot is CharacterSlot => typeof slot === 'string' && slots.has(slot)) : [])],
    };
  });
}

export function sharedNoteSingers(p: Project, note: SharedNote): CharacterSlot[] {
  return [...new Set(note.singers)].filter((slot) => {
    if (slot === 'gf') return !p.settings.hideGirlfriend;
    if (slot === 'dad' || slot === 'boyfriend') return true;
    return p.extraChars.some((extra) => `xchar_${extra.id}` === slot && !!extra.custom);
  });
}

export function sharedNoteIssues(p: Project): string[] {
  const issues: string[] = [];
  const names = new Set<string>();
  const oldTypes = new Set(p.extraChars.flatMap((extra) => [
    ...(extra.singMode === 'noteType' ? [extra.noteType.toLowerCase()] : []),
    ...(extra.noteVariants ?? []).map((variant) => variant.noteType.toLowerCase()),
  ]));
  for (const note of p.sharedNotes ?? []) {
    const key = note.noteType.trim().toLowerCase();
    if (!key || sharedNoteName(note.noteType) !== note.noteType) issues.push(`La nota compartida "${note.noteType}" necesita un nombre de archivo valido.`);
    if (RESERVED_NOTE_TYPES.has(key)) issues.push(`"${note.noteType}" es un tipo reservado del motor. Elige otro nombre para la nota compartida.`);
    if (names.has(key) || oldTypes.has(key)) issues.push(`El tipo de nota "${note.noteType}" esta repetido. Usa un nombre distinto para cada nota compartida.`);
    names.add(key);
    for (const message of singingAnimationIssues(note)) issues.push(`"${note.noteType}": ${message}`);
    if (!sharedNoteSingers(p, note).length) issues.push(`Selecciona al menos un personaje activo para la nota "${note.noteType}".`);
    for (const slot of note.singers) {
      const extra = p.extraChars.find((entry) => `xchar_${entry.id}` === slot);
      if (extra && !extra.custom) issues.push(`Elige el personaje de "${extra.name}" antes de usarlo en "${note.noteType}".`);
    }
  }
  return [...new Set(issues)];
}
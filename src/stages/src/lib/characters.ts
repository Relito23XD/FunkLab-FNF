import type { CharacterSetup, CharacterSlot, CharKey, ExtraChar, Layer, Project } from '../types';
import { CHAR_INFO, CHAR_KEYS, isCharKind } from './defaults';
import { isDraft } from 'immer';

export const extraSlot = (id: string): CharacterSlot => `xchar_${id}`;
const extraIndexes = new WeakMap<ExtraChar[], { length: number; slots: Map<CharacterSlot, ExtraChar> }>();

export function extraCharacter(project: Project, slot: CharacterSlot): ExtraChar | undefined {
  if (!slot.startsWith('xchar_')) return undefined;
  const extras = project.extraChars ?? [];
  if (isDraft(project) || isDraft(extras)) return extras.find((extra) => extraSlot(extra.id) === slot);
  let index = extraIndexes.get(extras);
  if (!index || index.length !== extras.length) {
    index = { length: extras.length, slots: new Map(extras.map((extra) => [extraSlot(extra.id), extra])) };
    extraIndexes.set(extras, index);
  }
  return index.slots.get(slot);
}

export function characterSetup(project: Project, slot: CharacterSlot): CharacterSetup | undefined {
  return slot.startsWith('xchar_') ? extraCharacter(project, slot) : project.characters[slot as CharKey];
}

export function characterRole(project: Project, slot: CharacterSlot): CharKey {
  return slot.startsWith('xchar_') ? extraCharacter(project, slot)?.role ?? 'dad' : slot as CharKey;
}

export function characterInfo(project: Project, slot: CharacterSlot) {
  const extra = extraCharacter(project, slot);
  const info = CHAR_INFO[characterRole(project, slot)];
  return extra ? { ...info, label: `${extra.name} (extra)`, short: extra.name, color: '#f59e0b', group: extra.name } : info;
}

export function characterTag(project: Project, slot: CharacterSlot): string {
  return extraCharacter(project, slot)?.name ?? slot;
}

export function characterSlotOf(layer: Layer): CharacterSlot | null {
  if (isCharKind(layer.kind)) return layer.kind;
  return layer.kind === 'extra' ? layer.id as CharacterSlot : null;
}

export const isCharacterLayer = (layer: Layer) => characterSlotOf(layer) !== null;

export function characterSlots(project: Project): CharacterSlot[] {
  return [...CHAR_KEYS, ...(project.extraChars ?? []).map((extra) => extraSlot(extra.id))];
}

export function characterSetups(project: Project): CharacterSetup[] {
  return [...Object.values(project.characters ?? {}), ...(project.extraChars ?? [])];
}
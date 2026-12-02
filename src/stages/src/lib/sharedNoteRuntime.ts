import type JSZip from 'jszip';
import type { Project, SharedNote } from '../types';
import { sharedNoteName, sharedNoteSingers } from './sharedNotes';
import { singingResolverHaxe, singingSuffix } from './singingVariants';

const q = (value: string) => "'" + value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n') + "'";

export function sharedNoteTypeLua(note: SharedNote): string {
  const side = note.side === 'both' ? 'true' : note.side === 'boyfriend' ? 'mustPress' : 'not mustPress';
  return [
    '-- Shared singers are animated once by the active stage note callbacks.',
    'function onCreate()',
    '\tfor i = 0, getProperty("unspawnNotes.length") - 1 do',
    '\t\tlocal mustPress = getPropertyFromGroup("unspawnNotes", i, "mustPress")',
    `\t\tif getPropertyFromGroup("unspawnNotes", i, "noteType") == ${q(note.noteType)} and (${side}) then`,
    '\t\t\tsetPropertyFromGroup("unspawnNotes", i, "noAnimation", true)',
    '\t\tend', '\tend', 'end', '',
  ].join('\n');
}

export function addSharedNoteFiles(zip: JSZip, root: string, p: Project) {
  for (const note of p.sharedNotes ?? []) zip.file(root + 'custom_notetypes/' + sharedNoteName(note.noteType) + '.lua', sharedNoteTypeLua(note));
}

export function sharedNoteRuntime(p: Project) {
  const notes = p.sharedNotes ?? [];
  if (!notes.length) return { active: false, haxe: [], config: [], functions: [] };
  const entries = notes.map((note) => {
    const singers = sharedNoteSingers(p, note).map((slot) => {
      const extra = p.extraChars.find((entry) => `xchar_${entry.id}` === slot);
      return `{tag=${q(extra ? extra.name : slot)}, extra=${!!extra}}`;
    });
    const suffix = singingSuffix(note);
    return `{noteType=${q(note.noteType)}, side=${q(note.side)}, singers={${singers.join(', ')}}${suffix !== null ? `, suffix=${q(suffix)}, fallback=${note.fallbackToNormal !== false}` : ''}}`;
  });
  const currentName = p.settings.target === '0.6'
    ? '(c.animation != null && c.animation.curAnim != null ? c.animation.curAnim.name : "")'
    : 'c.getAnimationName()';
  const haxe = [
    ...singingResolverHaxe(p.settings.target),
    'function pssSharedCharacter(tag:String) {',
    '  if (tag == "boyfriend") return game.boyfriend;',
    '  if (tag == "dad") return game.dad;',
    '  if (tag == "gf") return game.gf;',
    '  return null;',
    '}',
    'function pssSharedHas(c:Dynamic, anim:String) {',
    '  return pssSingHas(c, anim);',
    '}',
    'function pssSharedVariantSing(tag:String, anim:String, sustain:Bool, step:Float, base:String, fallback:Bool):Float {',
    '  var c = pssSharedCharacter(tag);',
    '  if (c == null || c.stunned) return 0;',
    '  var selected = pssResolveSing(c, anim, base, sustain, fallback);',
    '  if (selected == null) return 0;',
    `  var current = ${currentName};`,
    '  if (!sustain || (current != selected && current != selected + "-loop")) c.playAnim(selected, true);',
    '  c.specialAnim = false; c.holdTimer = 0;',
    '  return step * c.singDuration;',
    '}',
    'function pssSharedSing(tag:String, anim:String, sustain:Bool, step:Float):Float {',
    '  return pssSharedVariantSing(tag, anim, sustain, step, anim.split("-alt")[0], true);',
    '}',
    'function pssSharedRecover(tag:String, step:Float):Float {',
    '  var c = pssSharedCharacter(tag);',
    '  if (c == null || !c.isPlayer || c.stunned || c.specialAnim) return 0;',
    `  var current = ${currentName};`,
    '  if (current == null || current.indexOf("sing") != 0) return 0;',
    // A later ordinary BF note may have reset holdTimer. Do not cut it short.
    '  var remaining = step * c.singDuration - c.holdTimer;',
    '  if (remaining > 0.0001) return remaining;',
    '  c.dance(); c.holdTimer = 0;',
    '  return 0;',
    '}',
  ];
  const config = [
    'local sharedReady = false',
    `local sharedNotes = {${entries.join(',\n\t')}}`,
    'local sharedHeld = {}',
  ];
  const functions = [
    'local function sharedNoteHit(side, id, direction, noteType, sustain)',
    '\tfor _, note in ipairs(sharedNotes) do',
    '\t\tif note.noteType == noteType and (note.side == "both" or note.side == side) then',
    '\t\t\tif not sharedReady then return true end',
    '\t\t\tlocal directions = {"LEFT", "DOWN", "UP", "RIGHT"}',
    '\t\t\tlocal suffix = noteType == "Alt Animation" and "-alt" or ""',
    ...(p.settings.target !== '0.6' ? ['\t\t\tif id ~= nil and id >= 0 then suffix = getPropertyFromGroup("notes", id, "animSuffix") or suffix end'] : []),
    '\t\t\tlocal base = "sing" .. directions[direction % 4 + 1]',
    '\t\t\tlocal customized = note.suffix ~= nil',
    '\t\t\tlocal anim = base .. (customized and note.suffix or suffix)',
    '\t\t\tlocal step = (stepCrochet or 125) * 0.0011 / (playbackRate or 1)',
    '\t\t\tlocal seen = {}',
    '\t\t\tfor _, singer in ipairs(note.singers) do',
    '\t\t\t\tlocal tag = (singer.extra and P or "") .. singer.tag',
    '\t\t\t\tif not seen[tag] then',
    '\t\t\t\t\tseen[tag] = true',
    '\t\t\t\t\tif singer.extra then',
    '\t\t\t\t\t\tfor _, cfg in ipairs(extraCharacters) do',
    '\t\t\t\t\t\t\tif cfg.name == singer.tag and cfg.ready then',
    '\t\t\t\t\t\t\t\tif customized then singExtra(cfg, anim, sustain == true, base, note.fallback)',
    '\t\t\t\t\t\t\t\telse singExtra(cfg, anim, sustain == true) end',
    '\t\t\t\t\t\t\tend',
    '\t\t\t\t\t\tend',
    '\t\t\t\t\telse',
    '\t\t\t\t\t\tlocal hold',
    '\t\t\t\t\t\tif customized then hold = extraCall("pssSharedVariantSing", {tag, anim, sustain == true, step, base, note.fallback ~= false})',
    '\t\t\t\t\t\telse hold = extraCall("pssSharedSing", {tag, anim, sustain == true, step}) end',
    '\t\t\t\t\t\tif tag == "boyfriend" and type(hold) == "number" and hold > 0 then sharedHeld[tag] = hold end',
    '\t\t\t\t\tend',
    '\t\t\t\tend',
    '\t\t\tend',
    '\t\t\treturn true',
    '\t\tend',
    '\tend',
    '\treturn false',
    'end',
    'local function updateSharedNotes(elapsed)',
    '\tfor tag, remaining in pairs(sharedHeld) do',
    '\t\tremaining = remaining - elapsed',
    '\t\tif remaining <= 0 then',
    '\t\t\tlocal step = (stepCrochet or 125) * 0.0011 / (playbackRate or 1)',
    '\t\t\tlocal nextHold = extraCall("pssSharedRecover", {tag, step})',
    '\t\t\tsharedHeld[tag] = type(nextHold) == "number" and nextHold > 0 and nextHold or nil',
    '\t\telse sharedHeld[tag] = remaining end',
    '\tend',
    'end',
  ];
  return { active: true, haxe, config, functions };
}
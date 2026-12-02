import type JSZip from 'jszip';
import type { AssetMeta, ExtraChar, Project } from '../types';
import { ensureRuntime } from './assets';
import { extraSlot } from './characters';
import { charAssetIdsOf } from './charthumb';
import { getRuntime } from './runtime';
import { shaderFilesFor, shaderLuaBlock, isActive } from './shaders';
import { atlasExt } from './sparrow';
import { normHex, num, sanitizeTag } from './util';
import { addSharedNoteFiles, sharedNoteRuntime } from './sharedNoteRuntime';
import { singingResolverHaxe, singingSuffix } from './singingVariants';
import { characterReadyKey } from './characterScripts';

const q = (value: string) => "'" + value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n') + "'";
const hq = (value: string) => JSON.stringify(value);
const stageName = (p: Project) => p.settings.name.trim().replace(/[^A-Za-z0-9_\-]/g, '_') || 'stage';
const assetKey = (id: string) => {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return sanitizeTag(id).slice(-32) + '_' + (hash >>> 0).toString(36);
};

export const extraCharacterFile = (p: Project, e: ExtraChar) => `pss_${stageName(p)}_${sanitizeTag(e.name)}`;
export const extraImagePaths = (p: Project, e: ExtraChar) => charAssetIdsOf(e.custom).map((id) => `characters/pss_${stageName(p)}_assets/${assetKey(id)}`);

/** Register native Character instances, rather than recreating their animations as Lua sprites. */
export function extraCharacterRuntime(p: Project) {
  const extras = p.extraChars.filter((e) => e.custom);
  const shared = sharedNoteRuntime(p);
  if (!extras.length && !shared.active) return { declarations: [], callbacks: [], active: false };
  const hasVariants = extras.some((extra) => extra.noteVariants?.length);
  const entries = extras.map((e) => {
    const variants = (e.noteVariants ?? []).map((variant) => `{noteType=${q(variant.noteType)}, side=${q(variant.side)}, suffix=${q(singingSuffix(variant) ?? '')}, fallback=${variant.fallbackToNormal !== false}}`);
    return `{name=${q(e.name)}, mode=${q(e.singMode)}, noteType=${q(e.noteType)}, side=${q(e.noteSide)}, player=${e.role === 'boyfriend'}, held=0${variants.length ? ', variants={' + variants.join(', ') + '}' : ''}}`;
  });
  const hx: string[] = [
    ...(!shared.active ? singingResolverHaxe(p.settings.target) : []),
    'function pssExtraVariantAnimate(tag:String, anim:String, sustain:Bool, base:String, fallback:Bool) {',
    '  var c = game.variables.get(tag);',
    '  if (c == null) return false;',
    '  if (anim == "idle" || anim == "dance") { c.specialAnim = false; c.dance(); c.holdTimer = 0; return true; }',
    '  var selected = pssResolveSing(c, anim, base, sustain, fallback);',
    '  if (selected == null) return false;',
    '  var current = c.animation.curAnim;',
    '  if (!sustain || current == null || (current.name != selected && current.name != selected + "-loop")) c.playAnim(selected, true);',
    '  c.specialAnim = selected.indexOf("sing") != 0;',
    '  c.holdTimer = 0;',
    '  return true;',
    '}',
    'function pssExtraAnimate(tag:String, anim:String, sustain:Bool) {',
    '  return pssExtraVariantAnimate(tag, anim, sustain, anim.split("-alt")[0], true);',
    '}',
    'function pssExtraDance(tag:String, force:Bool) {',
    '  var c = game.variables.get(tag);',
    '  if (c == null || c.stunned || c.specialAnim) return;',
    '  var current = c.animation.curAnim;',
    '  if (!force && current != null && current.name.indexOf("sing") == 0) return;',
    '  c.dance(); c.holdTimer = 0;',
    '}',
    'function pssExtraObject(tag:String) {',
    '  if (tag == "gfGroup") return game.gfGroup;',
    '  if (tag == "dadGroup") return game.dadGroup;',
    '  if (tag == "boyfriendGroup") return game.boyfriendGroup;',
    '  var object = game.variables.get(tag);',
    '  if (object == null) object = game.getLuaObject(tag);',
    '  return object;',
    '}',
    'function pssExtraExists(tag:String) {',
    '  var c = game.variables.get(tag);',
    '  return c != null && c.frames != null && c.animation != null && c.animation.curAnim != null;',
    '}',
    'function pssExtraFocus(tag:String) {',
    `  if (tag == "") { game.isCameraOnForcedPos = false; game.defaultCamZoom = ${num(p.settings.defaultZoom)}; return; }`,
    '  var c = game.variables.get(tag);',
    '  var cfg = game.variables.get("pssExtraCamera_" + tag);',
    '  if (c == null || cfg == null) return;',
    '  var middle = c.getMidpoint();',
    '  var x = middle.x + c.cameraPosition[0] + cfg.x;',
    '  var y = middle.y + c.cameraPosition[1] + cfg.y;',
    '  if (cfg.role == "dad") { x += 150; y -= 100; }',
    '  if (cfg.role == "boyfriend") { x = middle.x - 100 - c.cameraPosition[0] + cfg.x; y -= 100; }',
    '  game.isCameraOnForcedPos = true;',
    '  game.camFollow.set(x, y);',
    '  game.defaultCamZoom = cfg.zoom;',
    '}',
  ];
  hx.push(...shared.haxe);
  for (const e of extras) {
    const scroll = e.scrollOverride ? [e.scrollX, e.scrollY] : e.role === 'gf' ? [0.95, 0.95] : [1, 1];
    hx.push('try {',
      `  var tag = pssExtraPrefix + ${hq(e.name)};`,
      '  if (game.variables.get(tag) == null) {',
      `    var c = new Character(${num(e.x)}, ${num(e.y)}, ${hq(extraCharacterFile(p, e))}, ${e.role === 'boyfriend'});`,
      '    if (c.frames == null || c.animation == null || c.animation.curAnim == null) { c.destroy(); throw "Character sin atlas o animacion inicial"; }',
      '    c.x += c.positionArray[0]; c.y += c.positionArray[1];',
      `    c.scale.set(c.scale.x * ${num(e.scale)}, c.scale.y * ${num(e.scale)}); c.updateHitbox();`,
      `    c.flipX = c.flipX != ${e.flipX};`,
      `    c.scrollFactor.set(${num(scroll[0])}, ${num(scroll[1])});`,
      `    c.alpha = ${num(e.alpha)}; c.color = 0xFF${normHex(e.tint)};`,
      '    c.dance();',
      '    c.visible = false;',
      '    game.variables.set(tag, c); game.add(c);',
      `    game.variables.set("pssExtraCamera_" + tag, {x:${num(e.camX)}, y:${num(e.camY)}, role:${hq(e.role)}, zoom:${num(e.focusZoom > 0 ? e.focusZoom : p.settings.defaultZoom)}});`,
      '  }',
      `  if (pssExtraExists(tag)) game.variables.set(${hq(characterReadyKey(p, extraSlot(e.id)))}, tag);`,
      '} catch (error:Dynamic) { trace("[Psych Stage Studio] No se pudo crear el extra: " + error); }',
    );
  }
  // Reverse placement keeps consecutive extras in the exact same layer order as the editor.
  for (const layer of [...p.layers].reverse()) {
    const e = extras.find((entry) => extraSlot(entry.id) === layer.id);
    if (!e) continue;
    const index = p.layers.indexOf(layer);
    const tagOf = (l: typeof layer) => l.kind === 'gf' || l.kind === 'dad' || l.kind === 'boyfriend' ? hq(l.kind + 'Group') : `pssExtraPrefix + ${hq(l.name)}`;
    hx.push('{', `  var c = game.variables.get(pssExtraPrefix + ${hq(e.name)});`,
      '  if (c != null) {',
      '  var anchor = null;',
      `  for (tag in [${p.layers.slice(index + 1).filter((l) => l.camera === 'game').map(tagOf).join(', ')}]) {`,
      '    var object = pssExtraObject(tag);',
      '    if (object != null && game.members.indexOf(object) >= 0) { anchor = object; break; }',
      '  }',
      '  game.remove(c, true);',
      '  if (anchor != null) game.insert(game.members.indexOf(anchor), c);',
      '  else {',
      `    for (tag in [${p.layers.slice(0, index).reverse().filter((l) => l.camera === 'game').map(tagOf).join(', ')}]) {`,
      '      var object = pssExtraObject(tag);',
      '      if (object != null && game.members.indexOf(object) >= 0) { anchor = object; break; }',
      '    }',
      '    if (anchor != null) game.insert(game.members.indexOf(anchor) + 1, c); else game.add(c);',
      '  }', '  }', '}',
    );
  }
  hx.push('return true;');
  const fx = extras.filter((e) => isActive(e.shader)).map((e) => ({ tag: e.name, fx: e.shader!, isChar: true, luaTag: `P .. ${q(e.name)}`, cond: `extraObjects[P .. ${q(e.name)}] == true` }));
  const declarations = [
    '-- Native extra characters: Character.hx + the engine note callbacks.',
    `local extraCharacters = {${entries.join(',\n\t')}}`,
    'local extraReady = false',
    'local extraCamera = false',
    'local extraObjects = {}',
    ...shared.config,
    'local function extraCall(fn, args)',
    '\tif runHaxeFunction ~= nil then',
    '\t\tlocal ok, result = pcall(runHaxeFunction, fn, args)',
    '\t\tif ok then return result end',
    '\t\treturn nil',
    '\tend',
    '\t-- Psych 0.6.3 has runHaxeCode but not runHaxeFunction.',
    '\tlocal values = {}',
    '\tfor _, value in ipairs(args) do',
    '\t\ttable.insert(values, type(value) == "string" and string.format("%q", value) or tostring(value))',
    '\tend',
    '\tlocal ok, result = pcall(runHaxeCode, fn .. "(" .. table.concat(values, ",") .. ");")',
    '\treturn ok and result or nil',
    'end',
    'local function setupExtraCharacters()',
    shared.active ? '\tif extraReady or sharedReady then return end' : '\tif extraReady then return end',
    '\tif runHaxeCode == nil or addHaxeLibrary == nil then',
    '\t\tdebugPrint("Extra characters require an engine build with HScript enabled.")',
    '\t\treturn',
    '\tend',
    `\taddHaxeLibrary('Character'${p.settings.target === '0.6' ? '' : ", 'objects'"})`,
    '\tlocal ok, initialized = pcall(runHaxeCode, "var pssExtraPrefix = " .. string.format("%q", P) .. ";\\n" .. [[',
    ...hx.map((line) => '\t\t' + line),
    '\t]])',
    '\tif not ok or initialized ~= true then',
    '\t\tdebugPrint("Psych Stage Studio: no se pudo iniciar HScript. Las capas siguen disponibles; revisa Lua/HScript y el registro del motor.")',
    '\t\treturn',
    '\tend',
    '\tlocal count = 0',
    '\tfor _, cfg in ipairs(extraCharacters) do',
    '\t\tlocal tag = P .. cfg.name',
    '\t\tcfg.ready = extraCall("pssExtraExists", {tag}) == true',
    '\t\tif cfg.ready then',
    '\t\t\textraObjects[tag] = true',
    '\t\t\tcount = count + 1',
    '\t\t\taddStageObject(tag, true)',
    '\t\t\tif not MAIN then setProperty(tag .. ".visible", false) end',
    '\t\tend',
    '\tend',
    '\textraReady = count > 0',
    ...(shared.active ? ['\tsharedReady = true'] : []),
    'end',
    'local function activateExtraCharacters()',
    '\tif not extraReady then return end',
    '\tif initLuaShader ~= nil and setSpriteShader ~= nil then',
    ...shaderLuaBlock(fx).map((line) => '\t\t' + line),
    '\tend',
  ];
  declarations.push('end',
    'local function deactivateExtraCharacters()',
    '\tif extraCamera then extraCall("pssExtraFocus", {""}); extraCamera = false end',
    ...(shared.active ? ['\tsharedHeld = {}'] : []),
    'end',
    'local function singExtra(cfg, anim, sustain, base, fallback)',
    '\tlocal tag = P .. cfg.name',
    '\tlocal played',
    '\tif base ~= nil then played = extraCall("pssExtraVariantAnimate", {tag, anim, sustain, base, fallback ~= false})',
    '\telse played = extraCall("pssExtraAnimate", {tag, anim, sustain}) end',
    '\tif played == true then',
    '\t\tcfg.held = string.sub(anim, 1, 4) == "sing" and ((stepCrochet or 125) * 0.0011 * (getProperty(tag .. ".singDuration") or 4) / (playbackRate or 1)) or 0',
    '\tend',
    'end',
    ...shared.functions,
    'local function extraNoteHit(side, id, direction, noteType, sustain)',
    ...(shared.active ? ['\tif not stageActive then return end', '\tif sharedNoteHit(side, id, direction, noteType, sustain) then return end', '\tif not extraReady then return end'] : ['\tif not stageActive or not extraReady then return end']),
    '\tlocal directions = {"LEFT", "DOWN", "UP", "RIGHT"}',
    '\tlocal suffix = noteType == "Alt Animation" and "-alt" or ""',
    ...(p.settings.target !== '0.6' ? ['\tif id ~= nil and id >= 0 then suffix = getPropertyFromGroup("notes", id, "animSuffix") or suffix end'] : []),
    '\tfor _, cfg in ipairs(extraCharacters) do',
    ...(hasVariants ? [
      '\t\tlocal variant = nil',
      '\t\tfor _, candidate in ipairs(cfg.variants or {}) do',
      '\t\t\tif candidate.noteType == noteType and (candidate.side == "both" or candidate.side == side) then variant = candidate; break end',
      '\t\tend',
    ] : []),
    '\t\tlocal matches = cfg.mode == side or cfg.mode == "both" or (cfg.mode == "noteType" and cfg.noteType == noteType and (cfg.side == "both" or cfg.side == side))',
    ...(hasVariants ? [
      '\t\tif cfg.ready and (variant ~= nil or matches) then',
      '\t\t\tlocal base = "sing" .. directions[direction % 4 + 1]',
      '\t\t\tif variant ~= nil then singExtra(cfg, base .. variant.suffix, sustain == true, base, variant.fallback)',
      '\t\t\telse singExtra(cfg, base .. suffix, sustain == true) end',
      '\t\tend',
    ] : ['\t\tif cfg.ready and matches then singExtra(cfg, "sing" .. directions[direction % 4 + 1] .. suffix, sustain == true) end']),
    '\tend',
    'end',
    'local function extraCharactersBeat()',
    '\tif not extraReady then return end',
    '\tfor _, cfg in ipairs(extraCharacters) do',
    '\t\tif cfg.ready then',
    '\t\t\tlocal interval = math.max(1, getProperty(P .. cfg.name .. ".danceEveryNumBeats") or 2)',
    '\t\t\tif cfg.held <= 0 and curBeat % interval == 0 then extraCall("pssExtraDance", {P .. cfg.name, false}) end',
    '\t\tend',
    '\tend',
    'end',
    'local function updateExtraCharacters(elapsed, t)',
    ...(shared.active ? ['\tif not extraReady and not sharedReady then return end', '\tif sharedReady then updateSharedNotes(elapsed) end'] : ['\tif not extraReady then return end']),
    '\tfor _, cfg in ipairs(extraCharacters) do',
    '\t\tif cfg.ready and cfg.held > 0 then',
    '\t\t\tcfg.held = cfg.held - elapsed',
    '\t\t\t-- Non-player Characters already return to idle in Character.update().',
    '\t\t\tif cfg.held <= 0 and cfg.player then extraCall("pssExtraDance", {P .. cfg.name, true}) end',
    '\t\tend',
    '\tend',
  );
  declarations.push('end', '');
  const callbacks = [
    'function goodNoteHit(id, direction, noteType, isSustainNote)',
    '\textraNoteHit("boyfriend", id, direction, noteType, isSustainNote)',
    'end',
    'function opponentNoteHit(id, direction, noteType, isSustainNote)',
    '\textraNoteHit("dad", id, direction, noteType, isSustainNote)',
    'end',
    'function onEvent(name, value1, value2)',
    '\tif not stageActive or not extraReady then return end',
    '\tif name == "Enfocar extra" then',
    '\t\tif value1 == nil or value1 == "" then extraCall("pssExtraFocus", {""}); extraCamera = false; return end',
    '\t\tfor _, cfg in ipairs(extraCharacters) do',
    '\t\t\tif cfg.ready and cfg.name == value1 then extraCall("pssExtraFocus", {P .. cfg.name}); extraCamera = true end',
    '\t\tend',
    '\telseif name == "Cantar extra" then',
    '\t\tfor _, cfg in ipairs(extraCharacters) do',
    '\t\t\tif cfg.ready and cfg.name == value1 then singExtra(cfg, (value2 == nil or value2 == "") and "idle" or value2, false) end',
    '\t\tend',
    '\tend',
    'end', '',
  ];
  return { declarations, callbacks, active: true };
}

export async function addExtraCharacterFiles(zip: JSZip, root: string, p: Project, assets: AssetMeta[]) {
  const extras = p.extraChars.filter((e) => e.custom);
  for (const e of extras) {
    const c = e.custom!;
    const ids = charAssetIdsOf(c);
    const paths = extraImagePaths(p, e);
    for (let index = 0; index < ids.length; index++) {
      const meta = assets.find((a) => a.id === ids[index]);
      if (!meta || !(await ensureRuntime(meta.id))) throw new Error(`Falta la imagen del personaje extra "${e.name}". Vuelve a elegirlo en Capas.`);
      const rt = getRuntime(meta.id)!;
      zip.file(root + 'images/' + paths[index] + '.png', rt.png, { compression: 'STORE' });
      if (rt.xml) zip.file(root + 'images/' + paths[index] + '.' + atlasExt(rt.xml), rt.xml);
    }
    const color = normHex(c.healthColor ?? 'AFAFAF');
    const json = {
      ...c.originalJson,
      image: paths.join(', '),
      animations: c.animations,
      scale: c.scale,
      sing_duration: c.singDuration ?? 4,
      healthicon: c.healthIcon ?? 'face',
      position: c.position,
      camera_position: c.cameraPosition,
      flip_x: c.flipX,
      no_antialiasing: !c.antialiasing,
      healthbar_colors: [0, 2, 4].map((i) => parseInt(color.slice(i, i + 2), 16)),
    };
    zip.file(root + 'characters/' + extraCharacterFile(p, e) + '.json', JSON.stringify(json, null, '\t'));
    for (const file of shaderFilesFor(isActive(e.shader) ? [{ tag: e.name, fx: e.shader!, isChar: true }] : [])) zip.file(root + 'shaders/' + file.file + '.frag', file.code);
  }
  const noteTypes = [...new Set(extras.flatMap((e) => [
    ...(e.singMode === 'noteType' ? [e.noteType] : []),
    ...(e.noteVariants ?? []).map((variant) => variant.noteType),
  ]))];
  for (const type of noteTypes) {
    const matches = extras.flatMap((e) => [
      ...(e.singMode === 'noteType' && e.noteType === type && e.exclusive ? [e.noteSide] : []),
      ...(e.noteVariants ?? []).filter((variant) => variant.noteType === type && variant.exclusive).map((variant) => variant.side),
    ]);
    const sides = [...new Set(matches)].map((side) => side === 'both' ? 'true' : side === 'boyfriend' ? 'mustPress' : 'not mustPress');
    const code = [
      '-- Singing is handled by the stage goodNoteHit / opponentNoteHit callbacks.',
      ...(matches.length ? [
        'function onCreate()',
        '\tfor i = 0, getProperty("unspawnNotes.length") - 1 do',
        '\t\tlocal mustPress = getPropertyFromGroup("unspawnNotes", i, "mustPress")',
        `\t\tif getPropertyFromGroup("unspawnNotes", i, "noteType") == ${q(type)} and (${sides.join(' or ')}) then`,
        '\t\t\tsetPropertyFromGroup("unspawnNotes", i, "noAnimation", true)',
        '\t\tend', '\tend', 'end',
      ] : []), '',
    ];
    zip.file(root + 'custom_notetypes/' + type.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_') + '.lua', code.join('\n'));
  }
  if (extras.length) {
    for (const [name, text] of [
      ['Cantar extra', 'Value 1: tag del personaje extra.\nValue 2: singLEFT, singDOWN, singUP, singRIGHT, idle o una animacion del JSON.\nOpcional: el canto normal sigue las notas del chart.'],
      ['Enfocar extra', 'Value 1: tag del personaje extra. Vacio devuelve la camara al chart.\nUsa los offsets de camara y zoom configurados para el personaje.'],
    ]) {
      zip.file(root + 'custom_events/' + name + '.lua', '-- This event is handled by the active stage script.\n');
      zip.file(root + 'custom_events/' + name + '.txt', text);
    }
  }
  addSharedNoteFiles(zip, root, p);
}
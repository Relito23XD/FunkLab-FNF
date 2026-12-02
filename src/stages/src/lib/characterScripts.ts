import type { CharacterSlot, Project } from '../types';
import { characterSetup, characterSlots, characterTag, extraCharacter } from './characters';
import { fragUniforms, preparePsychFrag } from './customFrag';
import { sanitizeTag } from './util';

const q = (value: string) => "'" + value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n') + "'";
const stageName = (p: Project) => p.settings.name.trim().replace(/[^A-Za-z0-9_\-]/g, '_') || 'stage';
const identity = (value: string) => {
  let hash = 2166136261;
  for (const char of value) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return sanitizeTag(value).slice(-32) + '_' + (hash >>> 0).toString(36);
};

export function characterScriptStem(p: Project, slot: CharacterSlot): string {
  const extra = extraCharacter(p, slot);
  return stageName(p) + '_' + (extra ? 'extra_' + identity(extra.id) : slot);
}

export const characterScriptFile = (p: Project, slot: CharacterSlot) => 'scripts/' + characterScriptStem(p, slot) + '.lua';
export const characterFragName = (p: Project, slot: CharacterSlot) => 'pss_character_' + characterScriptStem(p, slot);
export const characterReadyKey = (p: Project, slot: CharacterSlot) => 'pss_char_ready_' + characterScriptStem(p, slot);

export interface CharacterScriptMetadata {
  slot: CharacterSlot;
  file: string;
  customCode: string;
  customFrag: string;
}

export function characterScriptDefinitions(p: Project): CharacterScriptMetadata[] {
  return characterSlots(p).flatMap((slot) => {
    const c = characterSetup(p, slot);
    return c && (c.customCode?.trim() || c.customFrag?.trim()) ? [{ slot, file: characterScriptFile(p, slot), customCode: c.customCode ?? '', customFrag: c.customFrag ?? '' }] : [];
  });
}

const hooks = ['onCreate', 'onCreatePost', 'onUpdate', 'onUpdatePost', 'onBeatHit', 'onStepHit', 'onEvent', 'goodNoteHit', 'opponentNoteHit', 'noteMiss', 'noteMissPress', 'onSongStart', 'onStartCountdown', 'onCountdownTick', 'onEndSong', 'onTimerCompleted', 'onTweenCompleted', 'onPause', 'onResume', 'onMoveCamera', 'onDestroy', 'onStageActivate', 'onStageDeactivate', 'onStageChanged'] as const;

/** Snippets run once per frame; full Lua callback scripts keep their own local state. */
export function buildCharacterScript(p: Project, slot: CharacterSlot): string {
  const c = characterSetup(p, slot);
  if (!c) return '';
  const extra = extraCharacter(p, slot);
  const hasFrag = !!c.customFrag?.trim();
  const frag = characterFragName(p, slot);
  const fInfo = hasFrag ? fragUniforms(preparePsychFrag(c.customFrag!)) : null;
  const initFragExtras = [
    ...(fInfo?.iResolutionDeclared
      ? [
          `if setShaderFloatArray ~= nil then setShaderFloatArray(TAG, 'iResolution', ${fInfo.iResolutionDeclared === 'vec2' ? '{screenWidth, screenHeight}' : '{screenWidth, screenHeight, 1}'}) end`,
        ]
      : []),
  ];
  const updateFragLines = [
    ...(fInfo?.uTimeUsed ? [`\t\tif setShaderFloat ~= nil then setShaderFloat(TAG, 'uTime', t) end`] : []),
    ...(fInfo?.iTimeUsed ? [`\t\tif setShaderFloat ~= nil then setShaderFloat(TAG, 'iTime', t) end`] : []),
    ...(fInfo?.elapsedUsed ? [`\t\tif setShaderFloat ~= nil then setShaderFloat(TAG, 'elapsed', dt) end`] : []),
  ];
  const out = [
    `-- Character behavior: ${characterTag(p, slot)} / stage ${stageName(p)}`,
    '-- Loaded automatically from scripts/. Only active for its own stage and character.',
    `local _pssStage = ${q(stageName(p))}`,
    `local _pssDefaultTag = ${q(characterTag(p, slot))}`,
    `local _pssReadyKey = ${extra ? q(characterReadyKey(p, slot)) : "''"}`,
    `local _pssEnabled = ${slot !== 'gf' || !p.settings.hideGirlfriend}`,
    'local function _pssSame(a, b) return string.lower(a or "") == string.lower(b or "") end',
    'local _pssActive = nil',
    'local TAG = _pssDefaultTag',
    'local t = 0',
    'local elapsed = 0',
    'local beatJustHit = false',
    'local _pssLastBeat = -1',
    'local _pssInitialized = false',
    'local _pssBehavior = nil',
    'local _pssFirstResult = nil',
    ...(hasFrag ? ['local _pssFragReady = false'] : []),
    '',
    'local function _pssTargetReady()',
    '\tif _pssActive == nil then _pssActive = _pssSame(curStage, _pssStage) end',
    '\tif not _pssActive or not _pssEnabled then return false end',
    '\tif _pssReadyKey ~= "" then',
    '\t\tlocal tag = nil',
    '\t\tif getVar ~= nil then tag = getVar(_pssReadyKey)',
    '\t\telseif getProperty ~= nil then tag = getProperty(_pssReadyKey) end',
    '\t\tif type(tag) ~= "string" or tag == "" then return false end',
    '\t\tTAG = tag',
    '\telse TAG = _pssDefaultTag end',
    '\treturn true',
    'end',
    '',
    'local function _pssCreateBehavior()',
    '\tlocal ' + hooks.join(', '),
    '\tlocal function _pssExecuteSource()',
    '\t\t-- PSS_CHARACTER_CODE_BEGIN',
    ...(c.customCode ?? '').split(/\r?\n/).map((line) => '\t\t' + line),
    '\t\t-- PSS_CHARACTER_CODE_END',
    '\tend',
    '\tlocal result = _pssExecuteSource()',
    '\tif ' + hooks.map((name) => `type(${name}) == "function"`).join(' or ') + ' then',
    '\t\treturn {',
    ...hooks.map((name) => `\t\t\t${name} = function(...) if type(${name}) == "function" then return ${name}(...) end end,`),
    '\t\t}',
    '\tend',
    '\treturn result',
    'end',
    '',
    'local function _pssCallbacks(value)',
    '\tif type(value) ~= "table" then return nil end',
    '\tfor _, name in ipairs({' + hooks.map(q).join(', ') + '}) do',
    '\t\tif type(value[name]) == "function" then return value end',
    '\tend',
    '\treturn nil',
    'end',
    '',
    'local function _pssInitialize()',
    '\t_pssFirstResult = _pssCreateBehavior()',
    '\t_pssBehavior = _pssCallbacks(_pssFirstResult)',
    '\t_pssInitialized = true',
    '\tif _pssBehavior then',
    '\t\tif _pssBehavior.onCreate then _pssBehavior.onCreate() end',
    '\t\tif _pssBehavior.onCreatePost then _pssBehavior.onCreatePost() end',
    '\tend',
    'end',
    '',
    'function onUpdate(dt)',
    '\tif not _pssTargetReady() then return end',
    '\telapsed = dt; t = t + dt',
    '\tbeatJustHit = curBeat ~= _pssLastBeat; _pssLastBeat = curBeat',
    ...(hasFrag ? [
      '\tif shadersEnabled ~= false and initLuaShader ~= nil and setSpriteShader ~= nil then',
      `\t\tif not _pssFragReady then initLuaShader(${q(frag)}); setSpriteShader(TAG, ${q(frag)}); ${initFragExtras.map((s) => s + '; ').join('')}_pssFragReady = true end`,
      ...updateFragLines,
      '\tend',
    ] : []),
    '\tlocal first = not _pssInitialized',
    '\tif first then _pssInitialize() end',
    '\tif _pssBehavior then',
    '\t\tif _pssBehavior.onUpdate then return _pssBehavior.onUpdate(dt) end',
    '\telseif first then return _pssFirstResult',
    '\telse return _pssCreateBehavior() end',
    'end',
    '',
  ];
  for (const name of hooks) {
    if (['onCreate', 'onCreatePost', 'onUpdate', 'onDestroy', 'onStageActivate', 'onStageDeactivate', 'onStageChanged'].includes(name)) continue;
    out.push(`function ${name}(...)`, '\tif not _pssInitialized or not _pssTargetReady() then return end', `\tif _pssBehavior and _pssBehavior.${name} then return _pssBehavior.${name}(...) end`, 'end', '');
  }
  out.push(
    'function onStageActivate(name, previous)',
    '\tif not _pssSame(name, _pssStage) then return end',
    '\t_pssActive = true',
    ...(hasFrag ? ['\t_pssFragReady = false'] : []),
    '\tif _pssInitialized and _pssBehavior and _pssBehavior.onStageActivate then return _pssBehavior.onStageActivate(name, previous) end',
    'end',
    'function onStageDeactivate(name, nextStage)',
    '\tif not _pssSame(name, _pssStage) then return end',
    '\tlocal result = nil',
    '\tif _pssInitialized and _pssBehavior and _pssBehavior.onStageDeactivate then result = _pssBehavior.onStageDeactivate(name, nextStage) end',
    ...(hasFrag ? ['\tif _pssFragReady and removeSpriteShader ~= nil then removeSpriteShader(TAG) end', '\t_pssFragReady = false'] : []),
    '\t_pssActive = false',
    '\treturn result',
    'end',
    'function onStageChanged(name, previous)',
    '\tlocal nextActive = _pssSame(name, _pssStage)',
    ...(hasFrag ? ['\tif nextActive and not _pssActive then _pssFragReady = false end'] : []),
    '\t_pssActive = nextActive',
    '\tif _pssInitialized and _pssActive and _pssBehavior and _pssBehavior.onStageChanged then return _pssBehavior.onStageChanged(name, previous) end',
    'end',
    'function onDestroy()',
    '\tif _pssInitialized and _pssBehavior and _pssBehavior.onDestroy then return _pssBehavior.onDestroy() end',
    'end', '',
  );
  return out.join('\n');
}

export function extractCharacterCode(source: string): string | null {
  const match = source.match(/^([\t ]+)-- PSS_CHARACTER_CODE_BEGIN\r?\n([\s\S]*?)^\1-- PSS_CHARACTER_CODE_END\s*$/m);
  if (!match) return null;
  return match[2].replace(/\r?\n$/, '').split(/\r?\n/).map((line) => line.startsWith(match[1]) ? line.slice(match[1].length) : line).join('\n');
}
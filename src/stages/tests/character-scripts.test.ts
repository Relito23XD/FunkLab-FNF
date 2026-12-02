import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { emptyProject, newExtraChar, newLayer } from '../src/lib/defaults';
import { buildStageJson, buildStageLua, buildZip } from '../src/lib/exportStage';
import { parseStageJson } from '../src/lib/importStage';
import { buildCharacterScript, characterReadyKey, characterScriptDefinitions, characterScriptFile, extractCharacterCode } from '../src/lib/characterScripts';

const lua = process.env.LUA_BIN || 'lua5.1';
const hasLua = spawnSync(lua, ['-v']).status === 0;
function runLua(source: string) {
  const dir = mkdtempSync(join(tmpdir(), 'pss-character-script-'));
  try {
    const file = join(dir, 'character.lua'); writeFileSync(file, source);
    const result = spawnSync(lua, [file], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('every character behavior is an external file and none is embedded in the stage runtime', async () => {
  const p = emptyProject(); p.settings.name = 'external';
  for (const key of ['gf', 'dad', 'boyfriend'] as const) p.characters[key].customCode = `setProperty(TAG .. '.x', 123) -- UNIQUE_${key}`;
  p.extraChars.push(newExtraChar({ id: 'guest', name: 'guest', customCode: "setProperty(TAG .. '.x', 456) -- UNIQUE_EXTRA" }));
  p.layers.push(newLayer('extra', { id: 'xchar_guest', name: 'guest' }));
  const stage = buildStageLua(p);
  assert(!stage.includes('UNIQUE_'));
  const definitions = characterScriptDefinitions(p);
  assert.equal(definitions.length, 4);
  const blob = await buildZip(p, []);
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  for (const definition of definitions) {
    assert(definition.file.startsWith('scripts/'));
    const script = await zip.file('mods/' + definition.file)!.async('string');
    assert.equal(extractCharacterCode(script), definition.customCode);
  }
  const roundtrip = parseStageJson(buildStageJson(p)).project;
  assert.equal(roundtrip.characters.dad.customCode, p.characters.dad.customCode);
  assert.equal(roundtrip.extraChars[0].customCode, p.extraChars[0].customCode);
});

test('extra filenames and readiness keys survive renaming without colliding with main slots', () => {
  const p = emptyProject(); p.settings.name = 'external';
  p.extraChars.push(newExtraChar({ id: 'guest', name: 'guest' }));
  const file = characterScriptFile(p, 'xchar_guest');
  const ready = characterReadyKey(p, 'xchar_guest');
  p.extraChars[0].name = 'renamed';
  assert.equal(characterScriptFile(p, 'xchar_guest'), file);
  assert.equal(characterReadyKey(p, 'xchar_guest'), ready);
  assert.notEqual(file, characterScriptFile(p, 'dad'));
});

test('external snippet behavior runs every active frame and does not leak between stages', { skip: !hasLua }, () => {
  const p = emptyProject(); p.settings.name = 'external';
  p.characters.dad.customCode = "active = (active or 0) + 1\nsetProperty(TAG .. '.count', active)\nsetProperty(TAG .. '.time', t)";
  runLua(`
local values={}
function setProperty(key,value)values[key]=value end
` + buildCharacterScript(p, 'dad') + `
curStage='external';curBeat=0
onUpdate(0.1);onUpdate(0.1)
assert(values['dad.count']==2 and math.abs(values['dad.time']-0.2)<0.00001)
onStageDeactivate('external','other');onUpdate(0.5);assert(values['dad.count']==2)
onStageActivate('external','other');onUpdate(0.1);assert(values['dad.count']==3)
`);
});

test('full Lua callbacks retain local state and lifecycle functions', { skip: !hasLua }, () => {
  const p = emptyProject(); p.settings.name = 'external';
  p.characters.boyfriend.customCode = `local count=0
function onCreate() count=10 end
function onUpdate(dt) count=count+1; setProperty(TAG .. '.count',count) end
function onBeatHit() setProperty(TAG .. '.beat',curBeat) end
function onEvent(name) if name=='custom' then setProperty(TAG .. '.event',1) end end
function onDestroy() setProperty(TAG .. '.destroyed',1) end`;
  runLua(`local values={}\nfunction setProperty(k,v)values[k]=v end\n` + buildCharacterScript(p, 'boyfriend') + `
curStage='external';curBeat=0
onUpdate(0.1);onUpdate(0.1);assert(values['boyfriend.count']==12)
curBeat=3;onBeatHit();assert(values['boyfriend.beat']==3)
onEvent('custom');assert(values['boyfriend.event']==1)
onDestroy();assert(values['boyfriend.destroyed']==1)
`);
});

test('extra behavior and shaders wait for the native instance and respect its actual tag', { skip: !hasLua }, () => {
  const p = emptyProject(); p.settings.name = 'external';
  p.extraChars.push(newExtraChar({ id: 'guest', name: 'guest', customCode: "setProperty(TAG .. '.x', t)", customFrag: '#pragma header\nvoid main() {}' }));
  const key = characterReadyKey(p, 'xchar_guest');
  for (const legacy of [false, true]) runLua(`
local values={};local ready={};local shaders=0
function setProperty(k,v)values[k]=v end
function getProperty(k)return ready[k]end
${legacy ? '' : 'function getVar(k)return ready[k]end'}
function initLuaShader()shaders=shaders+1 end
function setSpriteShader()end
function setShaderFloat()end
` + buildCharacterScript(p, 'xchar_guest') + `
curStage='other';curBeat=0;shadersEnabled=true
onUpdate(0.1);assert(next(values)==nil and shaders==0)
onStageActivate('external','other');onUpdate(0.1);assert(next(values)==nil)
ready['${key}']='external_guest'
onUpdate(0.1);assert(values['external_guest.x']==0.1 and shaders==1)
onUpdate(0.1);assert(math.abs(values['external_guest.x']-0.2)<0.00001 and shaders==1)
onStageDeactivate('external','other');onUpdate(1);assert(shaders==1)
`);
});

test('hidden GF and unrelated stages never execute their behavior', { skip: !hasLua }, () => {
  const p = emptyProject(); p.settings.name = 'external'; p.settings.hideGirlfriend = true;
  p.characters.gf.customCode = 'error("hidden GF should not execute")';
  runLua(buildCharacterScript(p, 'gf') + "\ncurStage='external';curBeat=0;onUpdate(0.1)\n");
  p.characters.dad.customCode = 'error("other stage should not execute")';
  runLua(buildCharacterScript(p, 'dad') + "\ncurStage='other';curBeat=0;onUpdate(0.1)\n");
});

test('snippet return statements remain valid Lua and extraction preserves source whitespace', { skip: !hasLua }, () => {
  const p = emptyProject(); p.settings.name = 'external'; p.characters.dad.customCode = '  return 7\n';
  const script = buildCharacterScript(p, 'dad');
  assert.equal(extractCharacterCode(script), p.characters.dad.customCode);
  runLua(script + "\ncurStage='external';curBeat=0;assert(onUpdate(0.1)==7)\n");
});
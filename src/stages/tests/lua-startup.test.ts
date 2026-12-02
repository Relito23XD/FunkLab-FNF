import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { emptyProject, newBehavior, newExtraChar, newLayer } from '../src/lib/defaults';
import { buildStageLua } from '../src/lib/exportStage';

const lua = process.env.LUA_BIN || 'lua5.1';
const hasLua = spawnSync(lua, ['-v']).status === 0;

for (const target of ['0.6', '0.7', '1.0'] as const) {
  test(`Lua ${target}: startup keeps layers alive when HScript is unavailable`, { skip: !hasLua }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'pss-startup-'));
    try {
      const p = emptyProject();
      p.settings.name = 'lua_start';
      p.settings.target = target;
      p.layers.unshift(newLayer('square', { name: 'bg', width: 480, height: 270, behaviors: [newBehavior('beatBump', { prop: 'scale', amount: 0.1 })] }));
      p.extraChars.push(newExtraChar({ id: 'guest', name: 'guest', custom: {
        fileName: 'guest', image: 'guest', assetId: 'guest', position: [0, 0], cameraPosition: [0, 0], scale: 1, flipX: false, antialiasing: true,
        animations: [{ anim: 'idle', name: 'idle', fps: 24, loop: false, indices: [], offsets: [0, 0] }],
      } }));
      p.layers.push(newLayer('extra', { id: 'xchar_guest', name: 'guest' }));
      const prefix = `
curStage = 'lua_start'
curBeat = 0
stepCrochet = 125
playbackRate = 1
lowQuality = false
isStoryMode = false
shadersEnabled = false
local props = {}
function setProperty(key, value)
  assert(not key:find('guest', 1, true), 'accessed a failed Character')
  props[key] = value
end
function getProperty(key)
  assert(not key:find('guest', 1, true), 'read a failed Character')
  return props[key]
end
function makeLuaSprite(tag, image, x, y) props[tag .. '.created'] = true end
function makeGraphic(tag, w, h, color) props[tag .. '.width'] = w end
function addLuaSprite() end
function setScrollFactor() end
function setObjectOrder() end
function getObjectOrder() return 0 end
function getColorFromHex(value) return tonumber(value, 16) end
function addHaxeLibrary() end
function runHaxeCode() return nil end
function runHaxeFunction() error('called a failed interpreter') end
function debugPrint() end
`;
      const suffix = `
onCreate()
onCreatePost()
assert(props['bg.created'] == true and props['bg.visible'] == true)
onBeatHit()
onUpdate(0)
assert(math.abs(props['bg.scale.x'] - 1.1) < 0.00001, 'rectangle size was multiplied twice')
goodNoteHit(0, 0, '', false)
opponentNoteHit(0, 0, '', false)
onEvent('Enfocar extra', 'guest', '')
stageDeactivate()
assert(props['bg.visible'] == false)
stageActivate()
assert(props['bg.visible'] == true)
print('SAFE_LUA_STARTUP')
`;
      const path = join(dir, 'startup.lua');
      writeFileSync(path, prefix + buildStageLua(p) + suffix);
      const result = spawnSync(lua, [path], { encoding: 'utf8' });
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.match(result.stdout, /SAFE_LUA_STARTUP/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
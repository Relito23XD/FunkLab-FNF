import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { emptyProject, newExtraChar, newLayer } from '../src/lib/defaults';
import { buildStageLua } from '../src/lib/exportStage';
import { sharedNoteTypeLua } from '../src/lib/sharedNoteRuntime';

const lua = process.env.LUA_BIN || 'lua5.1';
const hasLua = spawnSync(lua, ['-v']).status === 0;

for (const target of ['0.6', '0.7', '1.0'] as const) {
  test(`${target}: one note animates only its selected singers once, including sustains`, { skip: !hasLua }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'pss-shared-note-'));
    try {
      const p = emptyProject();
      p.settings.name = 'shared_runtime';
      p.settings.target = target;
      for (const name of ['A', 'B', 'C']) {
        p.extraChars.push(newExtraChar({ id: name, name, singMode: name === 'B' ? 'dad' : 'both', custom: {
          fileName: name, image: name, assetId: name, scale: 1, position: [0, 0], cameraPosition: [0, 0], flipX: false, antialiasing: true,
          animations: [{ anim: 'idle', name: 'idle', fps: 24, loop: false, indices: [], offsets: [0, 0] }],
        } }));
        p.layers.push(newLayer('extra', { id: 'xchar_' + name, name }));
      }
      p.sharedNotes = [
        { id: 'coro', noteType: 'Coro', side: 'both', singers: ['boyfriend', 'gf', 'xchar_A', 'xchar_A'] },
        { id: 'duo', noteType: 'Duo', side: 'dad', singers: ['dad', 'xchar_B'] },
      ];
      const prefix = `
curStage='shared_runtime';curBeat=0;stepCrochet=100;playbackRate=1;lowQuality=false;isStoryMode=false;shadersEnabled=false
local calls={};local recoveries=0
function setProperty()end
function getProperty(key)if key:find('singDuration',1,true)then return 4 end return 2 end
function getPropertyFromGroup(group,i,key)if key=='animSuffix'then return ''end end
function getColorFromHex(v)return tonumber(v,16)end
function setScrollFactor()end
function setObjectOrder()end
function getObjectOrder()return 0 end
function addHaxeLibrary()end
function debugPrint(message)error(message)end
local function record(fn,args)
  if fn=='pssExtraExists'then return true end
  if fn=='pssSharedRecover'then recoveries=recoveries+1;return recoveries==1 and 0.2 or 0 end
  if fn=='pssSharedSing'or fn=='pssExtraAnimate'then calls[#calls+1]={fn=fn,args=args};return fn=='pssSharedSing'and 0.44 or true end
end
function runHaxeCode(code)
  local fn,args=code:match('^(pss%w+)%((.*)%)%;$')
  if fn then return record(fn,assert(loadstring('return {'..args..'}'))())end
  return true
end
${target !== '0.6' ? 'function runHaxeFunction(fn,args)return record(fn,args)end' : ''}
local function reset()calls={}end
local function expect(tags,anim,sustain)
  assert(#calls==#tags,'wrong singer count: '..#calls..' expected '..#tags)
  for i,tag in ipairs(tags)do assert(calls[i].args[1]==tag,'wrong singer');assert(calls[i].args[2]==anim);assert(calls[i].args[3]==sustain)end
end
`;
      const suffix = `
onCreate();onCreatePost()
reset();goodNoteHit(0,0,'Coro',false);expect({'boyfriend','gf','A'},'singLEFT',false)
reset();opponentNoteHit(0,2,'Coro',true);expect({'boyfriend','gf','A'},'singUP',true)
reset();opponentNoteHit(0,1,'Normal',false);expect({'A','B','C'},'singDOWN',false)
reset();goodNoteHit(0,3,'Duo',false);expect({'A','C'},'singRIGHT',false)
reset();opponentNoteHit(0,3,'Duo',false);expect({'dad','B'},'singRIGHT',false)
onUpdate(1.0);assert(recoveries==1)
onUpdate(0.1);assert(recoveries==1)
onUpdate(0.2);assert(recoveries==2)
onUpdate(0.5);assert(recoveries==2)
stageDeactivate();reset();goodNoteHit(0,0,'Coro',false);assert(#calls==0)
stageActivate();reset();goodNoteHit(0,0,'Coro',false);expect({'boyfriend','gf','A'},'singLEFT',false)
print('SHARED_SINGERS_OK')
`;
      const path = join(dir, 'runtime.lua');
      writeFileSync(path, prefix + buildStageLua(p) + suffix);
      const result = spawnSync(lua, [path], { encoding: 'utf8' });
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.match(result.stdout, /SHARED_SINGERS_OK/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test('the shared Note Type suppresses only default singing on its configured chart side', { skip: !hasLua }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'pss-shared-type-'));
  try {
    const path = join(dir, 'note.lua');
    const header = `
local notes={{noteType='Coro',mustPress=false},{noteType='Coro',mustPress=true},{noteType='Normal',mustPress=false}}
function getProperty()return #notes end
function getPropertyFromGroup(g,i,k)return notes[i+1][k]end
function setPropertyFromGroup(g,i,k,v)notes[i+1][k]=v end
`;
    const footer = `
onCreate()
assert(notes[1].noAnimation==true and notes[2].noAnimation==nil and notes[3].noAnimation==nil)
assert(notes[1].ignoreNote==nil and notes[1].hitCausesMiss==nil)
print('SHARED_TYPE_OK')
`;
    writeFileSync(path, header + sharedNoteTypeLua({ id: 'coro', noteType: 'Coro', side: 'dad', singers: ['boyfriend', 'dad'] }) + footer);
    const result = spawnSync(lua, [path], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /SHARED_TYPE_OK/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

for (const target of ['0.6', '0.7', '1.0'] as const) {
  test(`${target}: main-only shared groups initialize without any extra Character instances`, { skip: !hasLua }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'pss-main-note-'));
    try {
      const p = emptyProject();
      p.settings.target = target;
      p.settings.name = 'main_only';
      p.sharedNotes = [{ id: 'trio', noteType: 'Trio', side: 'both', singers: ['boyfriend', 'gf', 'dad'] }];
      const prefix = `
curStage='main_only';curBeat=0;stepCrochet=100;playbackRate=1;lowQuality=false;isStoryMode=false;shadersEnabled=false
local tags={}
function setProperty()end
function getProperty()return 4 end
function getPropertyFromGroup()return ''end
function addHaxeLibrary()end
function debugPrint(message)error(message)end
local function call(fn,args)
  if fn=='pssSharedSing'then tags[#tags+1]=args[1];return 0.44 end
  return 0
end
function runHaxeCode(code)
  local fn,args=code:match('^(pss%w+)%((.*)%)%;$')
  if fn then return call(fn,assert(loadstring('return {'..args..'}'))())end
  assert(not code:find('new Character(',1,true),'recreated a main character')
  return true
end
${target !== '0.6' ? 'function runHaxeFunction(fn,args)return call(fn,args)end' : ''}
`;
      const suffix = `
onCreate();onCreatePost();goodNoteHit(0,0,'Trio',false)
assert(#tags==3 and tags[1]=='boyfriend' and tags[2]=='gf' and tags[3]=='dad')
print('MAIN_ONLY_OK')
`;
      const path = join(dir, 'main.lua');
      writeFileSync(path, prefix + buildStageLua(p) + suffix);
      const result = spawnSync(lua, [path], { encoding: 'utf8' });
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.match(result.stdout, /MAIN_ONLY_OK/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
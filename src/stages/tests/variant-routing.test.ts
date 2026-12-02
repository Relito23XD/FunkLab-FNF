import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { emptyProject, newExtraChar, newLayer } from '../src/lib/defaults';
import { buildStageLua } from '../src/lib/exportStage';

const lua = process.env.LUA_BIN || 'lua5.1';
const hasLua = spawnSync(lua, ['-v']).status === 0;

for (const target of ['0.6', '0.7', '1.0'] as const) {
  test(`${target}: normal, Alt and custom notes route once with the correct suffix and fallback`, { skip: !hasLua }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'pss-variants-'));
    try {
      const p = emptyProject(); p.settings.name = 'variants'; p.settings.target = target;
      for (const name of ['A', 'B', 'C']) {
        p.extraChars.push(newExtraChar({ id: name, name, singMode: name === 'C' ? 'event' : 'both', custom: {
          fileName: name, image: name, assetId: name, position: [0, 0], cameraPosition: [0, 0], scale: 1, flipX: false, antialiasing: true,
          animations: [{ anim: 'idle', name: 'idle', fps: 24, loop: false, indices: [], offsets: [0, 0] }],
        } }));
        p.layers.push(newLayer('extra', { id: 'xchar_' + name, name }));
      }
      p.extraChars[0].noteVariants = [
        { id: 'alt', noteType: 'Alt A', animation: 'alt', side: 'dad', exclusive: true },
        { id: 'custom', noteType: 'Furia', animation: 'custom', animationSuffix: '-angry', fallbackToNormal: false, side: 'both', exclusive: false },
      ];
      p.extraChars[2].noteVariants = [{ id: 'event', noteType: 'C canta', animation: 'custom', animationSuffix: '_robot', side: 'both', exclusive: true }];
      p.sharedNotes = [
        { id: 'group', noteType: 'Grupo custom', side: 'both', singers: ['boyfriend', 'xchar_A'], animation: 'custom', animationSuffix: '-rage-alt-form', fallbackToNormal: false },
        { id: 'altgroup', noteType: 'Grupo Alt', side: 'both', singers: ['gf', 'xchar_A'], animation: 'alt' },
        { id: 'normal', noteType: 'Grupo normal', side: 'both', singers: ['boyfriend', 'xchar_A'], animation: 'normal' },
        { id: 'auto', noteType: 'Grupo auto', side: 'both', singers: ['boyfriend', 'xchar_A'] },
      ];
      const header = `
curStage='variants';curBeat=0;stepCrochet=100;playbackRate=1;lowQuality=false;isStoryMode=false;shadersEnabled=false
local calls={};local suffix=''
function setProperty()end
function getProperty()return 4 end
function getPropertyFromGroup()return suffix end
function setScrollFactor()end
function setObjectOrder()end
function getObjectOrder()return 0 end
function getColorFromHex(v)return tonumber(v,16)end
function addHaxeLibrary()end
function debugPrint(message)error(message)end
local function invoke(fn,args)
 if fn=='pssExtraExists'then return true end
 if fn=='pssExtraAnimate'or fn=='pssExtraVariantAnimate'or fn=='pssSharedSing'or fn=='pssSharedVariantSing'then
  calls[#calls+1]={fn=fn,args=args}
  if fn=='pssSharedSing'or fn=='pssSharedVariantSing'then return 0.44 end
  return true
 end
end
function runHaxeCode(code)
 local fn,args=code:match('^(pss%w+)%((.*)%)%;$')
 if fn then return invoke(fn,assert(loadstring('return {'..args..'}'))())end
 return true
end
${target !== '0.6' ? 'function runHaxeFunction(fn,args)return invoke(fn,args)end' : ''}
local function reset()calls={}end
`;
      const footer = `
onCreate();onCreatePost()
reset();opponentNoteHit(0,0,'Alt A',false)
assert(#calls==2 and calls[1].fn=='pssExtraVariantAnimate' and calls[1].args[2]=='singLEFT-alt' and calls[1].args[4]=='singLEFT' and calls[1].args[5]==true)
assert(calls[2].fn=='pssExtraAnimate' and calls[2].args[1]=='B' and calls[2].args[2]=='singLEFT')
reset();goodNoteHit(0,0,'Alt A',false);assert(#calls==2 and calls[1].fn=='pssExtraAnimate' and calls[1].args[2]=='singLEFT')
reset();opponentNoteHit(0,2,'Furia',true)
assert(#calls==2 and calls[1].args[2]=='singUP-angry' and calls[1].args[3]==true and calls[1].args[5]==false)
reset();goodNoteHit(0,1,'C canta',false);assert(#calls==3 and calls[3].args[1]=='C' and calls[3].args[2]=='singDOWN_robot')
suffix='-alt';reset();opponentNoteHit(0,3,'Alt Animation',false)
assert(#calls==2 and calls[1].fn=='pssExtraAnimate' and calls[1].args[2]=='singRIGHT-alt')
suffix='';reset();opponentNoteHit(0,2,'Grupo custom',true)
assert(#calls==2 and calls[1].fn=='pssSharedVariantSing' and calls[2].fn=='pssExtraVariantAnimate')
assert(calls[1].args[2]=='singUP-rage-alt-form' and calls[1].args[5]=='singUP' and calls[1].args[6]==false)
assert(calls[2].args[4]=='singUP' and calls[2].args[5]==false)
suffix='-alt';reset();opponentNoteHit(0,0,'Grupo Alt',false);assert(#calls==2 and calls[1].args[2]=='singLEFT-alt' and calls[2].args[2]=='singLEFT-alt')
reset();opponentNoteHit(0,0,'Grupo normal',false);assert(#calls==2 and calls[1].args[2]=='singLEFT' and calls[2].args[2]=='singLEFT')
reset();opponentNoteHit(0,0,'Grupo auto',false);assert(#calls==2 and calls[1].fn=='pssSharedSing' and calls[2].fn=='pssExtraAnimate' and calls[2].args[2]=='${target === '0.6' ? 'singLEFT' : 'singLEFT-alt'}')
stageDeactivate();reset();opponentNoteHit(0,0,'Furia',false);assert(#calls==0)
print('VARIANT_ROUTING_OK')
`;
      const path = join(dir, 'routing.lua'); writeFileSync(path, header + buildStageLua(p) + footer);
      const result = spawnSync(lua, [path], { encoding: 'utf8' });
      if (result.status !== 0) writeFileSync(join(tmpdir(), `pss-failed-variant-${target}.lua`), header + buildStageLua(p) + footer);
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.match(result.stdout, /VARIANT_ROUTING_OK/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}
import assert from 'node:assert/strict';
import test from 'node:test';
import type { CustomChar, ExtraChar, Project } from '../src/types';
import { emptyProject, newCharSetup, newExtraChar, newLayer, normalizeProject } from '../src/lib/defaults';
import { characterSetup, extraSlot } from '../src/lib/characters';
import { addExtraCharacter, deleteLayer, duplicateLayer, nudgeSelected } from '../src/lib/actions';
import { buildStageJson, buildStageLua, stageLayers } from '../src/lib/exportStage';
import { parseStageJson } from '../src/lib/importStage';
import { extraCharacterRuntime, extraImagePaths } from '../src/lib/extraCharacters';
import { extraAtlasIssues } from '../src/lib/exportValidation';
import type { RuntimeAsset } from '../src/lib/runtime';
import { useEditor } from '../src/store';

const custom: CustomChar = {
  fileName: 'test-singer', image: 'characters/test-singer', assetId: 'test-image',
  position: [12, 24], cameraPosition: [5, -8], scale: 0.8, flipX: false, antialiasing: true,
  singDuration: 5.5,
  animations: ['idle', 'singLEFT', 'singDOWN', 'singUP', 'singRIGHT'].map((anim) => ({ anim, name: anim, fps: 24, loop: false, indices: [], offsets: [2, 3] })),
};

function fixture(target: Project['settings']['target'] = '1.0') {
  const p = emptyProject();
  p.settings.name = 'extra_test';
  p.settings.target = target;
  const extra = newExtraChar({ id: 'singer', name: 'guest', custom: structuredClone(custom), singMode: 'noteType', noteType: 'Guest Sing', role: 'boyfriend', x: 321, y: 456 });
  p.extraChars.push(extra);
  p.layers.splice(2, 0, newLayer('extra', { id: extraSlot(extra.id), name: extra.name }));
  return p;
}

test('extras use the same character scene settings as the original slots', () => {
  const original = newCharSetup('dad');
  const extra = newExtraChar();
  for (const key of Object.keys(original).filter((key) => key !== 'x' && key !== 'y') as (keyof typeof original)[]) assert.deepEqual(extra[key], original[key], key);
});

test('old extras migrate without losing their visual position or being migrated twice', () => {
  const old = emptyProject();
  old.extraChars = [{ id: 'legacy', name: 'legacy', x: 600, y: 400, scale: 1, flipX: false, scrollX: 0.75, scrollY: 0.8, custom }] as ExtraChar[];
  const p = normalizeProject(old);
  assert.equal(p.extraChars[0].x + custom.position[0], 600);
  assert.equal(p.extraChars[0].y + custom.position[1], 400);
  assert.equal(p.extraChars[0].singMode, 'event');
  assert.equal(p.extraChars[0].scrollOverride, true);
  assert.equal(p.layers.filter((l) => l.kind === 'extra').length, 1);
  assert.deepEqual(normalizeProject(p), p);
});

test('extra creation, movement, duplication, removal and undo share the layer history', () => {
  useEditor.getState().setProject(emptyProject());
  useEditor.setState({ toast: () => {}, focus: 'free', pickerSlot: null, selectedId: null });
  const original = structuredClone(useEditor.getState().project.characters);
  addExtraCharacter();
  let s = useEditor.getState();
  const id = s.selectedId!;
  assert.equal(s.pickerSlot, id);
  assert.equal(s.project.layers.find((l) => l.id === id)?.kind, 'extra');
  const x = characterSetup(s.project, id as `xchar_${string}`)!.x;
  nudgeSelected(10, -5);
  assert.equal(characterSetup(useEditor.getState().project, id as `xchar_${string}`)!.x, x + 10);
  duplicateLayer(id);
  s = useEditor.getState();
  assert.equal(s.project.extraChars.length, 2);
  const copyId = s.selectedId!;
  assert.notEqual(copyId, id);
  deleteLayer(copyId);
  assert.equal(useEditor.getState().project.extraChars.length, 1);
  useEditor.getState().undo();
  assert.equal(useEditor.getState().project.extraChars.length, 2);
  assert.equal(useEditor.getState().project.layers.filter((l) => l.kind === 'extra').length, 2);
  assert.deepEqual(useEditor.getState().project.characters, original);
  deleteLayer('char_boyfriend');
  assert(useEditor.getState().project.layers.some((l) => l.kind === 'boyfriend'));
});

for (const target of ['0.6', '0.7', '1.0'] as const) {
  test(`Psych ${target}: native Character export, note callbacks and no fake sprite object`, () => {
    const p = fixture(target);
    const lua = buildStageLua(p);
    const json = JSON.parse(buildStageJson(p));
    assert.match(lua, /new Character\(321, 456, "pss_extra_test_guest", true\)/);
    assert.match(lua, /game\.variables\.set\(tag, c\)/);
    assert.match(lua, /function goodNoteHit\(id, direction, noteType, isSustainNote\)/);
    assert.match(lua, /function opponentNoteHit\(id, direction, noteType, isSustainNote\)/);
    assert.match(lua, /c\.playAnim\(selected, true\)/);
    assert.match(lua, /c\.holdTimer = 0/);
    assert.match(lua, /danceEveryNumBeats/);
    assert.match(lua, target === '0.6' ? /addHaxeLibrary\('Character'\)/ : /addHaxeLibrary\('Character', 'objects'\)/);
    assert.equal(stageLayers(p).length, 0);
    assert(!json.objects?.some((obj: { type: string }) => obj.type === 'extra'));
    assert(!lua.includes("makeAnimatedLuaSprite('guest'"));
    assert.deepEqual(json._psychStageStudio.layerOrder.map((l: { name: string }) => l.name), p.layers.map((l) => l.name));
  });

  test(`Psych ${target}: exported metadata preserves extra settings and layer order`, () => {
    const p = fixture(target);
    const restored = parseStageJson(buildStageJson(p)).project;
    assert.equal(restored.extraChars[0].name, 'guest');
    assert.equal(restored.extraChars[0].singMode, 'noteType');
    assert.equal(restored.extraChars[0].noteType, 'Guest Sing');
    assert.equal(restored.extraChars[0].custom?.animations[1].offsets[0], 2);
    assert.equal(restored.settings.target, target);
    assert.deepEqual(restored.layers.map((l) => l.kind), p.layers.map((l) => l.kind));
  });
}

test('the extra runtime is completely absent from projects without extras', () => {
  assert.deepEqual(extraCharacterRuntime(emptyProject()), { declarations: [], callbacks: [], active: false });
  assert(!buildStageLua(emptyProject()).includes('pssExtra'));
  const json = JSON.parse(buildStageJson(emptyProject()));
  assert.equal(json.objects, undefined);
  assert.equal(json._psychStageStudio.runtime, 'lua');
});

test('undoing an extra or opening another project clears its camera and picker safely', () => {
  useEditor.getState().setProject(emptyProject());
  addExtraCharacter();
  const slot = useEditor.getState().pickerSlot!;
  useEditor.setState({ focus: slot });
  useEditor.getState().undo();
  assert.equal(useEditor.getState().focus, 'free');
  assert.equal(useEditor.getState().pickerSlot, null);
  useEditor.getState().redo();
  useEditor.setState({ focus: slot, pickerSlot: slot });
  useEditor.getState().setProject(emptyProject());
  assert.equal(useEditor.getState().focus, 'free');
  assert.equal(useEditor.getState().pickerSlot, null);
});

test('1.0 keeps its editable graph out of the crashing native objects loader', () => {
  const p = fixture();
  p.layers.unshift(newLayer('sprite', { name: 'background', image: 'stage/bg', x: -250, y: 175 }));
  const json = JSON.parse(buildStageJson(p));
  assert.equal(json.objects, undefined);
  assert.equal(json._psychStageStudio.runtime, 'lua');
  assert.equal(json._psychStageStudio.objects[0].name, 'background');
  const lua = buildStageLua(p);
  assert.match(lua, /function onCreate\(\)\n\tbuildStage\(\)/);
  assert(!lua.includes('registerJsonObjects'));
  const restored = parseStageJson(JSON.stringify(json)).project;
  assert.equal(restored.layers[0].image, 'stage/bg');
  assert.equal(restored.layers[0].x, -250);
  assert.equal(restored.layers[0].y, 175);
  assert.equal(restored.extraChars[0].name, 'guest');
});

test('extra ordering does not reference Reflect, which engine presets do not expose', () => {
  const lua = buildStageLua(fixture());
  assert(!lua.includes('Reflect.getProperty'));
  assert.match(lua, /if \(tag == "boyfriendGroup"\) return game.boyfriendGroup/);
  assert.match(lua, /initialized ~= true/);
  assert.match(lua, /cfg.ready and matches/);
});

test('duplicate extras share an atlas path instead of duplicating GPU textures', () => {
  const p = fixture();
  const first = p.extraChars[0];
  const second = newExtraChar({ ...structuredClone(first), id: 'duplicate', name: 'duplicate' });
  assert.deepEqual(extraImagePaths(p, first), extraImagePaths(p, second));
});

test('native Character export rejects missing atlases, idle frames and old-engine multi-atlases', () => {
  const extra = fixture().extraChars[0];
  const sheet = {
    img: { naturalWidth: 64, naturalHeight: 64 },
    xml: '<TextureAtlas/>',
    frames: [{ name: 'idle0000', x: 0, y: 0, w: 64, h: 64, fw: 64, fh: 64, fx: 0, fy: 0, rotated: false }],
  } as RuntimeAsset;
  assert.deepEqual(extraAtlasIssues(extra, '1.0', [sheet]), []);
  assert.deepEqual(extraAtlasIssues(extra, '1.0', [{ ...sheet, frames: [{ ...sheet.frames![0], w: 0, h: 0 }] }]), []);
  assert(extraAtlasIssues(extra, '1.0', [{ ...sheet, frames: null, xml: null }]).some((message) => message.includes('atlas XML/TXT')));
  assert(extraAtlasIssues(extra, '1.0', [{ ...sheet, frames: [{ ...sheet.frames![0], name: 'wrong0000' }] }]).some((message) => message.includes('idle')));
  extra.custom!.extraAssetIds = ['second-sheet'];
  assert(extraAtlasIssues(extra, '0.7', [sheet, sheet]).some((message) => message.includes('un solo atlas')));
  assert.deepEqual(extraAtlasIssues(extra, '1.0', [sheet, sheet]), []);
});
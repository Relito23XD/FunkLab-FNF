import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import type { CustomChar, Project } from '../src/types';
import { emptyProject, newExtraChar, newLayer, normalizeProject } from '../src/lib/defaults';
import { newSharedNote, normalizeSharedNotes, sharedNoteIssues, sharedNoteSingers } from '../src/lib/sharedNotes';
import { sharedNoteRuntime, sharedNoteTypeLua } from '../src/lib/sharedNoteRuntime';
import { buildStageJson, buildStageLua, buildZip } from '../src/lib/exportStage';
import { parseStageJson } from '../src/lib/importStage';
import { deleteLayer } from '../src/lib/actions';
import { useEditor } from '../src/store';

const custom: CustomChar = {
  fileName: 'singer', image: 'singer', assetId: 'image', scale: 1, position: [0, 0], cameraPosition: [0, 0], flipX: false, antialiasing: true,
  animations: ['idle', 'singLEFT', 'singDOWN', 'singUP', 'singRIGHT'].map((anim) => ({ anim, name: anim, fps: 24, loop: false, indices: [], offsets: [0, 0] })),
};

function fixture(): Project {
  const p = emptyProject();
  for (const id of ['a', 'b']) {
    p.extraChars.push(newExtraChar({ id, name: id.toUpperCase(), custom: structuredClone(custom) }));
    p.layers.push(newLayer('extra', { id: `xchar_${id}`, name: id.toUpperCase() }));
  }
  p.sharedNotes.push({ id: 'chorus', noteType: 'Coro', side: 'both', singers: ['boyfriend', 'gf', 'xchar_a'] });
  return p;
}

test('old projects get an empty shared-note list without changing their singing modes', () => {
  const p: Partial<Project> = fixture();
  delete p.sharedNotes;
  const normalized = normalizeProject(p);
  assert.deepEqual(normalized.sharedNotes, []);
  assert.equal(normalized.extraChars[0].singMode, 'dad');
});

test('the group can contain any number of main and extra character slots', () => {
  const p = fixture();
  const note = p.sharedNotes[0];
  assert.deepEqual(sharedNoteSingers(p, note), ['boyfriend', 'gf', 'xchar_a']);
  note.singers.push('dad', 'xchar_b', 'xchar_a');
  assert.equal(sharedNoteSingers(p, note).length, 5);
  p.settings.hideGirlfriend = true;
  assert(!sharedNoteSingers(p, note).includes('gf'));
  assert(note.singers.includes('gf'));
});

test('normalization removes stale and duplicate singer IDs and repairs duplicate group IDs', () => {
  const notes = normalizeSharedNotes([
    { id: 'same', noteType: 'Coro', singers: ['boyfriend', 'boyfriend', 'missing', 'xchar_a'], side: 'dad' },
    { id: 'same', noteType: '../Other.lua', singers: ['gf'] },
  ], new Set(['boyfriend', 'gf', 'xchar_a']));
  assert.deepEqual(notes[0].singers, ['boyfriend', 'xchar_a']);
  assert.notEqual(notes[0].id, notes[1].id);
  assert(!notes[1].noteType.includes('/'));
});

for (const target of ['0.6', '0.7', '1.0'] as const) {
  test(`${target}: JSON round-trip retains shared singers, side and note name`, () => {
    const p = fixture();
    p.settings.target = target;
    const json = buildStageJson(p);
    const restored = parseStageJson(json).project;
    assert.deepEqual(restored.sharedNotes, p.sharedNotes);
    assert.equal(JSON.parse(json).objects, undefined);
    const lua = buildStageLua(p);
    assert.equal((lua.match(/^function goodNoteHit\(/gm) ?? []).length, 1);
    assert.equal((lua.match(/^function opponentNoteHit\(/gm) ?? []).length, 1);
    assert(lua.includes('if sharedNoteHit(side, id, direction, noteType, sustain) then return end'));
  });
}

test('renaming an extra keeps the selection while exporting its current Lua tag', () => {
  const p = fixture();
  p.extraChars[0].name = 'renamed';
  const runtime = sharedNoteRuntime(p);
  assert(runtime.config.join('\n').includes("{tag='renamed', extra=true}"));
  assert.deepEqual(p.sharedNotes[0].singers, ['boyfriend', 'gf', 'xchar_a']);
});

test('removing an extra updates its groups, and undo restores group membership', () => {
  const p = fixture();
  useEditor.getState().setProject(p);
  useEditor.setState({ toast: () => {} });
  deleteLayer('xchar_a');
  assert(!useEditor.getState().project.sharedNotes[0].singers.includes('xchar_a'));
  useEditor.getState().undo();
  assert(useEditor.getState().project.sharedNotes[0].singers.includes('xchar_a'));
});

test('shared notes reject empty groups, reserved names and collisions with the old note type', () => {
  const p = fixture();
  p.sharedNotes[0].singers = [];
  assert(sharedNoteIssues(p).some((message) => message.includes('al menos un personaje')));
  p.sharedNotes[0].singers = ['boyfriend'];
  p.sharedNotes[0].noteType = 'Hey!';
  assert(sharedNoteIssues(p).some((message) => message.includes('reservado')));
  p.sharedNotes[0].noteType = 'Solo';
  p.extraChars[0].singMode = 'noteType';
  p.extraChars[0].noteType = 'solo';
  assert(sharedNoteIssues(p).some((message) => message.includes('repetido')));
});

test('new groups have unique names and preserve existing individual note types', () => {
  const p = emptyProject();
  const first = newSharedNote(p, 'boyfriend');
  p.sharedNotes.push(first);
  const next = newSharedNote(p, 'dad');
  assert.equal(first.noteType, 'Canto compartido');
  assert.equal(next.noteType, 'Canto compartido 2');
  assert.deepEqual(next.singers, ['dad']);
});

test('a main-characters-only project exports the shared note even without extras', async () => {
  const p = emptyProject();
  p.settings.name = 'only_main';
  p.sharedNotes.push({ id: 'main', noteType: 'Main Chorus', side: 'both', singers: ['boyfriend', 'dad', 'gf'] });
  const blob = await buildZip(p, []);
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  assert(zip.file('mods/custom_notetypes/Main Chorus.lua'));
  const lua = await zip.file('mods/stages/only_main.lua')!.async('string');
  assert(lua.includes('pssSharedCharacter'));
  assert(!lua.includes('new Character('));
  assert(sharedNoteTypeLua(p.sharedNotes[0]).includes('"noAnimation", true'));
});
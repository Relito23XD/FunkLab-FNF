import assert from 'node:assert/strict';
import test from 'node:test';
import type { CustomChar } from '../src/types';
import { emptyProject, newExtraChar, newLayer, normalizeProject } from '../src/lib/defaults';
import { animationSuffix, extraNoteVariantIssues, missingSingingAnimations, newExtraNoteVariant, normalizeExtraNoteVariants, singingSuffix } from '../src/lib/singingVariants';
import { buildStageJson, buildStageLua } from '../src/lib/exportStage';
import { parseStageJson } from '../src/lib/importStage';
import { sharedNoteIssues } from '../src/lib/sharedNotes';

const c: CustomChar = {
  fileName: 'test', image: 'test', assetId: 'image', position: [0, 0], cameraPosition: [0, 0], scale: 1, flipX: false, antialiasing: true,
  animations: ['idle', 'singLEFT', 'singDOWN', 'singUP', 'singRIGHT', 'singLEFT-alt', 'singDOWN-alt', 'singUP-alt', 'singRIGHT-alt'].map((anim) => ({ anim, name: 'XML prefix ' + anim, fps: 24, loop: false, indices: [], offsets: [0, 0] })),
};

function fixture() {
  const p = emptyProject();
  const extra = newExtraChar({ id: 'a', name: 'guest', custom: structuredClone(c) });
  p.extraChars.push(extra);
  p.layers.push(newLayer('extra', { id: 'xchar_a', name: 'guest' }));
  extra.noteVariants.push(newExtraNoteVariant(p, extra, 'alt'));
  const custom = newExtraNoteVariant(p, extra, 'custom');
  custom.noteType = 'Furia'; custom.animationSuffix = '-angry'; custom.fallbackToNormal = false; custom.exclusive = false;
  extra.noteVariants.push(custom);
  return p;
}

test('animation suffixes are independent of note names and preserve separators', () => {
  assert.equal(animationSuffix('angry'), '-angry');
  assert.equal(animationSuffix('-angry'), '-angry');
  assert.equal(animationSuffix('_robot'), '_robot');
  assert.equal(singingSuffix({ animation: 'alt' }), '-alt');
  assert.equal(singingSuffix({ animation: 'custom', animationSuffix: 'rage-alt-form' }), '-rage-alt-form');
  assert.equal(singingSuffix({ animation: 'normal' }), '');
  assert.equal(singingSuffix({}), null);
});

test('the required names refer to JSON anim keys rather than XML prefixes', () => {
  assert.deepEqual(missingSingingAnimations(c, { animation: 'alt' }), []);
  assert.deepEqual(missingSingingAnimations(c, { animation: 'custom', animationSuffix: '-angry' }), ['singLEFT-angry', 'singDOWN-angry', 'singUP-angry', 'singRIGHT-angry']);
});

test('old extras normalize to no dedicated variants and retain normal singing', () => {
  const p = fixture();
  delete (p.extraChars[0] as Partial<typeof p.extraChars[0]>).noteVariants;
  const restored = normalizeProject(p);
  assert.deepEqual(restored.extraChars[0].noteVariants, []);
  assert.equal(restored.extraChars[0].singMode, 'dad');
});

test('variant normalization retains strict fallback and unique IDs', () => {
  const variants = normalizeExtraNoteVariants([
    { id: 'one', noteType: 'Furia', animation: 'custom', animationSuffix: 'angry', side: 'boyfriend', fallbackToNormal: false, exclusive: false },
    { id: 'one', noteType: 'Alt propio', animation: 'alt' },
  ]);
  assert.equal(variants[0].animationSuffix, '-angry');
  assert.equal(variants[0].fallbackToNormal, false);
  assert.equal(variants[0].exclusive, false);
  assert.notEqual(variants[0].id, variants[1].id);
});

for (const target of ['0.6', '0.7', '1.0'] as const) {
  test(`${target}: export and import preserve extra and shared variants`, () => {
    const p = fixture();
    p.settings.target = target;
    p.sharedNotes.push({ id: 'group', noteType: 'Coro Robot', side: 'both', singers: ['boyfriend', 'xchar_a'], animation: 'custom', animationSuffix: '_robot', fallbackToNormal: false });
    const json = buildStageJson(p);
    const restored = parseStageJson(json).project;
    assert.deepEqual(restored.extraChars[0].noteVariants, p.extraChars[0].noteVariants);
    assert.deepEqual(restored.sharedNotes, p.sharedNotes);
    assert.equal(JSON.parse(json).objects, undefined);
    const lua = buildStageLua(p);
    assert(lua.includes("noteType='Furia'"));
    assert(lua.includes("suffix='-angry', fallback=false"));
    assert(lua.includes('pssExtraVariantAnimate'));
    assert(lua.includes('pssSharedVariantSing'));
  });
}

test('empty suffixes, reserved names, duplicate routes and shared collisions are rejected', () => {
  const p = fixture();
  p.extraChars[0].noteVariants[1].animationSuffix = '';
  assert(extraNoteVariantIssues(p).some((issue) => issue.includes('Escribe un sufijo')));
  p.extraChars[0].noteVariants[1].animationSuffix = '-angry';
  p.extraChars[0].noteVariants[1].noteType = 'Alt Animation';
  assert(extraNoteVariantIssues(p).some((issue) => issue.includes('reservado')));
  p.extraChars[0].noteVariants[1].noteType = p.extraChars[0].noteVariants[0].noteType;
  assert(extraNoteVariantIssues(p).some((issue) => issue.includes('repetido')));
  p.sharedNotes.push({ id: 'collision', noteType: p.extraChars[0].noteVariants[0].noteType, side: 'both', singers: ['boyfriend'] });
  assert(sharedNoteIssues(p).some((issue) => issue.includes('repetido')));
});
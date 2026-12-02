import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import { emptyProject, FRAG_BASE, FRAG_WAVE_EXAMPLE, newBehavior, newLayer } from '../src/lib/defaults';
import { fragTargetSize, fragUniforms, needsPsychFix, preparePsychFrag } from '../src/lib/customFrag';
import { buildStageLua, buildZip } from '../src/lib/exportStage';
import { buildCharacterScript, characterFragName } from '../src/lib/characterScripts';
import { applyShadersFromLua } from '../src/lib/importStage';
import { canvasStateChanged, perfConfig } from '../src/lib/viewPerformance';
import { useEditor } from '../src/store';

test('default frag behavior starts with no-op FRAG_BASE ready for Psych Engine', () => {
  const b = newBehavior('frag');
  assert.equal(b.fragCode, FRAG_BASE);
  assert.equal(needsPsychFix(FRAG_BASE), false);
  const info = fragUniforms(FRAG_BASE);
  assert.equal(info.hasPragmaHeader, true);
  assert.equal(info.uTimeDeclared, true);
  assert.equal(info.uTimeUsed, false);
  assert.equal(info.animated, false);
});

test('FRAG_WAVE_EXAMPLE (frag_mar.frag) is valid for Psych Engine and exports uTime updates for layers and characters', () => {
  assert.equal(needsPsychFix(FRAG_WAVE_EXAMPLE), false);
  const info = fragUniforms(FRAG_WAVE_EXAMPLE);
  assert.equal(info.hasPragmaHeader, true);
  assert.equal(info.uTimeDeclared, true);
  assert.equal(info.uTimeUsed, true);
  assert.equal(info.animated, true);

  const p = emptyProject();
  p.settings.name = 'playa';
  const sea = newLayer('sprite', {
    id: 'sea1',
    name: 'mar',
    image: 'playa/mar',
    quality: 'high',
    behaviors: [newBehavior('frag', { fragCode: FRAG_WAVE_EXAMPLE })],
  });
  p.layers.unshift(sea);
  p.characters.dad.customFrag = FRAG_WAVE_EXAMPLE;

  const stageLua = buildStageLua(p);
  assert(stageLua.includes("initLuaShader('frag_mar')"));
  assert(stageLua.includes("setSpriteShader(P .. 'mar', 'frag_mar')"));
  assert(stageLua.includes("setShaderFloat(P .. 'mar', 'uTime', t)"));
  assert(stageLua.includes('if not lowQuality then'));

  const dadScript = buildCharacterScript(p, 'dad');
  const dadFrag = characterFragName(p, 'dad');
  assert(dadScript.includes(`initLuaShader('${dadFrag}')`));
  assert(dadScript.includes(`setSpriteShader(TAG, '${dadFrag}')`));
  assert(dadScript.includes("setShaderFloat(TAG, 'uTime', t)"));
  assert(dadScript.includes('removeSpriteShader(TAG)'));
});

test('no-op FRAG_BASE does not spam setShaderFloat every frame in Lua', () => {
  const p = emptyProject();
  p.settings.name = 'clean';
  p.layers.unshift(
    newLayer('square', {
      id: 'bg1',
      name: 'fondo',
      behaviors: [newBehavior('frag', { fragCode: FRAG_BASE })],
    }),
  );
  p.characters.boyfriend.customFrag = FRAG_BASE;

  const stageLua = buildStageLua(p);
  assert(stageLua.includes("initLuaShader('frag_fondo')"));
  assert(stageLua.includes("setSpriteShader(P .. 'fondo', 'frag_fondo')"));
  assert(!stageLua.includes("setShaderFloat(P .. 'fondo', 'uTime', t)"));

  const bfScript = buildCharacterScript(p, 'boyfriend');
  assert(!bfScript.includes("setShaderFloat(TAG, 'uTime', t)"));
});

test('preparePsychFrag repairs missing uniform float uTime and #pragma header on export and round-trips on import', async () => {
  const legacyShader = `#pragma header
void main() {
  vec2 uv = openfl_TextureCoordv;
  uv.x += sin(uv.y * 20.0 + uTime * 2.0) * 0.01;
  gl_FragColor = flixel_texture2D(bitmap, uv);
}`;
  assert.equal(needsPsychFix(legacyShader), true);
  const fixed = preparePsychFrag(legacyShader);
  assert.equal(needsPsychFix(fixed), false);
  assert(fixed.startsWith('#pragma header\n\nuniform float uTime;\n'));

  const p = emptyProject();
  p.settings.name = 'oceano';
  p.layers.unshift(
    newLayer('square', {
      id: 'l_mar',
      name: 'mar',
      behaviors: [newBehavior('frag', { fragCode: legacyShader })],
    }),
  );
  p.characters.dad.customFrag = 'void main() { gl_FragColor = flixel_texture2D(bitmap, openfl_TextureCoordv + uTime * 0.0); }';

  const blob = await buildZip(p, []);
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const exportedLayerFrag = await zip.file('mods/shaders/frag_mar.frag')!.async('string');
  const exportedCharFrag = await zip.file('mods/shaders/' + characterFragName(p, 'dad') + '.frag')!.async('string');
  assert(exportedLayerFrag.includes('uniform float uTime;'));
  assert(exportedCharFrag.startsWith('#pragma header\n\nuniform float uTime;'));

  const lua = await zip.file('mods/stages/oceano.lua')!.async('string');
  const baseForImport = emptyProject();
  baseForImport.layers.unshift(newLayer('sprite', { id: 'l_mar', name: 'mar', image: 'oceano/mar' }));
  const imported = applyShadersFromLua(lua, baseForImport, { frag_mar: exportedLayerFrag });
  const marLayer = imported.project.layers.find((l) => l.name === 'mar')!;
  const importedFrag = marLayer.behaviors.find((b) => b.type === 'frag');
  assert(importedFrag);
  assert.equal(importedFrag.fragCode, exportedLayerFrag);
  assert.equal(imported.warnings.length, 0);
});

test('perfMode defaults to nitido without forced pixelation and supports optional modes', () => {
  const st = useEditor.getState();
  assert.equal(st.perfMode, 'nitido');
  const nitido = perfConfig('nitido');
  assert.equal(nitido.fragMaxSide, 0);
  assert.equal(nitido.erectMaxPixels, 0);
  assert.equal(nitido.rainMaxArea, 0);

  // A 2048x1200 background is NOT crushed to 320px or 512px in nitido mode
  assert.deepEqual(fragTargetSize(2048, 1200, nitido.fragMaxSide), { w: 2048, h: 1200, scale: 1 });
  // Optional modes apply controlled bounds
  assert.equal(fragTargetSize(2048, 1200, perfConfig('equilibrado').fragMaxSide).w, 1600);
  assert.equal(fragTargetSize(2048, 1200, perfConfig('rendimiento').fragMaxSide).w, 640);

  assert.equal(canvasStateChanged({ ...st, perfMode: 'rendimiento' }, st), true);
});

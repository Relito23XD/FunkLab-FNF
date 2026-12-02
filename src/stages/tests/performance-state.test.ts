import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyProject, newExtraChar, newLayer } from '../src/lib/defaults';
import { extraCharacter } from '../src/lib/characters';
import { useEditor } from '../src/store';
import { perfConfig, boundsIntersect, canvasStateChanged, transformedBounds, virtualRowWindow } from '../src/lib/viewPerformance';
import { retainCustomBehaviors, runCustomBehavior } from '../src/lib/customPreview';

test('large edits share unchanged layers and character metadata while preserving undo', () => {
  const p = emptyProject();
  for (let i = 0; i < 1000; i++) p.layers.push(newLayer('square', { id: 'layer' + i, name: 'layer' + i }));
  p.extraChars.push(newExtraChar({ id: 'extra', custom: { fileName: 'test', image: 'test', assetId: null, position: [0, 0], cameraPosition: [0, 0], scale: 1, flipX: false, antialiasing: true, animations: [], originalJson: { data: Array(1000).fill('metadata') } } }));
  useEditor.getState().setProject(p);
  const previous = useEditor.getState().project;
  useEditor.getState().commit((draft) => { draft.layers[500].x = 25; });
  const next = useEditor.getState().project;
  assert.notEqual(next, previous);
  assert.notEqual(next.layers[500], previous.layers[500]);
  assert.equal(next.layers[499], previous.layers[499]);
  assert.equal(next.extraChars, previous.extraChars);
  assert.equal(next.extraChars[0].custom?.originalJson, previous.extraChars[0].custom?.originalJson);
  assert.equal(previous.layers[500].x, 0);
  useEditor.getState().undo();
  assert.equal(useEditor.getState().project, previous);
  useEditor.getState().redo();
  assert.equal(useEditor.getState().project, next);
});

test('no-op edits do not create history or repaint and mutator return values are ignored', () => {
  useEditor.getState().setProject(emptyProject());
  const before = useEditor.getState();
  useEditor.getState().commit((draft) => { draft.settings.name = before.project.settings.name; });
  assert.equal(useEditor.getState().project, before.project);
  assert.equal(useEditor.getState().past.length, 0);
  useEditor.getState().commit((draft) => (draft.settings.name = 'changed'));
  assert.equal(useEditor.getState().project.settings.name, 'changed');
  const current = useEditor.getState();
  assert.equal(canvasStateChanged({ ...current, panel: 'export', toasts: [] }, current), false);
  assert.equal(canvasStateChanged({ ...current, selectedId: 'a' }, current), true);
});

test('character indexes never cache draft proxies or lose newly inserted extras', () => {
  const p = emptyProject();
  p.extraChars.push(newExtraChar({ id: 'a', name: 'a' }));
  useEditor.getState().setProject(p);
  assert.equal(extraCharacter(useEditor.getState().project, 'xchar_a')?.name, 'a');
  useEditor.getState().commit((draft) => {
    extraCharacter(draft, 'xchar_a')!.name = 'renamed';
    draft.extraChars.push(newExtraChar({ id: 'b', name: 'b' }));
    assert.equal(extraCharacter(draft, 'xchar_b')?.name, 'b');
  });
  assert.equal(extraCharacter(useEditor.getState().project, 'xchar_a')?.name, 'renamed');
});

test('virtual windows stay bounded and preserve first/last rows', () => {
  assert.deepEqual(virtualRowWindow(1000, 60, 200, 0, 800), { start: 0, end: 15 });
  const bottom = virtualRowWindow(1000, 60, -59000, 0, 800);
  assert.equal(bottom.end, 1000);
  assert(bottom.end - bottom.start < 30);
  assert.deepEqual(virtualRowWindow(0, 60, 0, 0, 800), { start: 0, end: 0 });
});

test('viewport bounds handle rotation, mirroring and partial intersections', () => {
  const box = transformedBounds({ a: 0, b: 2, c: -2, d: 0, e: 100, f: 50 }, 0, 0, 20, 10);
  assert.deepEqual(box, { left: 80, top: 50, right: 100, bottom: 90 });
  assert(boundsIntersect(box, { left: 90, top: 80, right: 200, bottom: 100 }));
  assert(!boundsIntersect(box, { left: 200, top: 200, right: 300, bottom: 300 }));
  assert.deepEqual(transformedBounds({ a: -1, b: 0, c: 0, d: 1, e: 10, f: 0 }, 0, 0, 20, 10), { left: -10, top: 0, right: 10, bottom: 10 });
});

test('more than 300 preview behaviors retain their state instead of recompiling every frame', () => {
  const ids = new Set(Array.from({ length: 520 }, (_, i) => 'perf_run_' + i));
  retainCustomBehaviors(ids);
  const code = 'local count = 0\nfunction onUpdate(elapsed)\ncount = count + 1\nsetProperty(TAG .. ".x", count)\nend';
  for (const id of ids) {
    const v = { x: 0, y: 0, angle: 0, alpha: 1, scaleX: 1, scaleY: 1 };
    runCustomBehavior(id, code, id, v, 0, 0.5);
    assert.equal(v.x, 1);
  }
  for (const id of ids) {
    const v = { x: 0, y: 0, angle: 0, alpha: 1, scaleX: 1, scaleY: 1 };
    runCustomBehavior(id, code, id, v, 0.1, 0.5);
    assert.equal(v.x, 2);
  }
  retainCustomBehaviors(new Set());
});

test('plain character snippets run each preview frame with a single beat edge', () => {
  const id = 'body_preview';
  retainCustomBehaviors(new Set([id]));
  const code = 'setProperty(TAG .. ".angle", t * 90)\nif beatJustHit then\nsetProperty(TAG .. ".y", 10)\nend';
  const frame = (t: number) => {
    const v = { x: 0, y: 0, angle: 0, alpha: 1, scaleX: 1, scaleY: 1 };
    runCustomBehavior(id, code, id, v, t, 0.5);
    return v;
  };
  assert.equal(frame(0).y, 10);
  assert.equal(frame(0.02).y, 0);
  assert.equal(frame(0.5).angle, 45);
  assert.equal(frame(0.52).y, 0);
});

test('performance presets reuse immutable configurations without changing quality', () => {
  for (const mode of ['nitido', 'equilibrado', 'rendimiento'] as const) {
    assert.strictEqual(perfConfig(mode), perfConfig(mode));
    assert.ok(Object.isFrozen(perfConfig(mode)));
  }
  assert.equal(perfConfig().dprMax, 2.5);
  assert.equal(perfConfig().fpsCap, 0);
  assert.equal(perfConfig('equilibrado').fpsCap, 60);
  assert.equal(perfConfig('rendimiento').fpsCap, 30);
});

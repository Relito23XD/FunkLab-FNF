import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { emptyProject, newLayer } from '../src/lib/defaults';
import { buildStageJson } from '../src/lib/exportStage';

const haxe = process.env.HAXE_BIN || 'haxe';
const hasHaxe = spawnSync(haxe, ['--version']).status === 0;

test('native Haxe reproduces the official objects[] startup exception and accepts the fixed export', { skip: !hasHaxe }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'pss-stage-loader-'));
  const run = (path: string) => spawnSync(haxe, ['-cp', resolve('tests/native'), '--run', 'StageLoaderRegression', path], { encoding: 'utf8' });
  try {
    const broken = join(dir, 'old.json');
    writeFileSync(broken, JSON.stringify({ objects: [{ type: 'gf' }, { type: 'dad' }, { type: 'boyfriend' }] }));
    const failure = run(broken);
    assert.equal(failure.status, 1, failure.stdout + failure.stderr);
    assert.match(failure.stdout, /NATIVE_STAGE_EXCEPTION/);
    for (const target of ['0.6', '0.7', '1.0'] as const) {
      const p = emptyProject();
      p.settings.target = target;
      p.layers.unshift(newLayer('sprite', { name: 'background', image: 'stage/background' }));
      const fixed = join(dir, `fixed-${target}.json`);
      writeFileSync(fixed, buildStageJson(p));
      const result = run(fixed);
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.match(result.stdout, /SAFE_STAGE_LOADED/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
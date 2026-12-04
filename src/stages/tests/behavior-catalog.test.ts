import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import {
  BEHAVIOR_GROUPS,
  withoutDuplicateBehaviors,
} from "../src/lib/behaviorCatalog";
import {
  emptyProject,
  newBehavior,
  newLayer,
  normalizeProject,
  BEHAVIOR_INFO,
} from "../src/lib/defaults";
import { evalLayer } from "../src/lib/behaviors";
import { buildStageLua } from "../src/lib/exportStage";
import type { BehaviorType } from "../src/types";
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = createRequire(
  import.meta.url,
)("fengari");

test("catalog lists every basic behavior once, including one canonical rain entry", () => {
  const types = BEHAVIOR_GROUPS.flatMap((g) => g.types);
  assert.equal(new Set(types).size, types.length);
  assert.deepEqual(new Set(types), new Set(Object.keys(BEHAVIOR_INFO)));
  assert.equal(types.filter((t) => t === "rain").length, 1);
});
test("explicit cleanup removes only single-slot shader duplicates and keeps active settings", () => {
  const a = newBehavior("rain", { enabled: false, rainIntensity: 0.2 });
  const b = newBehavior("rain", { rainIntensity: 0.7 });
  const c = newBehavior("rain", { rainIntensity: 0.9 });
  const d = newBehavior("float", { axis: "x" }),
    e = newBehavior("float", { axis: "y" });
  const f = newBehavior("frag"),
    g = newBehavior("frag");
  const input = [a, d, b, e, c, f, g];
  const clean = withoutDuplicateBehaviors(input);
  assert.deepEqual(clean, [d, b, e, f]);
  assert.equal(input.length, 7);
  assert.equal(clean[1].rainIntensity, 0.7);
  assert.deepEqual(withoutDuplicateBehaviors([a, { ...b, enabled: false }]), [
    a,
  ]);
});

for (const target of ["0.6", "0.7", "1.0"] as const)
  for (const type of ["swing", "breathe", "shake", "blink"] as BehaviorType[])
    test(`${target} / ${type}: preview, exported Lua execution, project roundtrip and disabled state agree`, () => {
      const p = emptyProject();
      p.settings.name = "motion";
      p.settings.target = target;
      const behavior = newBehavior(type, {
        period: type === "shake" ? 0.2 : 2,
        phase: 0.1,
      });
      const layer = newLayer("square", {
        name: "subject",
        x: 100,
        y: 120,
        angle: 10,
        alpha: 0.8,
        behaviors: [behavior],
      });
      p.layers.push(layer);
      const source = buildStageLua(p);
      assert(source.includes("function onUpdate(elapsed)"));
      const L = lauxlib.luaL_newstate();
      lualib.luaL_openlibs(L);
      const run = (code: string) => {
        const status = lauxlib.luaL_dostring(L, to_luastring(code));
        assert.equal(
          status,
          lua.LUA_OK,
          status === lua.LUA_OK ? "" : to_jsstring(lua.lua_tostring(L, -1)),
        );
      };
      run(
        `curStage='motion';lowQuality=false;props={['subject.x']=100,['subject.y']=120,['subject.angle']=10,['subject.alpha']=0.8,['subject.scale.x']=1,['subject.scale.y']=1};function setProperty(k,v) props[k]=v end\n` +
          source,
      );
      let previous = 0;
      for (const time of [0, 0.13, 0.5, 0.9, 1.4, 2.3]) {
        run(`onUpdate(${time - previous})`);
        previous = time;
        const expected = evalLayer(layer, time, 0.5, true).v;
        for (const [key, property] of [
          ["x", "x"],
          ["y", "y"],
          ["angle", "angle"],
          ["alpha", "alpha"],
          ["scaleX", "scale.x"],
          ["scaleY", "scale.y"],
        ] as const) {
          run(`return props['subject.${property}']`);
          const actual = lua.lua_tonumber(L, -1);
          lua.lua_pop(L, 1);
          assert(
            Math.abs(actual - expected[key]) < 0.001,
            `${type} at ${time}: ${key} = ${actual}, expected ${expected[key]}`,
          );
        }
      }
      lua.lua_close(L);
      const roundtrip = normalizeProject(
        JSON.parse(JSON.stringify(p)),
      ).layers.find((l) => l.name === "subject")!;
      assert.equal(roundtrip.behaviors[0].type, type);
      assert.equal(roundtrip.behaviors[0].period, behavior.period);
      layer.behaviors[0].enabled = false;
      assert.deepEqual(
        evalLayer(layer, 0.5, 0.5, true).v,
        evalLayer(layer, 0.5, 0.5, false).v,
      );
      assert(!buildStageLua(p).includes("function onUpdate(elapsed)"));
    });

test("breathing cannot flip scale, blink handles zero opacity, phases and safe period bounds", () => {
  const breathe = newLayer("sprite", {
    scaleX: 2,
    scaleY: 3,
    behaviors: [newBehavior("breathe", { amount: 9, period: 2 })],
  });
  const small = evalLayer(breathe, 1.5, 0.5, true).v;
  assert(small.scaleX > 0 && small.scaleY > 0);
  const blink = newLayer("square", {
    behaviors: [
      newBehavior("blink", { min: 0, max: 1, amount: 0.5, period: 0 }),
    ],
  });
  assert.equal(evalLayer(blink, 0, 0.5, true).v.alpha, 1);
  assert.equal(evalLayer(blink, 0.2, 0.5, true).v.alpha, 0);
  blink.behaviors[0].amount = 0;
  assert.equal(evalLayer(blink, 0, 0.5, true).v.alpha, 0);
  blink.behaviors[0].amount = 1;
  assert.equal(evalLayer(blink, 0.2, 0.5, true).v.alpha, 1);
});

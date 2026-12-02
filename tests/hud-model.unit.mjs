import { test } from "node:test";
import assert from "node:assert/strict";
import fengari from "fengari";
import {
  createProject,
  validateProject,
  imageItem,
  positionAt,
  shaderEntries,
  defaultShader,
} from "../src/hud/model.js";
import { generateLua } from "../src/hud/export.js";
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = fengari;
function runLua(source) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const result = lauxlib.luaL_dostring(L, to_luastring(source));
  if (result !== lua.LUA_OK) throw Error(to_jsstring(lua.lua_tostring(L, -1)));
  lua.lua_close(L);
}
const stubs = `
props = {}; groups = {}; hits = {}; spawned = {}; haxe = {}
shadersEnabled = true
function setProperty(k,v) props[k]=v end
function getProperty(k) if k:find('frameWidth') or k:find('frameHeight') then return 100 end return props[k] end
function setPropertyFromGroup(g,i,k,v) groups[g..i..k]=v end
function getPropertyFromGroup(g,i,k) if k=='mustPress' then return i>=4 end if k=='frameWidth' or k=='frameHeight' then return 100 end return groups[g..i..k] end
function updateHitboxFromGroup(g,i) hits[g..i]=true end
function updateHitbox(t) hits[t]=true end
function setTextSize(t,s) props[t..'.size']=s end
function makeLuaSprite(t,...) spawned[t]=true end
function setObjectCamera(...) end
function addLuaSprite(...) end
function setObjectOrder(...) end
function getObjectOrder(...) return 20 end
function loadGraphic(...) end
function addAnimation(...) end
function playAnim(...) end
function initLuaShader(...) end
function addHaxeLibrary(...) end
function runHaxeCode(code) table.insert(haxe,code) end
`;
test("default model has eight independently identified receptors and native HUD", () => {
  const p = createProject();
  assert.equal(p.items.filter((i) => i.type === "note").length, 8);
  assert.deepEqual(
    p.items.filter((i) => i.type === "note").map((i) => i.lane),
    [0, 1, 2, 3, 4, 5, 6, 7],
  );
  assert.deepEqual(validateProject(p), p);
});
test("project validation rejects missing/duplicate native items, invalid assets and extreme geometry", () => {
  for (const mutate of [
    (p) => p.items.pop(),
    (p) => p.items.push({ ...p.items[0] }),
    (p) => (p.items[0].w = Infinity),
    (p) => (p.items[0].w = 20000),
    (p) => (p.items[0].lane = 99),
    (p) => (p.items[0].alpha = 2),
    (p) => (p.items[0].shader = {}),
    (p) => p.items.push(imageItem("img_a", "x", "javascript:alert(1)", 10, 10)),
    (p) =>
      p.items.push({
        ...imageItem("img_a", "x", "data:image/png;base64,AA==", 10, 10),
        frames: 2,
      }),
  ]) {
    const p = createProject();
    mutate(p);
    assert.throws(() => validateProject(p));
  }
});
test("native-item extra fields cannot inject animation or generated Lua values", () => {
  const p = createProject();
  p.items[0].motion = "rotate";
  p.items[0].speed = "bad";
  p.items[0].amplitude = NaN;
  const checked = validateProject(p);
  assert.equal(checked.items[0].motion, undefined);
  assert.equal(checked.items[0].speed, undefined);
});
test("movement is relative to base, deterministic and does not accumulate drift", () => {
  const i = {
    ...imageItem("img_x", "x", "data:image/png;base64,AA==", 100, 100),
    motion: "bob",
    amplitude: 20,
    speed: 2,
  };
  const a = positionAt(i, Math.PI / 4);
  assert.equal(a.y, i.y + 20);
  assert.equal(positionAt(i, 0).y, i.y);
  assert.deepEqual(a, positionAt(i, Math.PI / 4));
  assert.equal(i.y, 260);
});
test("generated Lua restores icon and receptor positions after simulated engine updates", () => {
  const p = createProject();
  p.options.followIcons = false;
  p.items[0].x = 99;
  p.items[0].y = 233;
  p.items.find((i) => i.id === "iconP1").x = 800;
  runLua(
    stubs +
      generateLua(p) +
      `onCreatePost(); assert(groups.strumLineNotes0x==99); assert(groups.strumLineNotes0y==233); assert(props['iconP1.x']==800); props['iconP1.x']=123; groups.strumLineNotes0x=42; onUpdatePost(0.016); assert(props['iconP1.x']==800); assert(groups.strumLineNotes0x==99); onUpdate(0.016); assert(groups.strumLineNotes0x==99)`,
  );
});
test("spawned notes use lane mapping, retain sustain length and do not double alpha/rotation", () => {
  const p = createProject();
  p.items[4].w = 80;
  p.items[4].h = 90;
  p.items[4].alpha = 0.5;
  p.items[4].angle = 30;
  // Imported projects may put elements in a different list order.
  p.items.reverse();
  runLua(
    stubs +
      generateLua(p) +
      `onCreatePost(); onSpawnNote(4,0,'',true); assert(groups['notes4scale.x']==0.8); assert(groups['notes4scale.y']==nil); assert(groups['notes4offsetAngle']==nil); assert(groups['notes4multAlpha']==nil); onSpawnNote(4,0,'',false); assert(groups['notes4scale.y']==0.9); assert(groups.strumLineNotes4alpha==0.5)`,
  );
});
test("bar sizing targets Psych Bar children rather than a zero-width group frame", () => {
  const p = createProject();
  p.items.find((i) => i.id === "healthBar").w = 450;
  const code = generateLua(p);
  assert.match(code, /healthBar\.bg.makeGraphic\(450, 20/);
  assert.match(code, /healthBar\.barWidth = 442/);
  assert.match(code, /healthBar\.regenerateClips/);
  runLua(
    stubs +
      code +
      `onCreatePost(); assert(props['healthBar.scale.x']==nil); assert(props['healthBar.x']==340)`,
  );
});
test("spritesheet animation, relative motion and layer asset names export correctly", () => {
  const p = createProject();
  const i = {
    ...imageItem(
      "img_test",
      'a quote " <script>',
      "data:image/png;base64,AA==",
      64,
      32,
    ),
    columns: 2,
    frames: 2,
    fps: 12,
    motion: "horizontal",
    speed: 1,
    amplitude: 30,
  };
  p.items.push(i);
  const code = generateLua(p, { img_test: { width: 64, height: 32 } });
  assert.match(
    code,
    /loadGraphic\("img_test", "funklabHud\/img_test", 32, 32\)/,
  );
  assert.match(code, /addAnimation\("img_test", 'idle', \{0,1\}, 12, true\)/);
  runLua(
    stubs +
      code +
      `onCreatePost(); assert(spawned.img_test); onUpdate(math.pi/2); assert(math.abs(props['img_test.x']-510)<0.001); onUpdatePost(0); assert(math.abs(props['img_test.x']-510)<0.001)`,
  );
});
test("shaders cover camera, notes, individual receptors, images and all bar children", () => {
  const p = createProject();
  p.hudShader = defaultShader;
  p.notesShader = defaultShader;
  p.items[0].shader = defaultShader;
  p.items.find((i) => i.id === "healthBar").shader = defaultShader;
  p.items.push({
    ...imageItem("img_test", "test", "data:image/png;base64,AA==", 64, 32),
    shader: defaultShader,
  });
  const code = generateLua(p);
  assert.equal(shaderEntries(p).length, 5);
  assert.match(code, /camHUD.setFilters/);
  assert.match(code, /game.strumLineNotes.members\[0\].shader = flhud_note0/);
  assert.match(code, /game.strumLineNotes.members\[1\].shader = flhud_notes/);
  assert.match(code, /game.healthBar.leftBar.shader/);
  assert.match(code, /game.healthBar.rightBar.shader/);
  assert.match(code, /getLuaObject\("img_test"\).shader/);
  assert.match(code, /instances.push\(flhud_notes\)/);
  assert.doesNotMatch(code, /flhud_notes\]\]/);
  runLua(
    stubs +
      code +
      `onCreatePost(); onUpdate(.1); onUpdatePost(.1); onSpawnNote(0,0,'',false); assert(#haxe>=4)`,
  );
});
test("static shaders do not get a missing iTime uniform set each frame", () => {
  const p = createProject();
  p.hudShader = "#pragma header\nvoid main(){gl_FragColor=vec4(1.0);}";
  assert.doesNotMatch(generateLua(p), /instances.push/);
});

test("per-lane downscroll is explicit and sustain flips match each receptor", () => {
  const p = createProject();
  p.items[0].downscroll = true;
  runLua(
    stubs +
      generateLua(p) +
      `onUpdate(.1); onUpdatePost(.1); onCreatePost(); assert(groups.strumLineNotes0downScroll==true); assert(groups.strumLineNotes1downScroll==false); onSpawnNote(0,0,'',true); assert(groups.notes0flipY==true); onSpawnNote(1,1,'',true); assert(groups.notes1flipY==false)`,
  );
});

test("image layers are appended in list order without querying nested UI members as state objects", () => {
  const p = createProject();
  p.items.push(
    imageItem("img_a", "a", "data:image/png;base64,AA==", 20, 20),
    imageItem("img_b", "b", "data:image/png;base64,AA==", 20, 20),
  );
  const code = generateLua(p);
  assert.ok(
    code.indexOf('addLuaSprite("img_a", true)') <
      code.indexOf('addLuaSprite("img_b", true)'),
  );
  assert.doesNotMatch(code, /getObjectOrder\('timeTxt'\)/);
  assert.match(code, /setProperty\('updateTime', true\)/);
});

test("following icons use live health and edited bar dimensions, fixed mode retains saved positions", () => {
  const p = createProject();
  p.options.followIcons = true;
  const bar = p.items.find((i) => i.id === "healthBar");
  bar.x = 100;
  bar.w = 800;
  bar.h = 40;
  runLua(
    stubs +
      generateLua(p) +
      `props.health=1; onCreatePost(); assert(props['iconP1.x']==500); assert(props['iconP1.y']==585); props.health=2;onUpdatePost(.1);assert(props['iconP1.x']==104);props.health=0;onUpdatePost(.1);assert(props['iconP1.x']==896)`,
  );
  p.options.followIcons = false;
  runLua(
    stubs +
      generateLua(p) +
      `props.health=2;onCreatePost();assert(props['iconP1.x']==640)`,
  );
});
test("custom Lua callbacks are isolated, preserve layout changes, handle long brackets and are dispatched", () => {
  const p = createProject();
  p.options.followIcons = false;
  p.items[0].lua = `local amount = 10\n-- tricky ]=] ]]\nfunction onUpdate(dt) element.x = element.x + amount end\nfunction onBeatHit() element.alpha=0.2 end`;
  p.items[1].lua =
    "local amount=20; function onUpdate(dt) element.x = element.x + amount end";
  runLua(
    stubs +
      `function debugPrint(s) error(s) end\n` +
      generateLua(p) +
      `onCreatePost(); onUpdate(.1);assert(groups.strumLineNotes0x==52);assert(groups.strumLineNotes1x==174);onUpdatePost(.1);assert(groups.strumLineNotes0x==52);onBeatHit();onUpdate(.1);assert(groups.strumLineNotes0alpha==0.2);assert(groups.strumLineNotes0x==62)`,
  );
});

test("layout presets and preview note patterns are deterministic and respect up/down directions", async () => {
  const { applyPreset, previewNotes, displayItem, healthAt } =
    await import("../src/hud/model.js");
  const p = createProject();
  p.options.downscroll = true;
  p.options.middlescroll = true;
  p.options.hideOpponent = true;
  applyPreset(p);
  assert.equal(p.items[4].x, 412);
  assert.equal(p.items[4].y, 570);
  assert.equal(p.items[4].downscroll, true);
  assert.equal(p.items[0].visible, false);
  assert.deepEqual(previewNotes(2, "random"), previewNotes(2, "random"));
  assert.notDeepEqual(previewNotes(2, "sequence"), previewNotes(2, "random"));
  const n = previewNotes(2).find((n) => n.delta > 0);
  assert.ok(p.items[4].y - n.delta * 360 < p.items[4].y);
  const icon = p.items.find((i) => i.id === "iconP1"),
    a = displayItem(p, icon, 0, true),
    b = displayItem(p, icon, 1, true);
  assert.notEqual(a.x, b.x);
  assert.equal(healthAt(0, true), 0.5);
  assert.ok(healthAt(1, true) > 0.5);
});
test("legacy HUD JSON projects without new options retain fixed icon positions", () => {
  const p = createProject();
  delete p.options;
  delete p.hudLua;
  for (const i of p.items) delete i.lua;
  const checked = validateProject(p);
  assert.equal(checked.options.followIcons, false);
  assert.equal(checked.items[0].lua, "");
});

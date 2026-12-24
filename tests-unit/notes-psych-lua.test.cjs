const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require("fengari");
const scope = { window: {} };
vm.runInNewContext(fs.readFileSync("src/notes-psych-lua.js", "utf8"), scope);
const { build, buildPortable } = scope.window.FunkLabNotesPsychLua;
const config = () => ({
  palette: Array.from({ length: 4 }, () => ["#123456", "#abcdef", "#010203"]),
  pixelPalette: Array.from({ length: 4 }, () => [
    "#654321",
    "#fedcba",
    "#030201",
  ]),
  noteModes: Array.from({ length: 4 }, () => [true, false, true, false, true]),
  pixelNoteModes: Array.from({ length: 4 }, () => [
    false,
    true,
    false,
    true,
    false,
  ]),
  splashRGB: true,
  pixelSplashRGB: false,
});
function run(source) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  try {
    const status = lauxlib.luaL_dostring(L, to_luastring(source));
    assert.equal(
      status,
      lua.LUA_OK,
      status === lua.LUA_OK ? undefined : to_jsstring(lua.lua_tostring(L, -1)),
    );
  } finally {
    lua.lua_close(L);
  }
}
// A deliberately strict mock of the public Psych Lua reflection API. No Haxe,
// global ClientPrefs writes, shaders API extensions or JS eval are available.
const api = `
version = '0.7.3'
pixel, disabled, writes, warnings = false, false, 0, 0
closed = false
function makeNote(data, kind, sustain, anim)
    return {noteData=data, noteType=kind or '', isSustainNote=sustain or false,
        texture='', animation={curAnim={name=anim or 'purpleScroll'}}, rgbShader={enabled=true},
        noteSplashData={disabled=false,useRGBShader=true}}
end
unspawnNotes = {makeNote(0), makeNote(1, '', true, 'bluehold'),
    makeNote(2, '', true, 'greenholdend'), makeNote(3, 'Hurt Note'), makeNote(0, 'Custom'), makeNote(-1)}
notes = {}
strumLineNotes = {}
local function root(name)
    if name == 'unspawnNotes' then return unspawnNotes end
    if name == 'notes' then return notes end
    if name == 'strumLineNotes' then return strumLineNotes end
    error('Unexpected group: '..name)
end
local function field(object, path, write, value)
    local parts = {}
    for p in string.gmatch(path, '[^.]+') do table.insert(parts, p) end
    for i=1,#parts-1 do assert(object[parts[i]] ~= nil, path); object=object[parts[i]] end
    if write then object[parts[#parts]]=value else return object[parts[#parts]] end
end
function getPropertyFromGroup(group, index, path)
    assert(root(group)[index+1] ~= nil, 'Bad index: '..group..' '..index)
    return field(root(group)[index+1], path, false)
end
function setPropertyFromGroup(group, index, path, value)
    writes=writes+1
    assert(root(group)[index+1] ~= nil, 'Bad index: '..group..' '..index)
    field(root(group)[index+1], path, true, value)
end
function getProperty(path)
    local group=string.match(path, '^(%w+)%.length$')
    assert(group ~= nil, 'Unexpected property: '..path)
    return #root(group)
end
function getPropertyFromClass(class, property)
    assert(class == 'states.PlayState')
    if property == 'isPixelStage' then return pixel end
    assert(property == 'SONG.disableNoteRGB')
    return disabled
end
function debugPrint(message) warnings=warnings+1; assert(string.find(message, 'FunkLab RGB')) end
function close(remove) assert(remove); closed=true end
function createStrums()
    for i=1,8 do
        strumLineNotes[i]={noteData=(i-1)%4, animation={curAnim={name='static'}}, rgbShader={enabled=false}, useRGBShader=true}
    end
end
`;

test("exports both exact RGB palettes with opaque FlxColor values and no mutable/global prefs", () => {
  const c = config(),
    before = JSON.stringify(c),
    script = build(c);
  assert.equal(JSON.stringify(c), before);
  assert.match(script, /0xFF123456, 0xFFABCDEF, 0xFF010203/);
  assert.match(script, /0xFF654321, 0xFFFEDCBA, 0xFF030201/);
  assert.doesNotMatch(
    script,
    /setPropertyFromClass|runHaxeCode|ClientPrefs|onUpdate\(/,
  );
  assert.match(script, /function onSpawnNote/);
});
test("rejects malformed/injected colors, masks and splash flags", () => {
  for (const mutate of [
    (c) => (c.palette[0][0] = "'); os.execute('bad')"),
    (c) => c.palette.pop(),
    (c) => c.pixelPalette[0].pop(),
    (c) => (c.palette[0][0] = "#fff"),
    (c) => c.noteModes[0].pop(),
    (c) => (c.pixelNoteModes[0][0] = "false"),
    (c) => (c.splashRGB = "true"),
    (c) => (c.pixelSplashRGB = null),
  ]) {
    const c = config();
    mutate(c);
    assert.throws(() => build(c));
  }
});
for (const v of [
  "0.7.3",
  "1.0",
  "1.0.4",
  "P-Slice 3.x",
  "Custom fork",
  "0.6.3-with-RGB-backport",
])
  test(`generated Lua runs on the RGB API (${v}), handles late strums and spawned notes`, () => {
    run(
      api +
        `version='${v}'\n` +
        build(config()) +
        `
    onCreatePost()
    assert(not closed and warnings == 0)
    assert(unspawnNotes[1].rgbShader.r == 0xFF123456)
    assert(unspawnNotes[1].rgbShader.g == 0xFFABCDEF)
    assert(unspawnNotes[1].rgbShader.b == 0xFF010203)
    assert(unspawnNotes[1].noteSplashData.useRGBShader == true)
    assert(unspawnNotes[1].noteSplashData.useGlobalShader == false)
    assert(unspawnNotes[1].noteSplashData.r == 0xFF123456)
    assert(unspawnNotes[1].noteSplashData.g == 0xFFABCDEF)
    assert(unspawnNotes[1].noteSplashData.b == 0xFF010203)
    assert(unspawnNotes[2].rgbShader.enabled == false) -- Normal sustain body
    assert(unspawnNotes[2].noteSplashData.useRGBShader == true) -- RGB splash still works
    assert(unspawnNotes[3].rgbShader.enabled == true) -- RGB sustain tail
    for i=4,6 do assert(unspawnNotes[i].rgbShader.r == nil and unspawnNotes[i].noteSplashData.r == nil) end
    createStrums() -- Countdown/cutscene creates them after onCreatePost
    onCountdownStarted(); assert(strumLineNotes[1].rgbShader.enabled == false); onUpdatePost(0.016)
    assert(strumLineNotes[1].rgbShader.r == 0xFF123456)
    for i=1,8 do assert(strumLineNotes[i].rgbShader.enabled == false) end
    strumLineNotes[1].animation.curAnim.name='pressed'; onUpdatePost(0.016)
    assert(strumLineNotes[1].useRGBShader and strumLineNotes[1].rgbShader.enabled)
    strumLineNotes[1].animation.curAnim.name='confirm'; onUpdatePost(0.016)
    assert(not strumLineNotes[1].useRGBShader and not strumLineNotes[1].rgbShader.enabled)
    local previous=writes; onUpdatePost(0.016); assert(writes == previous)
    notes[1]=makeNote(3); onSpawnNote(0, 3, '', false)
    assert(notes[1].rgbShader.b == 0xFF010203 and notes[1].noteSplashData.b == 0xFF010203)
    notes[2]=makeNote(2,'Custom'); onSpawnNote(1,2,'Custom',false)
    assert(notes[2].rgbShader.r == nil and notes[2].noteSplashData.r == nil)
  `,
    );
  });
test("pixel stage selects the separate palette/modes, baked splashes do not receive a second tint", () => {
  run(
    api +
      "pixel=true\n" +
      build(config()) +
      `
    onCreatePost(); createStrums(); onCountdownStarted()
    assert(unspawnNotes[1].rgbShader.enabled == false)
    assert(unspawnNotes[2].rgbShader.enabled == true)
    assert(unspawnNotes[2].rgbShader.r == 0xFF654321)
    assert(unspawnNotes[3].rgbShader.enabled == false)
    assert(unspawnNotes[1].noteSplashData.useRGBShader == false)
    assert(unspawnNotes[1].noteSplashData.r == nil)
    strumLineNotes[1].animation.curAnim.name='pressed'; onUpdatePost(0)
    assert(strumLineNotes[1].rgbShader.enabled == false)
    strumLineNotes[1].animation.curAnim.name='confirm'; onUpdatePost(0)
    assert(strumLineNotes[1].rgbShader.enabled == true)
    assert(strumLineNotes[1].rgbShader.g == 0xFFFEDCBA)
    strumLineNotes[1].animation.curAnim.name='static'; onUpdatePost(0)
    assert(strumLineNotes[1].rgbShader.enabled == false)
  `,
  );
});
for (const v of ["0.6.3", "0.7.1", "0.7.2", "unknown"])
  test(`HSV/missing RGB API (${v}) warns without writing unsupported properties`, () => {
    run(
      api +
        `version='${v}'\nunspawnNotes={makeNote(0)}; unspawnNotes[1].rgbShader=nil; unspawnNotes[1].colorSwap={hue=0}\n` +
        build(config()) +
        `
    onCreatePost(); onCountdownStarted(); onSpawnNote(0,0,'',false); onUpdatePost(0)
    assert(not closed and warnings == 1 and writes == 0)
  `,
    );
  });
test("disabled song RGB warns instead of silently overriding the chart", () => {
  run(
    api +
      "disabled=true\n" +
      build(config()) +
      `
    onCreatePost(); onCountdownStarted(); onUpdatePost(0)
    assert(not closed and warnings == 1 and writes == 0 and disabled)
  `,
  );
});
test("existing active notes are configured on initial load as well as unspawned notes", () => {
  run(
    api +
      "notes={makeNote(2)}\n" +
      build(config()) +
      `
    onCreatePost()
    assert(notes[1].rgbShader.r == 0xFF123456)
    assert(notes[1].noteSplashData.r == 0xFF123456)
  `,
  );
});

test("lane indices map left/down/up/right to their own three channels for both palettes", () => {
  const c = config();
  c.palette = ["11", "22", "33", "44"].map((x) => [
    "#" + x + "0000",
    "#00" + x + "00",
    "#0000" + x,
  ]);
  c.pixelPalette = ["55", "66", "77", "88"].map((x) => [
    "#" + x + "0000",
    "#00" + x + "00",
    "#0000" + x,
  ]);
  c.noteModes = c.pixelNoteModes = Array.from({ length: 4 }, () => [
    true,
    true,
    true,
    true,
    true,
  ]);
  c.splashRGB = c.pixelSplashRGB = true;
  for (const pixel of [false, true]) {
    run(
      api +
        `pixel=${pixel}\nunspawnNotes={makeNote(0),makeNote(1),makeNote(2),makeNote(3)}\n` +
        build(c) +
        `
      onCreatePost(); createStrums(); onCountdownStarted()
    ` +
        (pixel ? c.pixelPalette : c.palette)
          .map(
            (row, i) => `
      assert(unspawnNotes[${i + 1}].rgbShader.r == 0xFF${row[0].slice(1)})
      assert(unspawnNotes[${i + 1}].rgbShader.g == 0xFF${row[1].slice(1)})
      assert(unspawnNotes[${i + 1}].rgbShader.b == 0xFF${row[2].slice(1)})
      assert(unspawnNotes[${i + 1}].noteSplashData.r == 0xFF${row[0].slice(1)})
      assert(strumLineNotes[${i + 1}].rgbShader.g == 0xFF${row[1].slice(1)})
      assert(strumLineNotes[${i + 5}].rgbShader.b == 0xFF${row[2].slice(1)})
    `,
          )
          .join(""),
    );
  }
});

const portableConfig = () => ({
  ...config(),
  noteTexture: "noteSkins/NOTE_assets-test-colors",
  splashTexture: "noteSplashes/noteSplashes-test-colors",
  pixelSplashTexture: "noteSplashes/noteSplashes-test-pixel-colors",
});
test("native RGB accepts an unpackaged RGB fork and waits for late-created receptors on an empty chart", () => {
  run(
    api +
      `
    version='my-custom-engine'; unspawnNotes={}
    function getPropertyFromClass(class, property)
      if class ~= 'PlayState' then error('unknown class') end
      if property == 'isPixelStage' then return false end
      return false
    end
  ` +
      build(config()) +
      `
    onCreatePost(); onUpdatePost(0); assert(writes==0 and warnings==0)
    createStrums(); onCountdownStarted(); onUpdatePost(0)
    assert(warnings==0 and strumLineNotes[1].rgbShader.r==0xFF123456)
  `,
  );
});
test("missing reflection APIs warn safely without relying on close() or a version global", () => {
  for (const generate of [build, buildPortable])
    run(
      api +
        `
    version=nil; close=nil; getPropertyFromGroup=nil
  ` +
        generate(portableConfig()) +
        `
    onCreatePost(); onCountdownStarted(); onUpdatePost(0)
    assert(warnings==1 and writes==0)
  `,
    );
});
for (const legacy of [false, true])
  for (const pixel of [false, true])
    test(`baked-color Lua configures textures and splashes without tint: ${legacy ? "Psych 0.6.3 HSV" : "Psych/P-Slice RGB"}, pixel=${pixel}`, () => {
      const fixture =
        api +
        `
    version='fork-can-have-any-name'; pixel=${pixel}; disabled=true
    function getPropertyFromClass(class, property)
      assert(class == '${legacy ? "PlayState" : "states.PlayState"}')
      if property=='isPixelStage' then return pixel end
      return disabled
    end
    local original=makeNote
    function makeNote(...)
      local n=original(...)
      ${
        legacy
          ? `n.rgbShader=nil; n.noteSplashData=nil; n.colorSwap={hue=0.4,saturation=0.5,brightness=0.6}
      n.noteSplashHue=0.4; n.noteSplashSat=0.5; n.noteSplashBrt=0.6; n.noteSplashTexture='original-splash'; n.shader='HSV'`
          : `n.shader='RGB'`
      }
      return n
    end
    unspawnNotes={makeNote(0),makeNote(1,'',true,'bluehold'),makeNote(2,'',true,'greenholdend'),makeNote(3,'Hurt Note')}
    function createCompatStrums()
      createStrums()
      for i=1,8 do
        strumLineNotes[i].texture='original'
        ${legacy ? `strumLineNotes[i].rgbShader=nil; strumLineNotes[i].colorSwap={hue=0.8}; strumLineNotes[i].shader='HSV'` : ""}
      end
    end
  `;
      run(
        fixture +
          buildPortable(portableConfig()) +
          `
    onCreatePost()
    assert(warnings==0 and disabled==true) -- Works even if native RGB is disabled.
    for i=1,3 do assert(unspawnNotes[i].texture=='noteSkins/NOTE_assets-test-colors') end
    assert(unspawnNotes[4].texture=='' and unspawnNotes[4].shader=='${legacy ? "HSV" : "RGB"}')
    ${
      legacy
        ? `
      assert(unspawnNotes[1].shader==nil)
      assert(unspawnNotes[1].noteSplashHue==0 and unspawnNotes[1].noteSplashSat==0 and unspawnNotes[1].noteSplashBrt==0)
      assert(unspawnNotes[1].noteSplashTexture=='noteSplashes/noteSplashes-test-${pixel ? "pixel-" : ""}colors')
    `
        : `
      assert(unspawnNotes[1].rgbShader.enabled==false)
      assert(unspawnNotes[1].noteSplashData.useRGBShader==false)
      assert(unspawnNotes[1].noteSplashData.texture=='noteSplashes/noteSplashes-test-${pixel ? "pixel-" : ""}colors')
    `
    }
    createCompatStrums(); onCountdownStarted()
    for i=1,8 do
      assert(strumLineNotes[i].texture=='noteSkins/NOTE_assets-test-colors')
      ${legacy ? "assert(strumLineNotes[i].shader==nil)" : "assert(strumLineNotes[i].useRGBShader==false and strumLineNotes[i].rgbShader.enabled==false)"}
    end
    local before=writes; onUpdatePost(0); onUpdatePost(0); assert(before==writes)
    notes[1]=makeNote(0); onSpawnNote(0,0,'',false)
    assert(notes[1].texture=='noteSkins/NOTE_assets-test-colors')
    notes[2]=makeNote(1,'Hurt Note'); onSpawnNote(1,1,'Hurt Note',false)
    assert(notes[2].texture=='')
  `,
      );
    });
test("portable Lua validates texture paths rather than embedding project code", () => {
  for (const path of [
    "x'); os.execute('bad')",
    "../escape",
    "/absolute",
    "foo\\bar",
    "",
  ]) {
    const c = portableConfig();
    c.noteTexture = path;
    assert.throws(() => buildPortable(c));
  }
});

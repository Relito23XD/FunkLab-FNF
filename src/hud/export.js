import JSZip from "jszip";
import { assetPath, shaderEntries } from "./model.js";
const num = (n) => String(Math.round(n * 1000) / 1000);
const str = (s) => JSON.stringify(s);
const luaBlock = (text) => {
  let eq = "=";
  while (text.includes("]" + eq + "]")) eq += "=";
  return "[" + eq + "[" + text + "]" + eq + "]";
};
export function generateLua(project, dimensions = {}) {
  const images = project.items.filter((i) => i.type === "image"),
    shaders = shaderEntries(project);
  const lines = [
    `-- FunkLab HUD · Psych Engine 0.7.3 / 1.0 (Lua + HScript).`,
    `-- Install the ZIP contents inside your mod. Requires shadersEnabled for GLSL.`,
    `-- Fixed 1280x720 layout: overrides downscroll/middlescroll and other HUD-position scripts.`,
    `-- onUpdate + onUpdatePost keep receptors, health icons and bars at their edited positions.`,
    `-- Active notes follow receptors; sustains keep their engine-controlled length.`,
    `local elapsed = 0`,
    `local hudReady = false`,
    `local layout = {`,
  ];
  for (const i of project.items)
    lines.push(
      `  {tag=${str(i.id)}, kind=${str(i.type)}, lane=${i.lane ?? -1}, downscroll=${!!i.downscroll}, x=${num(i.x)}, y=${num(i.y)}, w=${num(i.w)}, h=${num(i.h)}, angle=${num(i.angle)}, alpha=${num(i.alpha)}, visible=${i.visible}, motion=${str(i.motion || "none")}, amplitude=${num(i.amplitude || 0)}, speed=${num(i.speed || 0)}},`,
    );
  lines.push(
    `}`,
    `local lanes = {}`,
    `for _, item in ipairs(layout) do if item.kind == 'note' then lanes[item.lane] = item end end`,
    `local elements = {}`,
    `for _, item in ipairs(layout) do elements[item.tag] = item end`,
    `local followIcons = ${project.options?.followIcons ?? false}`,
    `local function place(item)`,
    `  local x, y, angle = item.x, item.y, item.angle`,
    `  local wave = math.sin(elapsed * item.speed) * item.amplitude`,
    `  if item.motion == 'bob' then y = y + wave end`,
    `  if item.motion == 'horizontal' then x = x + wave end`,
    `  if item.motion == 'rotate' then angle = angle + wave end`,
    `  if item.kind == 'icon' and followIcons then`,
    `    local bar = elements.healthBar`,
    `    local health = math.max(0, math.min(1, (getProperty('health') or 1) / 2))`,
    `    local dx = 4 + (bar.w - 8) * (1 - health) - bar.w / 2`,
    `    local r = bar.angle * math.pi / 180`,
    `    x = bar.x + bar.w / 2 + dx * math.cos(r) - (item.tag == 'iconP2' and item.w or 0)`,
    `    y = bar.y + bar.h / 2 + dx * math.sin(r) - item.h / 2`,
    `  end`,
    `  if item.kind == 'note' then`,
    `    local i = item.lane`,
    `    setPropertyFromGroup('strumLineNotes', i, 'x', x)`,
    `    setPropertyFromGroup('strumLineNotes', i, 'y', y)`,
    `    setPropertyFromGroup('strumLineNotes', i, 'downScroll', item.downscroll)`,
    `    setPropertyFromGroup('strumLineNotes', i, 'angle', angle)`,
    `    setPropertyFromGroup('strumLineNotes', i, 'alpha', item.visible and item.alpha or 0)`,
    `    setPropertyFromGroup('strumLineNotes', i, 'scale.x', item.w / getPropertyFromGroup('strumLineNotes', i, 'frameWidth'))`,
    `    setPropertyFromGroup('strumLineNotes', i, 'scale.y', item.h / getPropertyFromGroup('strumLineNotes', i, 'frameHeight'))`,
    `    updateHitboxFromGroup('strumLineNotes', i)`,
    `  else`,
    `    setProperty(item.tag .. '.x', x)`,
    `    setProperty(item.tag .. '.y', y)`,
    `    setProperty(item.tag .. '.angle', angle)`,
    `    setProperty(item.tag .. '.alpha', item.alpha)`,
    `    setProperty(item.tag .. '.visible', item.visible)`,
    `    if item.kind ~= 'text' and item.kind ~= 'bar' then`,
    `      setProperty(item.tag .. '.scale.x', item.w / getProperty(item.tag .. '.frameWidth'))`,
    `      setProperty(item.tag .. '.scale.y', item.h / getProperty(item.tag .. '.frameHeight'))`,
    `      updateHitbox(item.tag)`,
    `    elseif item.kind == 'text' then`,
    `      setProperty(item.tag .. '.fieldWidth', item.w)`,
    `      setTextSize(item.tag, math.max(8, math.floor(item.h * 0.8)))`,
    `    end`,
    `  end`,
    `end`,
    `local function applyLayout()`,
    `  if not hudReady then return end`,
    `  for _, item in ipairs(layout) do place(item) end`,
    `end`,
    `local userScripts = {}`,
    `local function installUserLua(source, item)`,
    `  local env = {element=item or {}, elements=elements, target=item and item.tag or 'camHUD', lane=item and item.lane or -1}`,
    `  setmetatable(env, {__index=_G})`,
    `  local fn, err`,
    `  if loadstring then fn, err = loadstring(source, env.target); if fn then setfenv(fn, env) end`,
    `  else fn, err = load(source, env.target, 't', env) end`,
    `  if not fn then debugPrint('HUD Lua: ' .. tostring(err)); return end`,
    `  local ok, result = pcall(fn)`,
    `  if not ok then debugPrint('HUD Lua: ' .. tostring(result)); return end`,
    `  table.insert(userScripts, env)`,
    `end`,
    `local function emitUser(event, ...)`,
    `  for _, env in ipairs(userScripts) do`,
    `    local fn = rawget(env, event)`,
    `    if type(fn) == 'function' then`,
    `      local ok, err = pcall(fn, ...)`,
    `      if not ok then debugPrint('HUD Lua ' .. env.target .. ': ' .. tostring(err)); env[event] = nil end`,
    `    end`,
    `  end`,
    `end`,
    `function onCreatePost()`,
  );
  // Psych 0.7+ bars are groups, not textures: resize their three child sprites once.
  lines.push(`  runHaxeCode([[`);
  for (const bar of project.items.filter((i) => i.type === "bar")) {
    const w = Math.max(9, Math.round(bar.w)),
      h = Math.max(9, Math.round(bar.h)),
      target = `game.${bar.id}`;
    lines.push(
      `    ${target}.bg.makeGraphic(${w}, ${h}, 0xFF101114);`,
      `    ${target}.leftBar.makeGraphic(${w}, ${h}, 0xFFFFFFFF);`,
      `    ${target}.rightBar.makeGraphic(${w}, ${h}, 0xFFFFFFFF);`,
      `    ${target}.barOffset.set(4, 4);`,
      `    ${target}.barWidth = ${w - 8};`,
      `    ${target}.barHeight = ${h - 8};`,
      `    ${target}.regenerateClips();`,
    );
  }
  lines.push(`  ]])`);
  for (const i of images) {
    lines.push(
      `  makeLuaSprite(${str(i.id)}, ${str(assetPath(i))}, ${num(i.x)}, ${num(i.y)})`,
    );
    if (i.frames > 1) {
      const d = dimensions[i.id] || {
        width: i.columns * 100,
        height: i.rows * 100,
      };
      lines.push(
        `  loadGraphic(${str(i.id)}, ${str(assetPath(i))}, ${Math.floor(d.width / i.columns)}, ${Math.floor(d.height / i.rows)})`,
        `  addAnimation(${str(i.id)}, 'idle', {${Array.from({ length: i.frames }, (_, n) => n).join(",")}}, ${i.fps}, true)`,
        `  playAnim(${str(i.id)}, 'idle', true)`,
      );
    }
    lines.push(
      `  setObjectCamera(${str(i.id)}, 'hud')`,
      `  addLuaSprite(${str(i.id)}, true)`,
    );
  }
  // Keep native receptors in their logical groups, but allow real interleaving of UI/image layers.
  lines.push(`  runHaxeCode([[`);
  for (const i of project.items.filter(
    (i) => i.type === "image" && i.plane === "back",
  ))
    lines.push(
      `    var back = game.getLuaObject(${str(i.id)}); game.remove(back, true); game.insert(game.members.indexOf(game.noteGroup), back);`,
    );
  for (const i of project.items.filter(
    (i) => i.type !== "note" && !(i.type === "image" && i.plane === "back"),
  )) {
    const object =
      i.type === "image" ? `game.getLuaObject(${str(i.id)})` : `game.${i.id}`;
    if (i.type === "image") lines.push(`    game.remove(${object}, true);`);
    lines.push(
      `    game.uiGroup.remove(${object}, true); game.uiGroup.add(${object});`,
    );
  }
  lines.push(`  ]])`);
  lines.push(
    `  setProperty('updateTime', ${project.items.some((i) => ["timeBar", "timeTxt"].includes(i.id) && i.visible)})`,
  );
  if (shaders.length) {
    lines.push(`  if shadersEnabled then`);
    for (const shader of shaders)
      lines.push(`    initLuaShader(${str(shader.name)})`);
    lines.push(
      `    addHaxeLibrary('ShaderFilter', 'openfl.filters')`,
      `    runHaxeCode([[`,
      `      var instances = [];`,
    );
    for (const s of shaders) {
      lines.push(
        `      var ${s.name} = game.createRuntimeShader(${str(s.name)});`,
        ...(/uniform\s+float\s+iTime\b/.test(s.code)
          ? [`      instances.push(${s.name});`]
          : []),
      );
      if (s.target === "hud")
        lines.push(
          `      var filters = game.camHUD.filters == null ? [] : game.camHUD.filters.copy();`,
          `      filters.push(new ShaderFilter(${s.name}));`,
          `      game.camHUD.setFilters(filters);`,
        );
      else if (s.target === "notes") {
        for (const i of project.items.filter(
          (i) => i.type === "note" && !i.shader.trim(),
        ))
          lines.push(
            `      game.strumLineNotes.members[${i.lane}].shader = ${s.name};`,
          );
      } else {
        const item = project.items.find((i) => i.id === s.target);
        lines.push(
          item.type === "note"
            ? `      game.strumLineNotes.members[${item.lane}].shader = ${s.name};`
            : item.type === "bar"
              ? `      game.${item.id}.bg.shader = ${s.name}; game.${item.id}.leftBar.shader = ${s.name}; game.${item.id}.rightBar.shader = ${s.name};`
              : item.type === "image"
                ? `      game.getLuaObject(${str(item.id)}).shader = ${s.name};`
                : `      game.${item.id}.shader = ${s.name};`,
        );
      }
    }
    lines.push(
      `      game.variables.set('flHudShaderInstances', instances);`,
      `    ]])`,
      `  end`,
    );
  }
  lines.push(`  hudReady = true`, `  applyLayout()`);
  if (project.hudLua?.trim())
    lines.push(`  installUserLua(${luaBlock(project.hudLua)}, nil)`);
  for (const item of project.items)
    if (item.lua?.trim())
      lines.push(
        `  installUserLua(${luaBlock(item.lua)}, elements[${str(item.id)}])`,
      );
  lines.push(
    `  emitUser('onCreatePost')`,
    `end`,
    `function onUpdate(dt)`,
    `  elapsed = elapsed + dt`,
    `  emitUser('onUpdate', dt)`,
    `  applyLayout()`,
    `end`,
    `function onUpdatePost(dt)`,
    `  applyLayout()`,
    `  emitUser('onUpdatePost', dt)`,
  );
  if (shaders.length)
    lines.push(
      `  if shadersEnabled and hudReady then`,
      `    runHaxeCode([[`,
      `      var instances = game.variables.get('flHudShaderInstances');`,
      `      if (instances != null) for (s in instances) s.setFloat('iTime', ]] .. elapsed .. [[);`,
      `    ]])`,
      `  end`,
    );
  lines.push(
    `end`,
    `function onSpawnNote(id, direction, noteType, isSustainNote)`,
    `  if not hudReady then return end`,
    `  local lane = direction + (getPropertyFromGroup('notes', id, 'mustPress') and 4 or 0)`,
    `  local item = lanes[lane]`,
    `  setPropertyFromGroup('notes', id, 'scale.x', item.w / getPropertyFromGroup('notes', id, 'frameWidth'))`,
    `  if isSustainNote then setPropertyFromGroup('notes', id, 'flipY', item.downscroll) end`,
    `  if not isSustainNote then`,
    `    setPropertyFromGroup('notes', id, 'scale.y', item.h / getPropertyFromGroup('notes', id, 'frameHeight'))`,
    `  end`,
    `  updateHitboxFromGroup('notes', id)`,
  );
  const laneShaders = project.items
    .filter((i) => i.type === "note")
    .sort((a, b) => a.lane - b.lane)
    .map((i) =>
      i.shader.trim()
        ? `flhud_${i.id}`
        : project.notesShader.trim()
          ? "flhud_notes"
          : "",
    );
  if (laneShaders.some(Boolean))
    lines.push(
      `  if shadersEnabled then`,
      `    local names = {${laneShaders.map(str).join(",")}}`,
      `    local shader = names[lane + 1]`,
      `    if shader ~= '' then`,
      `      runHaxeCode('game.notes.members[' .. id .. '].shader = game.strumLineNotes.members[' .. lane .. '].shader;')`,
      `    end`,
      `  end`,
    );
  lines.push(
    `  emitUser('onSpawnNote', id, direction, noteType, isSustainNote)`,
    `end`,
  );
  for (const event of [
    "onBeatHit",
    "onStepHit",
    "onSongStart",
    "onSongEnd",
    "onDestroy",
    "onEvent",
    "goodNoteHit",
    "opponentNoteHit",
    "noteMiss",
  ])
    lines.push(`function ${event}(...) emitUser('${event}', ...) end`);
  lines.push("");
  return lines.join("\n");
}
export async function loadImage(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}
export async function buildZip(project) {
  const zip = new JSZip(),
    dimensions = {};
  for (const i of project.items.filter((i) => i.type === "image")) {
    const image = await loadImage(i.src);
    dimensions[i.id] = {
      width: image.naturalWidth,
      height: image.naturalHeight,
    };
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d").drawImage(image, 0, 0);
    zip.file(
      `images/${assetPath(i)}.png`,
      canvas.toDataURL("image/png").split(",")[1],
      { base64: true },
    );
  }
  for (const shader of shaderEntries(project))
    zip.file(`shaders/${shader.name}.frag`, shader.code);
  zip.file("scripts/funklab-hud.lua", generateLua(project, dimensions));
  zip.file("funklab-hud.funklab", window.FunkLabProject.encode("hud", project));
  zip.file(
    "LEEME.txt",
    `FunkLab HUD\nDestino: Psych Engine 0.7.3 / 1.0 con Lua y HScript. No es compatible directamente con el juego vanilla (V-Slice/Funkin usa otro sistema).\nCopia scripts/, images/ y shaders/ a la raíz de tu mod. No ejecutes dos copias del script.\nActiva shaders en las opciones. Los .frag deben usar sintaxis OpenFL (#pragma header). Uniform animado: iTime.\nLa cámara HUD también filtra notas e imágenes: el efecto global se compone con los efectos individuales.\nEl diseño fijo 1280x720 sustituye downscroll/middlescroll. Los iconos se mantienen en su posición y ya no siguen el porcentaje de vida.\nLas notas generadas siguen a su receptor; el motor controla el desplazamiento y la longitud de sustains. Otros scripts que cambien el HUD pueden entrar en conflicto.\nAnimación: PNG en cuadrícula uniforme, frames consecutivos desde 0. Movimiento sinusoidal sobre la posición base. GIF/WebP animado no conserva animación al exportar: utiliza una hoja PNG.\nPrevisualización orientativa, sin chart ni motor FNF: colores y tamaños de iconos/textos pueden variar con tu skin. Los shaders se prueban con WebGL; extensiones específicas del motor pueden requerir ajustes.\nNo se ha ejecutado este ZIP dentro de Psych Engine: prueba el mod antes de distribuirlo.\n`,
  );
  return zip.generateAsync({ type: "blob" });
}

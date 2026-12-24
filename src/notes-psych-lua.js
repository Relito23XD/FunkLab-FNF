/* RGB export and baked-color compatibility export for Psych-family Lua engines.
   Reference implementations checked: ShadowMario/FNF-PsychEngine 0.7.3, 1.0.4
   source/objects/{Note,StrumNote,NoteSplash}.hx and shaders/RGBPalette.hx.
   Classic script deliberately supports source and dist opened through file://. */
(() => {
  function palette(value) {
    if (
      !Array.isArray(value) ||
      value.length !== 4 ||
      value.some(
        (row) =>
          !Array.isArray(row) ||
          row.length !== 3 ||
          row.some((c) => !/^#[0-9a-f]{6}$/i.test(c)),
      )
    ) {
      throw Error("Paleta RGB no válida.");
    }
    // Explicit opaque ARGB, as used by FlxColor. Never interpolate project text.
    return (
      "{\n" +
      value
        .map(
          (row) =>
            "    {" +
            row.map((c) => "0xFF" + c.slice(1).toUpperCase()).join(", ") +
            "}",
        )
        .join(",\n") +
      "\n}"
    );
  }
  function modes(value) {
    if (
      !Array.isArray(value) ||
      value.length !== 4 ||
      value.some(
        (row) =>
          !Array.isArray(row) ||
          row.length !== 5 ||
          row.some((v) => typeof v !== "boolean"),
      )
    ) {
      throw Error("Modos RGB no válidos.");
    }
    return (
      "{\n" +
      value.map((row) => "    {" + row.join(", ") + "}").join(",\n") +
      "\n}"
    );
  }
  const reflection = `local warned = false
local function safeCall(fn, ...)
    if type(fn) ~= 'function' then return nil end
    local ok, value = pcall(fn, ...)
    if ok then return value end
    return nil
end
local function safeGroup(group, index, path)
    return safeCall(getPropertyFromGroup, group, index, path)
end
local function count(group)
    local value = safeCall(getProperty, group .. '.length')
    return type(value) == 'number' and math.max(0, value) or 0
end
local function warn(message)
    if not warned then safeCall(debugPrint, 'FunkLab RGB: ' .. message); warned = true end
end
local function reflectionAvailable()
    return type(getProperty) == 'function' and type(getPropertyFromGroup) == 'function'
        and type(setPropertyFromGroup) == 'function'
end
local function findPlayState()
    -- Class packages changed between Psych 0.6.x and newer Psych/P-Slice.
    for _, class in ipairs({'states.PlayState', 'PlayState'}) do
        local pixel = safeCall(getPropertyFromClass, class, 'isPixelStage')
        if type(pixel) == 'boolean' then return class, pixel end
    end
    return nil, false
end
`;
  function build(config) {
    if (
      typeof config.splashRGB !== "boolean" ||
      typeof config.pixelSplashRGB !== "boolean"
    )
      throw Error("Modo de splash no válido.");
    return `-- FunkLab: RGB automatico para Psych Engine, P-Slice y forks con la misma API.
-- Detecta las propiedades disponibles, NO el nombre/numero de version del motor.
-- Instala en mods/TU_MOD/data/NOMBRE-CANCION/ junto al chart (o scripts/ para todo).
-- No instales dos copias ni lo combines con el Lua del ZIP compatible.
-- Shaders activos y Disable Note RGB DESACTIVADO en el Chart Editor.
-- Si no hay API RGB o quieres evitar shaders, exporta ZIP compatible (PNG + Lua).
-- Otros motores sin Lua necesitan instalar/adaptar las imagenes manualmente.
-- Solo tipos de nota vacios/normales; nunca cambia preferencias globales.
-- Paletas normal/pixel y canales principal (R), luz (G), sombra (B).
-- Orden de carriles: izquierda, abajo, arriba, derecha.
-- Notas y splashes comparten paleta, como en FunkLab.
-- RGB necesita imagenes en canales R/G/B; Normal conserva los colores del PNG.
-- El Lua RGB no contiene imagenes. Instala una skin RGB compatible tambien.

${reflection}
local normalPalette = ${palette(config.palette)}
local pixelPalette = ${palette(config.pixelPalette)}
-- Por carril: pulsada, acierto, nota, cuerpo de sustain, final de sustain.
local normalModes = ${modes(config.noteModes)}
local pixelModes = ${modes(config.pixelNoteModes)}
local normalSplashRGB = ${config.splashRGB}
local pixelSplashRGB = ${config.pixelSplashRGB}

local enabled = false
local colors, rgbModes, splashRGB
local strumStates = {}

local function colorShader(group, index, row)
    setPropertyFromGroup(group, index, 'rgbShader.r', row[1])
    setPropertyFromGroup(group, index, 'rgbShader.g', row[2])
    setPropertyFromGroup(group, index, 'rgbShader.b', row[3])
end

local function applyNote(group, index)
    local noteType = getPropertyFromGroup(group, index, 'noteType')
    if noteType ~= nil and noteType ~= '' then return end -- Keep Hurt/custom notes intact.
    local data = getPropertyFromGroup(group, index, 'noteData')
    if type(data) ~= 'number' or data < 0 then return end
    local lane = data % 4 + 1
    local part = 3
    if getPropertyFromGroup(group, index, 'isSustainNote') then
        local anim = getPropertyFromGroup(group, index, 'animation.curAnim.name') or ''
        part = string.sub(anim, -7) == 'holdend' and 5 or 4
    end
    if rgbModes[lane][part] then colorShader(group, index, colors[lane]) end
    setPropertyFromGroup(group, index, 'rgbShader.enabled', rgbModes[lane][part])
    -- These values are consumed BEFORE the splash is drawn, including recycled splashes.
    -- They do not require a per-frame scan of the note/splash groups.
    if type(safeGroup(group, index, 'noteSplashData.useRGBShader')) ~= 'boolean' then
        warn('La API de splashes difiere. Usa ZIP compatible para conservar sus colores.')
        return
    end
    setPropertyFromGroup(group, index, 'noteSplashData.useGlobalShader', false)
    setPropertyFromGroup(group, index, 'noteSplashData.useRGBShader', splashRGB)
    if splashRGB then
        setPropertyFromGroup(group, index, 'noteSplashData.r', colors[lane][1])
        setPropertyFromGroup(group, index, 'noteSplashData.g', colors[lane][2])
        setPropertyFromGroup(group, index, 'noteSplashData.b', colors[lane][3])
    end
end

local function prepareStrums()
    strumStates = {}
    for i = 0, count('strumLineNotes') - 1 do
        local data = getPropertyFromGroup('strumLineNotes', i, 'noteData')
        if type(data) == 'number' and data >= 0 then
            colorShader('strumLineNotes', i, colors[data % 4 + 1])
            -- Assigning colors can clone/attach the shader; keep static arrows uncolored.
            setPropertyFromGroup('strumLineNotes', i, 'rgbShader.enabled', false)
        end
    end
end

local initialized = false
local stopped = false
local function initialize()
    if initialized or stopped then return enabled end
    if not reflectionAvailable() then
        warn('Este motor no expone la API Lua de Psych. Instala/adapta los PNG manualmente.')
        stopped = true
        return false
    end
    -- Empty charts/cutscenes may not have notes or receptors until countdown.
    local found = false
    for _, group in ipairs({'unspawnNotes', 'notes', 'strumLineNotes'}) do
        if count(group) > 0 then
            found = true
            if type(safeGroup(group, 0, 'rgbShader.enabled')) ~= 'boolean' then
                warn('Sin API RGB. Usa ZIP compatible (PNG + Lua) para Psych antiguo/forks HSV.')
                stopped = true
                return false
            end
            break
        end
    end
    if not found then return false end
    local stateClass, pixel = findPlayState()
    if stateClass == nil then
        warn('No se pudo detectar PlayState. Usa ZIP compatible y revisa la guia de tu motor.')
        stopped = true
        return false
    end
    if safeCall(getPropertyFromClass, stateClass, 'SONG.disableNoteRGB') == true then
        warn('Desactiva Disable Note RGB, o usa ZIP compatible (PNG + Lua).')
        stopped = true
        return false
    end
    if pixel then
        colors, rgbModes, splashRGB = pixelPalette, pixelModes, pixelSplashRGB
    else
        colors, rgbModes, splashRGB = normalPalette, normalModes, normalSplashRGB
    end
    initialized = true
    enabled = true
    for i = 0, count('unspawnNotes') - 1 do applyNote('unspawnNotes', i) end
    for i = 0, count('notes') - 1 do applyNote('notes', i) end
    prepareStrums()
    return true
end

function onCreatePost()
    initialize()
end

function onCountdownStarted()
    -- Receptors may be created AFTER onCreatePost (including cutscenes).
    if initialize() then prepareStrums() end
end

function onSpawnNote(id, direction, noteType, isSustainNote)
    if initialize() then applyNote('notes', id) end
end

function onUpdatePost(elapsed)
    if not initialize() then return end
    -- Only the eight receptors; writes occur on animation changes, not every frame.
    -- Never tint the static arrow; Normal press/confirm pieces keep their own PNG.
    for i = 0, count('strumLineNotes') - 1 do
        local anim = getPropertyFromGroup('strumLineNotes', i, 'animation.curAnim.name') or 'static'
        if strumStates[i] ~= anim then
            local data = getPropertyFromGroup('strumLineNotes', i, 'noteData')
            if type(data) == 'number' and data >= 0 then
                local lane = data % 4 + 1
                local useRGB = false
                if anim == 'pressed' then useRGB = rgbModes[lane][1] end
                if anim == 'confirm' then useRGB = rgbModes[lane][2] end
                setPropertyFromGroup('strumLineNotes', i, 'useRGBShader', useRGB)
                setPropertyFromGroup('strumLineNotes', i, 'rgbShader.enabled', useRGB)
            end
            strumStates[i] = anim
        end
    end
end
`;
  }
  function texturePath(value) {
    if (
      typeof value !== "string" ||
      value.length > 180 ||
      !/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/i.test(value)
    ) {
      throw Error("Ruta de textura no válida.");
    }
    return "'" + value + "'";
  }
  function buildPortable(config) {
    const note = texturePath(config.noteTexture),
      splash = texturePath(config.splashTexture),
      pixelSplash = texturePath(config.pixelSplashTexture);
    return `-- FunkLab: COLORES EN PNG + cargador Lua compatible con la familia Psych.
-- Psych 0.6.x (HSV), Psych RGB, P-Slice y forks que conservan su API de texturas.
-- NECESITA las imagenes del ZIP compatible: el Lua solo NO contiene esos PNG.
-- Copia images/ a mods/TU_MOD/ y este Lua junto al chart en data/NOMBRE-CANCION/.
-- Para todo el mod usa scripts/. No dupliques el Lua ni lo combines con el RGB nativo.
-- No requiere shaders ni cambia ClientPrefs; anula el tinte solo en estos sprites.
-- No cambia tipos de nota especiales. Otros motores sin Lua: instalacion manual.
-- Conserva exactamente Principal/Luz/Sombra porque ya estan calculados en los PNG.
-- Paletas originales, incluidas para identificar los colores horneados:
local savedNormalPalette = ${palette(config.palette)}
local savedPixelPalette = ${palette(config.pixelPalette)}
local noteTexture = ${note}
local normalSplashTexture = ${splash}
local pixelSplashTexture = ${pixelSplash}
${reflection}
local initialized, stopped = false, false
local splashTexture
local preparedCount = -1

local function removeTint(group, index, strum)
    if type(safeGroup(group, index, 'rgbShader.enabled')) == 'boolean' then
        if strum then setPropertyFromGroup(group, index, 'useRGBShader', false) end
        setPropertyFromGroup(group, index, 'rgbShader.enabled', false)
    elseif type(safeGroup(group, index, 'colorSwap.hue')) == 'number' then
        -- Legacy playAnim writes HSV uniforms again; detach the shader instead.
        -- Its uniform updates cannot recolor a sprite with no attached shader.
        setPropertyFromGroup(group, index, 'shader', nil)
    else
        warn('API de color desconocida. Instala/adapta los PNG manualmente para este motor.')
        return false
    end
    return true
end
local function applyNote(group, index)
    local kind = safeGroup(group, index, 'noteType')
    if kind ~= nil and kind ~= '' then return end
    local data = safeGroup(group, index, 'noteData')
    if type(data) ~= 'number' or data < 0 then return end
    if type(safeGroup(group, index, 'texture')) ~= 'string' then return end
    -- The setter retains current animation and sustain length in the checked engines.
    setPropertyFromGroup(group, index, 'texture', noteTexture)
    removeTint(group, index, false)
    if type(safeGroup(group, index, 'noteSplashData.useRGBShader')) == 'boolean' then
        setPropertyFromGroup(group, index, 'noteSplashData.texture', splashTexture)
        setPropertyFromGroup(group, index, 'noteSplashData.useRGBShader', false)
    elseif type(safeGroup(group, index, 'noteSplashHue')) == 'number' then
        setPropertyFromGroup(group, index, 'noteSplashTexture', splashTexture)
        setPropertyFromGroup(group, index, 'noteSplashHue', 0)
        setPropertyFromGroup(group, index, 'noteSplashSat', 0)
        setPropertyFromGroup(group, index, 'noteSplashBrt', 0)
    else
        warn('API de splashes desconocida. Revisa la instalacion manual de su PNG/XML.')
    end
end
local function prepareStrums()
    preparedCount = count('strumLineNotes')
    for i = 0, preparedCount - 1 do
        if type(safeGroup('strumLineNotes', i, 'texture')) == 'string' then
            setPropertyFromGroup('strumLineNotes', i, 'texture', noteTexture)
            removeTint('strumLineNotes', i, true)
        end
    end
end
local function initialize()
    if stopped then return false end
    if initialized then return true end
    if not reflectionAvailable() then
        warn('Sin API Lua de Psych. Instala/adapta las imagenes manualmente para tu motor.')
        stopped = true
        return false
    end
    local stateClass, pixel = findPlayState()
    if stateClass == nil then
        warn('PlayState no reconocido. Instala/adapta los PNG manualmente para este motor.')
        stopped = true
        return false
    end
    splashTexture = pixel and pixelSplashTexture or normalSplashTexture
    initialized = true
    for i = 0, count('unspawnNotes') - 1 do applyNote('unspawnNotes', i) end
    for i = 0, count('notes') - 1 do applyNote('notes', i) end
    prepareStrums()
    return true
end
function onCreatePost() initialize() end
function onCountdownStarted()
    if initialize() then prepareStrums() end
end
function onSpawnNote(id, direction, noteType, isSustainNote)
    if initialize() then applyNote('notes', id) end
end
function onUpdatePost(elapsed)
    -- No per-frame traversal of notes or splashes, even on old engines.
    if initialize() and preparedCount ~= count('strumLineNotes') then prepareStrums() end
end
`;
  }
  window.FunkLabNotesPsychLua = { build, buildPortable };
})();

/* Color-only export for Psych Engine's RGBPalette / noteSplashData API.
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
  function build(config) {
    if (
      typeof config.splashRGB !== "boolean" ||
      typeof config.pixelSplashRGB !== "boolean"
    )
      throw Error("Modo de splash no válido.");
    return `-- FunkLab: colores RGB para Psych Engine 0.7.3 / 1.x.
-- Instala este archivo en mods/TU_MOD/data/NOMBRE-CANCION/ (junto al chart).
-- No lo instales a la vez en data/ y scripts/: se ejecutaria dos veces.
-- Para todas las canciones, puedes usar mods/TU_MOD/scripts/ en su lugar.
-- Deja "Disable Note RGB" DESACTIVADO en el Chart Editor; activa los shaders.
-- No cambia tus preferencias globales, texturas, tipos de nota ni callbacks ajenos.
-- Solo aplica a notas de tipo vacio/normal y a los receptores de ambos lados.
-- Las paletas normal y pixel se eligen automaticamente segun el escenario.
-- Canales por carril: principal (R), luz (G), sombra (B). Orden: izq/abajo/arriba/der.
-- Notas y splashes comparten paleta, igual que en FunkLab.
-- Normal conserva el PNG; RGB necesita una textura preparada en canales R/G/B.
-- Si el splash esta horneado (Normal o fotograma sustituido), no se vuelve a tenir.
-- Este Lua guarda colores, NO imagenes: instala tambien tu skin si la cambiaste.
-- Psych 0.6.x usa HSV, no esta interfaz RGB: este script no lo admite.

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
    for i = 0, getProperty('strumLineNotes.length') - 1 do
        local data = getPropertyFromGroup('strumLineNotes', i, 'noteData')
        if type(data) == 'number' and data >= 0 then
            colorShader('strumLineNotes', i, colors[data % 4 + 1])
            -- Assigning colors can clone/attach the shader; keep static arrows uncolored.
            setPropertyFromGroup('strumLineNotes', i, 'rgbShader.enabled', false)
        end
    end
end

function onCreatePost()
    local v = tostring(version or '')
    local major = tonumber(string.match(v, '^(%d+)')) or 0
    if major < 1 and not string.match(v, '^0%.7%.3') then
        debugPrint('FunkLab RGB: requiere Psych Engine 0.7.3 o 1.x (no 0.6.x/HSV).')
        close(true)
        return
    end
    if getPropertyFromClass('states.PlayState', 'SONG.disableNoteRGB') then
        debugPrint('FunkLab RGB: desactiva Disable Note RGB en el Chart Editor.')
        close(true)
        return
    end
    local pixel = getPropertyFromClass('states.PlayState', 'isPixelStage')
    if pixel then
        colors, rgbModes, splashRGB = pixelPalette, pixelModes, pixelSplashRGB
    else
        colors, rgbModes, splashRGB = normalPalette, normalModes, normalSplashRGB
    end
    enabled = true
    for i = 0, getProperty('unspawnNotes.length') - 1 do applyNote('unspawnNotes', i) end
    for i = 0, getProperty('notes.length') - 1 do applyNote('notes', i) end
    prepareStrums()
end

function onCountdownStarted()
    -- Receptors may be created AFTER onCreatePost (including cutscenes).
    if enabled then prepareStrums() end
end

function onSpawnNote(id, direction, noteType, isSustainNote)
    if enabled then applyNote('notes', id) end
end

function onUpdatePost(elapsed)
    if not enabled then return end
    -- Only the eight receptors; writes occur on animation changes, not every frame.
    -- Never tint the static arrow; Normal press/confirm pieces keep their own PNG.
    for i = 0, getProperty('strumLineNotes.length') - 1 do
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
  window.FunkLabNotesPsychLua = { build };
})();

export const WIDTH = 1280,
  HEIGHT = 720;
export const directions = ["left", "down", "up", "right"];
export const defaultShader = `#pragma header
uniform float iTime;
void main() {
    vec4 color = flixel_texture2D(bitmap, openfl_TextureCoordv);
    color.rgb *= 0.8 + 0.2 * sin(iTime * 2.0);
    gl_FragColor = color;
}`;
export function createProject() {
  return {
    format: "funklab-hud",
    version: 1,
    name: "mi-hud",
    hudShader: "",
    hudLua: "",
    options: {
      downscroll: false,
      middlescroll: false,
      hideOpponent: false,
      followIcons: true,
      previewPattern: "sequence",
      previewSpeed: 360,
    },
    notesShader: "",
    items: [
      ...Array.from({ length: 8 }, (_, i) => ({
        id: `note${i}`,
        type: "note",
        name: `${i < 4 ? "Oponente" : "BF"} · ${["Izquierda", "Abajo", "Arriba", "Derecha"][i % 4]}`,
        lane: i,
        downscroll: false,
        x: 42 + (i % 4) * 112 + (i < 4 ? 0 : 640),
        y: 50,
        w: 112,
        h: 112,
        angle: 0,
        alpha: 1,
        visible: true,
        shader: "",
        lua: "",
      })),
      {
        id: "healthBar",
        type: "bar",
        name: "Barra de vida",
        x: 340,
        y: 640,
        w: 600,
        h: 20,
        angle: 0,
        alpha: 1,
        visible: true,
        shader: "",
        lua: "",
      },
      {
        id: "iconP2",
        type: "icon",
        name: "Icono oponente",
        x: 490,
        y: 565,
        w: 150,
        h: 150,
        angle: 0,
        alpha: 1,
        visible: true,
        shader: "",
        lua: "",
      },
      {
        id: "iconP1",
        type: "icon",
        name: "Icono BF",
        x: 640,
        y: 565,
        w: 150,
        h: 150,
        angle: 0,
        alpha: 1,
        visible: true,
        shader: "",
        lua: "",
      },
      {
        id: "scoreTxt",
        type: "text",
        name: "Puntuación",
        x: 340,
        y: 682,
        w: 600,
        h: 28,
        angle: 0,
        alpha: 1,
        visible: true,
        shader: "",
        lua: "",
      },
      {
        id: "timeBar",
        type: "bar",
        name: "Barra de tiempo",
        x: 440,
        y: 18,
        w: 400,
        h: 12,
        angle: 0,
        alpha: 1,
        visible: true,
        shader: "",
        lua: "",
      },
      {
        id: "timeTxt",
        type: "text",
        name: "Tiempo",
        x: 540,
        y: 30,
        w: 200,
        h: 24,
        angle: 0,
        alpha: 1,
        visible: true,
        shader: "",
        lua: "",
      },
    ],
  };
}
export function imageItem(id, name, src, w, h) {
  return {
    id,
    type: "image",
    name,
    src,
    x: 480,
    y: 260,
    w: Math.min(w, 400),
    h: (Math.min(w, 400) * h) / w,
    angle: 0,
    alpha: 1,
    visible: true,
    shader: "",
    lua: "",
    plane: "front",
    columns: 1,
    rows: 1,
    frames: 1,
    fps: 24,
    motion: "none",
    amplitude: 20,
    speed: 1,
  };
}
export function validateProject(data) {
  if (
    data?.format !== "funklab-hud" ||
    data.version !== 1 ||
    !Array.isArray(data.items) ||
    data.items.length > 150
  )
    throw Error("No es un proyecto HUD v1 válido (máximo 150 elementos).");
  data = structuredClone(data);
  data.options = {
    ...createProject().options,
    followIcons: false,
    ...data.options,
  };
  data.hudLua ??= "";
  if (
    ["downscroll", "middlescroll", "hideOpponent", "followIcons"].some(
      (k) => typeof data.options[k] !== "boolean",
    ) ||
    !["sequence", "random"].includes(data.options.previewPattern) ||
    !Number.isFinite(data.options.previewSpeed) ||
    data.options.previewSpeed < 100 ||
    data.options.previewSpeed > 1500 ||
    typeof data.hudLua !== "string" ||
    data.hudLua.length > 100000
  )
    throw Error("Opciones o Lua de HUD inválidos.");
  const base = createProject(),
    ids = new Set();
  for (const item of data.items) {
    if (!item || typeof item.id !== "string" || ids.has(item.id))
      throw Error("Identificadores inválidos o repetidos.");
    ids.add(item.id);
    const original = base.items.find((i) => i.id === item.id);
    if (
      original
        ? item.type !== original.type || item.lane !== original.lane
        : item.type !== "image" || !/^img_[a-zA-Z0-9_]+$/.test(item.id)
    )
      throw Error("Elemento HUD desconocido.");
    item.lua ??= "";
    if (typeof item.lua !== "string" || item.lua.length > 100000)
      throw Error("Lua de elemento no válido.");
    if (original)
      for (const key of Object.keys(item))
        if (!Object.hasOwn(original, key)) delete item[key];
    for (const key of ["x", "y", "w", "h", "angle", "alpha"])
      if (!Number.isFinite(item[key]) || Math.abs(item[key]) > 20000)
        throw Error("Geometría no válida.");
    if (
      item.w < (item.type === "bar" ? 9 : 1) ||
      item.h < (item.type === "bar" ? 9 : 1) ||
      item.w > 4096 ||
      item.h > 4096 ||
      item.alpha < 0 ||
      item.alpha > 1 ||
      typeof item.visible !== "boolean" ||
      typeof item.name !== "string" ||
      item.name.length > 200 ||
      typeof item.shader !== "string" ||
      item.shader.length > 100000
    )
      throw Error("Propiedades no válidas.");
    if (item.type === "note") {
      item.downscroll ??= false;
      if (typeof item.downscroll !== "boolean")
        throw Error("Dirección de notas no válida.");
    }
    if (item.type === "image") {
      item.plane ??= "front";
      if (!["front", "back"].includes(item.plane))
        throw Error("Plano de imagen no válido.");
      if (
        typeof item.src !== "string" ||
        !/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(
          item.src,
        ) ||
        item.src.length > 28000000
      )
        throw Error("Imagen no válida.");
      for (const key of ["columns", "rows", "frames", "fps"])
        if (!Number.isInteger(item[key]) || item[key] < 1 || item[key] > 512)
          throw Error("Animación no válida.");
      if (
        item.frames > item.columns * item.rows ||
        !["none", "bob", "horizontal", "rotate"].includes(item.motion) ||
        !Number.isFinite(item.amplitude) ||
        Math.abs(item.amplitude) > 2000 ||
        !Number.isFinite(item.speed) ||
        item.speed < 0 ||
        item.speed > 20
      )
        throw Error("Movimiento no válido.");
    }
  }
  if (base.items.some((i) => !ids.has(i.id)))
    throw Error("Faltan elementos base del HUD.");
  if (
    typeof data.name !== "string" ||
    data.name.length > 100 ||
    typeof data.hudShader !== "string" ||
    typeof data.notesShader !== "string" ||
    data.hudShader.length > 100000 ||
    data.notesShader.length > 100000
  )
    throw Error("Proyecto no válido.");
  if (data.items.reduce((n, i) => n + (i.src?.length || 0), 0) > 35000000)
    throw Error("Máximo 35 MB de imágenes codificadas por proyecto.");
  return data;
}
export function positionAt(item, time) {
  const amount = Math.sin(time * item.speed) * item.amplitude;
  return {
    x: item.x + (item.motion === "horizontal" ? amount : 0),
    y: item.y + (item.motion === "bob" ? amount : 0),
    angle: item.angle + (item.motion === "rotate" ? amount : 0),
  };
}
export function shaderEntries(project) {
  const result = [];
  if (project.hudShader.trim())
    result.push({
      name: "flhud_camera",
      code: project.hudShader,
      target: "hud",
    });
  if (project.notesShader.trim())
    result.push({
      name: "flhud_notes",
      code: project.notesShader,
      target: "notes",
    });
  for (const item of project.items)
    if (item.shader.trim())
      result.push({
        name: `flhud_${item.id}`,
        code: item.shader,
        target: item.id,
      });
  return result;
}
export function assetPath(item) {
  return `funklabHud/${item.id}`;
}

export function applyPreset(project) {
  const { downscroll, middlescroll, hideOpponent } = project.options;
  for (const i of project.items.filter((i) => i.type === "note")) {
    i.x =
      i.lane < 4
        ? middlescroll
          ? [42, 154, 1018, 1130][i.lane]
          : 42 + i.lane * 112
        : (middlescroll ? 412 : 682) + (i.lane - 4) * 112;
    i.y = downscroll ? 570 : 50;
    i.downscroll = downscroll;
    if (i.lane < 4) i.visible = !hideOpponent;
  }
}
export function healthAt(time, playing) {
  return playing ? 0.5 + Math.sin(time * 1.3) * 0.43 : 0.5;
}
export function displayItem(project, item, time = 0, playing = false) {
  if (item.type !== "icon" || !project.options.followIcons)
    return { ...item, ...positionAt(item, time) };
  const bar = project.items.find((i) => i.id === "healthBar"),
    health = healthAt(time, playing),
    r = (bar.angle * Math.PI) / 180;
  const dx = 4 + (bar.w - 8) * (1 - health) - bar.w / 2;
  return {
    ...item,
    x:
      bar.x +
      bar.w / 2 +
      dx * Math.cos(r) -
      (item.id === "iconP2" ? item.w : 0),
    y: bar.y + bar.h / 2 + dx * Math.sin(r) - item.h / 2,
  };
}
export function renderOrder(project) {
  return [
    ...project.items.filter((i) => i.type === "image" && i.plane === "back"),
    ...project.items.filter((i) => i.type === "note"),
    ...project.items.filter(
      (i) => i.type !== "note" && (i.type !== "image" || i.plane !== "back"),
    ),
  ];
}
export function previewNotes(time, pattern = "sequence") {
  const result = [],
    t = time % 24;
  for (let beat = 0; beat < 88; beat++) {
    const hit = beat * 0.28 + 1.4,
      delta = hit - t;
    if (delta < -0.09 || delta > 5) continue;
    const seed = Math.imul(beat + 13, 1103515245) >>> 0;
    const direction = pattern === "random" ? (seed >>> 16) % 4 : beat % 4;
    const side =
      pattern === "random" ? (seed >>> 22) % 2 : Math.floor(beat / 4) % 2;
    result.push({ lane: direction + side * 4, delta });
  }
  return result;
}
export const defaultLua = `-- Se ejecuta SOLO en Psych Engine, nunca en el navegador.
-- element es la configuración de este elemento; lane es 0..7 en notas.
-- Modifica element para conservar cambios entre fotogramas.
function onUpdate(elapsed)
    element.angle = math.sin(getSongPosition() / 1000) * 5
end`;

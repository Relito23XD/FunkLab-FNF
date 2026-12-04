import {
  createProject,
  validateProject,
  imageItem,
  directions,
  WIDTH,
  HEIGHT,
  positionAt,
  defaultShader,
  defaultLua,
  applyPreset,
  healthAt,
  displayItem,
  renderOrder,
  previewNotes,
} from "./model.js";
import { generateLua, buildZip, loadImage } from "./export.js";
import { previewAssets } from "./preview-assets.js";
import { ShaderPreview } from "./shader-preview.js";
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const button = (action, label) =>
  `<button type="button" data-action="${action}">${label}</button>`;
const download = (data, name, type = "application/json") => {
  const url = URL.createObjectURL(
    data instanceof Blob ? data : new Blob([data], { type }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};
async function mount(host) {
  const root = host.shadowRoot;
  let project = createProject(),
    selected = "note0",
    history = [],
    future = [],
    images = new Map(),
    playing = false,
    time = 0,
    raf = 0,
    previous = 0,
    panel = "canvas",
    snap = true,
    drag = null,
    dirty = false;
  let diagnostics = [];
  const shader = new ShaderPreview(),
    buffer = document.createElement("canvas"),
    full = document.createElement("canvas");
  full.width = WIDTH;
  full.height = HEIGHT;
  root.innerHTML = `<link rel="stylesheet" href="./src/ui-theme.css"><link rel="stylesheet" href="./src/hud/style.css">
  <section class="hud-app" aria-label="Editor de HUD">
    <header class="hud-toolbar"><strong>HUD <small>1280 × 720</small></strong><div class="hud-actions">${button("undo", "↶ Deshacer")}${button("redo", "↷ Rehacer")}${button("image", "+ Imagen / hoja PNG")}${button("save", "Guardar proyecto")}${button("open", "Abrir")}${button("lua", "Ver Lua")}${button("zip", "Exportar ZIP")}${button("reset-hud", "Restablecer HUD")}${button("help", "?")}</div></header>
    <div class="hud-workspace">
      <aside class="hud-layers" aria-label="Capas del HUD"><div class="hud-panel-heading"><h2>Capas</h2><span>HUD / 01</span></div><details class="hud-presets" open><summary>Disposición del HUD</summary><label>Preset<select data-preset><option value="custom">Personalizado</option><option value="normal">Normal · desde abajo</option><option value="down">Downscroll · desde arriba</option><option value="middle">Middlescroll</option><option value="middle-down">Middle + Downscroll</option></select></label><label class="hud-check"><input type="checkbox" data-setting="hideOpponent"> Ocultar notas del oponente</label><div class="hud-reset-lines">${button("reset-line", "Reset línea seleccionada")}${button("reset-notes", "Reset todas las notas")}</div></details><div class="hud-groups">${button("opponent", "Línea oponente")}${button("bf", "Línea BF")}</div><p class="hint">Selecciona una nota o una línea completa. Ordena con las flechas. Las capas inferiores se dibujan delante; las imágenes también pueden ir detrás de las notas.</p><div class="hud-layer-list"></div><div class="layer-tools">${button("back", "↑ Atrás")}${button("front", "↓ Delante")}${button("duplicate", "Duplicar")}${button("delete", "Eliminar")}</div></aside>
      <section class="hud-center" aria-label="Lienzo HUD"><div class="hud-canvas-tools">${button("play", "▶ Probar")}<label><input type="checkbox" data-option="snap" checked> Cuadrícula 8 px</label><label><input type="checkbox" data-option="background" checked> Fondo</label><label>Notas<select data-option="pattern"><option value="sequence">Normales · secuencia</option><option value="random">Aleatorias</option></select></label><label>Velocidad<input data-option="speed" type="range" min="100" max="1500" value="360" step="10"></label><span>Arrastra · Flechas 1 px · Mayús 10 px</span></div><div class="hud-viewport"><canvas width="1280" height="720" tabindex="0" aria-label="Lienzo del HUD, selecciona y arrastra elementos"></canvas></div><p class="hud-caption">Vista orientativa del HUD base · Sin chart · Exportación para Psych Engine (no V-Slice)</p></section>
      <aside class="hud-properties" aria-label="Propiedades del HUD"></aside>
    </div>
    <div class="hud-bottom"><span class="hud-status" role="status">Listo · Guarda tu proyecto antes de cerrar.</span>${button("diagnostics", "Diagnóstico")}<span>Todo en local</span></div>
    <nav class="hud-mobile-nav" aria-label="Paneles HUD">${button("panel-layers", "Capas")}${button("panel-canvas", "Lienzo")}${button("panel-properties", "Editar")}</nav>
    <input class="hud-image-input" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden><input class="hud-project-input" type="file" accept=".funklab,.json" hidden>
    <dialog class="hud-dialog"></dialog>
  </section>`;
  const $ = (s) => root.querySelector(s),
    $$ = (s) => [...root.querySelectorAll(s)],
    canvas = $("canvas"),
    ctx = canvas.getContext("2d"),
    dialog = $("dialog");
  const status = (message) => ($(".hud-status").textContent = message);
  const chosen = () =>
    selected === "bf" || selected === "opponent"
      ? project.items.filter(
          (i) => i.type === "note" && i.lane >= 4 === (selected === "bf"),
        )
      : project.items.filter((i) => i.id === selected);
  const snapshot = () => ({
    ...project,
    items: project.items.map((item) => ({ ...item })),
    options: { ...project.options },
  });
  function freezeIcons() {
    if (!project.options.followIcons) return;
    for (const i of project.items.filter((i) => i.type === "icon")) {
      const pos = displayItem(project, i, time, playing);
      i.x = pos.x;
      i.y = pos.y;
    }
    project.options.followIcons = false;
  }
  function syncOptions() {
    $('[data-setting="hideOpponent"]').checked = project.options.hideOpponent;
    $('[data-option="pattern"]').value = project.options.previewPattern;
    $('[data-option="speed"]').value = project.options.previewSpeed;
  }
  function remember() {
    history.push(snapshot());
    if (history.length > 30) history.shift();
    future = [];
    dirty = true;
  }
  function setPanel(value) {
    panel = value;
    $(".hud-app").dataset.panel = panel;
    fitCanvas();
    $$(".hud-mobile-nav button").forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(b.dataset.action === `panel-${panel}`),
      ),
    );
  }
  function renderLayers() {
    $(".hud-layer-list").innerHTML = project.items
      .map(
        (i) =>
          `<button class="hud-layer ${chosen().includes(i) ? "selected" : ""}" data-select="${escape(i.id)}" aria-pressed="${chosen().includes(i)}"><span>${i.type === "note" ? "♪" : i.type === "image" ? "▧" : i.type === "icon" ? "◉" : "▰"} ${escape(i.name)}</span><small>${i.visible ? "" : "Oculto"}</small></button>`,
      )
      .join("");
    for (const a of ["undo", "redo"])
      $(`[data-action="${a}"]`).disabled =
        (a === "undo" ? history : future).length === 0;
    for (const a of ["back", "front"])
      $(`[data-action="${a}"]`).disabled =
        chosen().length !== 1 || chosen()[0].type === "note";
    $('[data-action="reset-line"]').disabled = !chosen().some(
      (i) => i.type === "note",
    );
    for (const a of ["delete", "duplicate"])
      $(`[data-action="${a}"]`).disabled =
        chosen().length !== 1 || chosen()[0].type !== "image";
  }
  const field = (key, label, value, min = -10000, max = 10000, step = 1) =>
    `<label>${label}<input type="number" data-prop="${key}" value="${value}" min="${min}" max="${max}" step="${step}"></label>`;
  function renderProperties() {
    const items = chosen(),
      i = items[0];
    if (!i) return;
    const group = items.length > 1,
      geometry = displayItem(project, i, time, playing);
    $(".hud-properties").innerHTML =
      `<h2>${group ? (selected === "bf" ? "Línea BF" : "Línea oponente") : escape(i.name)}</h2><p class="hint">${group ? "X e Y desplazan las cuatro notas juntas; el resto se aplica a toda la línea." : "Coordenadas del juego, no de la pantalla."}</p>
    ${!group && i.type === "image" ? `<label>Nombre<input data-prop="name" value="${escape(i.name)}" maxlength="120"></label>` : ""}
    <div class="hud-fields">${field("x", "X", geometry.x)}${field("y", "Y", geometry.y)}${field("w", "Ancho", i.w, i.type === "bar" ? 9 : 1, 4096)}${field("h", "Alto / texto", i.h, i.type === "bar" ? 9 : 1, 4096)}${field("angle", "Ángulo", i.angle, -3600, 3600)}${field("alpha", "Opacidad", i.alpha, 0, 1, 0.05)}</div>
    <label class="hud-check"><input type="checkbox" data-prop="visible" ${items.every((i) => i.visible) ? "checked" : ""}> Visible</label>
    ${
      i.type === "image"
        ? `<h3>Hoja de animación</h3><p class="hint">PNG en cuadrícula uniforme. Frames consecutivos de izquierda a derecha. Usa Probar para reproducir.</p><div class="hud-fields">${field("columns", "Columnas", i.columns, 1, 512)}${field("rows", "Filas", i.rows, 1, 512)}${field("frames", "Frames", i.frames, 1, 512)}${field("fps", "FPS", i.fps, 1, 120)}</div><h3>Movimiento en bucle</h3><label>Tipo<select data-prop="motion">${[
            ["none", "Sin movimiento"],
            ["bob", "Vertical"],
            ["horizontal", "Horizontal"],
            ["rotate", "Rotación"],
          ]
            .map(
              ([v, n]) =>
                `<option value="${v}" ${i.motion === v ? "selected" : ""}>${n}</option>`,
            )
            .join(
              "",
            )}</select></label><div class="hud-fields">${field("amplitude", "Amplitud px / °", i.amplitude, -2000, 2000)}${field("speed", "Velocidad rad/s", i.speed, 0, 20, 0.1)}</div>`
        : ""
    }
    ${i.type === "note" ? `<label class="hud-check"><input type="checkbox" data-prop="downscroll" ${items.every((i) => i.downscroll) ? "checked" : ""}> Notas hacia abajo (downscroll)</label><p class="hint">La dirección se aplica al Lua. Coloca los receptores abajo si activas downscroll.</p>` : ""}
    ${["bar", "icon"].includes(i.type) ? `<h3>Comportamiento de iconos</h3><label class="hud-check"><input type="checkbox" data-setting="followIcons" ${project.options.followIcons ? "checked" : ""}> Seguir el límite de vida</label><p class="hint">Desactívalo para fijarlos en su posición. Arrastrar un icono lo deja fijo automáticamente.</p>` : ""}
    ${i.type === "image" ? `<label>Plano<select data-prop="plane"><option value="front" ${i.plane !== "back" ? "selected" : ""}>HUD · delante de notas</option><option value="back" ${i.plane === "back" ? "selected" : ""}>Fondo · detrás de notas</option></select></label>` : ""}
    <h3>Código del elemento</h3>${button("lua-item", `${i.lua?.trim() ? "Editar" : "Añadir"} Lua propio`)}
    <h3>Shader de selección</h3>${button("shader-item", `${i.shader.trim() ? "Editar" : "Añadir"} shader .frag`)}${button("clear-item", "Quitar shader de selección")}
    <h3>Efectos globales</h3>${button("shader-notes", `Shader de todas las notas${project.notesShader.trim() ? " •" : ""}`)}${button("shader-hud", `Shader de cámara HUD${project.hudShader.trim() ? " •" : ""}`)}<p class="hint">El shader de cámara también afecta notas e imágenes. Un shader individual sustituye al shader global de notas, no al de cámara.</p>${button("clear-global", "Quitar efectos globales")}${button("lua-hud", "Lua propio del HUD")}`;
    window.FunkLabWorkflow?.refresh(host);
    $$("[data-prop]").forEach((input) =>
      input.addEventListener("change", () => {
        const key = input.dataset.prop,
          value =
            input.type === "checkbox"
              ? input.checked
              : input.type === "number"
                ? Number(input.value)
                : input.value;
        if (
          input.type === "number" &&
          (!Number.isFinite(value) ||
            value < Number(input.min) ||
            value > Number(input.max))
        ) {
          status("Valor fuera de rango.");
          renderProperties();
          return;
        }
        if (
          i.type === "image" &&
          ["frames", "columns", "rows", "fps"].includes(key)
        ) {
          const next = { ...i, [key]: value };
          if (
            !Number.isInteger(value) ||
            next.frames > next.columns * next.rows
          ) {
            status("Los frames no pueden superar columnas × filas.");
            renderProperties();
            return;
          }
          const image = images.get(i.id);
          if (
            image &&
            (image.width % next.columns !== 0 || image.height % next.rows !== 0)
          ) {
            status(
              "La cuadrícula debe dividir exactamente el ancho y alto de la imagen.",
            );
            renderProperties();
            return;
          }
        }
        remember();
        if (i.type === "icon" && ["x", "y"].includes(key)) freezeIcons();
        const delta = value - i[key];
        for (const item of items)
          item[key] =
            group && ["x", "y"].includes(key) ? item[key] + delta : value;
        if (i.type === "image" && ["columns", "rows"].includes(key)) {
          const img = images.get(i.id);
          if (img)
            i.h = Math.max(
              1,
              Math.min(
                4096,
                (i.w * (img.height / i.rows)) / (img.width / i.columns),
              ),
            );
        }
        renderLayers();
        renderProperties();
        draw();
        status("Cambio aplicado · Sin guardar");
      }),
    );
  }
  function refresh() {
    if (!chosen().length) selected = "note0";
    syncOptions();
    renderLayers();
    renderProperties();
    draw();
  }
  function select(id) {
    selected = id;
    refresh();
  }
  let background = true;
  function paintItem(context, i) {
    const pos = positionAt(i, time);
    context.save();
    context.globalAlpha = i.alpha;
    context.translate(pos.x + i.w / 2, pos.y + i.h / 2);
    context.rotate((pos.angle * Math.PI) / 180);
    const x = -i.w / 2,
      y = -i.h / 2;
    if (i.type === "note") {
      const img = images.get(
        `${i.isFalling ? "hit" : "note"}-${directions[i.lane % 4]}`,
      );
      if (img) context.drawImage(img, x, y, i.w, i.h);
    } else if (i.type === "image") {
      const img = images.get(i.id);
      if (img) {
        const frame = Math.floor(time * i.fps) % i.frames,
          sw = img.width / i.columns,
          sh = img.height / i.rows;
        context.drawImage(
          img,
          (frame % i.columns) * sw,
          Math.floor(frame / i.columns) * sh,
          sw,
          sh,
          x,
          y,
          i.w,
          i.h,
        );
      }
    } else if (i.type === "bar") {
      context.fillStyle = "#101114";
      context.fillRect(x, y, i.w, i.h);
      context.fillStyle = i.id === "healthBar" ? "#d65375" : "#5a5f68";
      context.fillRect(
        x + 4,
        y + 4,
        Math.max(1, i.w - 8),
        Math.max(1, i.h - 8),
      );
      context.fillStyle = i.id === "healthBar" ? "#6ccbbb" : "#eceef1";
      context.fillRect(
        x +
          4 +
          (i.w - 8) *
            (1 - (i.id === "healthBar" ? healthAt(time, playing) : 0.5)),
        y + 4,
        Math.max(
          1,
          (i.w - 8) * (i.id === "healthBar" ? healthAt(time, playing) : 0.5),
        ),
        Math.max(1, i.h - 8),
      );
    } else if (i.type === "icon") {
      const img = images.get(i.id);
      if (img) {
        if (i.id === "iconP1") context.scale(-1, 1);
        context.drawImage(img, 0, 0, img.width / 2, img.height, x, y, i.w, i.h);
      }
    } else {
      context.fillStyle = "#fff";
      context.strokeStyle = "#16171a";
      context.lineWidth = 3;
      context.textAlign = "center";
      context.font = `${Math.round(i.h * 0.8)}px monospace`;
      const text =
        i.id === "scoreTxt" ? "Score: 0 | Misses: 0 | Rating: ?" : "1:30";
      context.strokeText(text, 0, i.h / 3, i.w);
      context.fillText(text, 0, i.h / 3, i.w);
    }
    context.restore();
  }
  function draw() {
    const errors = new Set();
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    if (background) {
      ctx.fillStyle = "#25242d";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = "#302b3b";
      ctx.fillRect(0, 430, WIDTH, 290);
      ctx.strokeStyle = "#ffffff0c";
      for (let x = 0; x < WIDTH; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, HEIGHT);
        ctx.stroke();
      }
      for (let y = 0; y < HEIGHT; y += 80) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(WIDTH, y);
        ctx.stroke();
      }
      ctx.fillStyle = "#ffffff0c";
      ctx.textAlign = "center";
      ctx.font = "90px monospace";
      ctx.fillText("HUD", 640, 420);
    }
    const fc = full.getContext("2d");
    fc.clearRect(0, 0, WIDTH, HEIGHT);
    const moving = playing
      ? previewNotes(time, project.options.previewPattern)
      : [];
    const drawItems = renderOrder(project).flatMap((item) => {
      const i =
        item.type === "icon" ? displayItem(project, item, time, playing) : item;
      if (i.type !== "note") return [i];
      return [
        ...moving
          .filter((n) => n.lane === i.lane && n.delta >= 0)
          .map((n) => ({
            ...i,
            motion: "none",
            y:
              i.y +
              (i.downscroll ? -1 : 1) * n.delta * project.options.previewSpeed,
            isFalling: true,
          })),
        i,
      ];
    });
    for (const i of drawItems) {
      if (!i.visible) continue;
      const source =
        i.shader.trim() || (i.type === "note" ? project.notesShader : "");
      if (source.trim()) {
        // Draw in local-sized space so texture coordinates match the engine sprite.
        const previewScale = Math.min(1, 1024 / Math.max(i.w, i.h));
        buffer.width = Math.max(1, Math.ceil(i.w * previewScale));
        buffer.height = Math.max(1, Math.ceil(i.h * previewScale));
        const bc = buffer.getContext("2d");
        bc.scale(buffer.width / i.w, buffer.height / i.h);
        paintItem(bc, { ...i, x: 0, y: 0, angle: 0, motion: "none", alpha: 1 });
        let texture = buffer;
        try {
          texture = shader.apply(buffer, source, time);
        } catch (error) {
          errors.add(`${i.name}: ${error.message}`);
        }
        const p = positionAt(i, time);
        fc.save();
        fc.globalAlpha = i.alpha;
        fc.translate(p.x + i.w / 2, p.y + i.h / 2);
        fc.rotate((p.angle * Math.PI) / 180);
        fc.drawImage(texture, -i.w / 2, -i.h / 2, i.w, i.h);
        fc.restore();
      } else paintItem(fc, i);
    }
    let output = full;
    if (project.hudShader.trim())
      try {
        output = shader.apply(full, project.hudShader, time);
      } catch (error) {
        errors.add(`HUD: ${error.message}`);
      }
    ctx.drawImage(output, 0, 0);
    if (!playing) {
      ctx.save();
      ctx.strokeStyle = "#b9d7e8";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 5]);
      for (const item of chosen()) {
        const i = displayItem(project, item, time, playing);
        ctx.strokeRect(i.x - 2, i.y - 2, i.w + 4, i.h + 4);
        ctx.fillStyle = "#b9d7e8";
        ctx.fillRect(i.x + i.w - 5, i.y + i.h - 5, 10, 10);
      }
      ctx.restore();
    }
    diagnostics = [...errors];
    const diagnosticButton = $('[data-action="diagnostics"]');
    diagnosticButton.textContent = diagnostics.length
      ? `⚠ Efectos sin vista previa (${diagnostics.length})`
      : "✓ Sin incidencias";
    diagnosticButton.dataset.issues = String(diagnostics.length > 0);
  }
  function tick(now) {
    if (!playing || !host.isConnected) return;
    time += Math.min((now - previous) / 1000, 0.1);
    previous = now;
    draw();
    raf = requestAnimationFrame(tick);
  }
  function stop() {
    playing = false;
    time = 0;
    cancelAnimationFrame(raf);
    $('[data-action="play"]').textContent = "▶ Probar";
    draw();
  }
  function play() {
    if (playing) {
      stop();
      return;
    }
    playing = true;
    previous = performance.now();
    $('[data-action="play"]').textContent = "■ Detener";
    raf = requestAnimationFrame(tick);
  }
  host.pauseFrames = () => {
    endDrag();
    stop();
    if (dialog.open) dialog.close();
  };
  host.resumeFrames = () => draw();
  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * WIDTH) / rect.width,
      y: ((event.clientY - rect.top) * HEIGHT) / rect.height,
    };
  }
  function hit(i, p) {
    i = displayItem(project, i, time, playing);
    const angle = (-i.angle * Math.PI) / 180,
      cx = i.x + i.w / 2,
      cy = i.y + i.h / 2,
      dx = p.x - cx,
      dy = p.y - cy;
    return (
      Math.abs(dx * Math.cos(angle) - dy * Math.sin(angle)) <= i.w / 2 &&
      Math.abs(dx * Math.sin(angle) + dy * Math.cos(angle)) <= i.h / 2
    );
  }
  canvas.addEventListener("touchstart", (event) => event.preventDefault(), {
    passive: false,
  });
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    stop();
    canvas.focus();
    const p = point(event),
      items = chosen().map((i) => displayItem(project, i, time, playing));
    let resize =
      items.length === 1 &&
      Math.abs(p.x - (items[0].x + items[0].w)) < 16 &&
      Math.abs(p.y - (items[0].y + items[0].h)) < 16;
    if (!resize && !items.some((i) => hit(i, p))) {
      const i = renderOrder(project)
        .reverse()
        .find((i) => i.visible && hit(i, p));
      if (!i) return;
      select(i.id);
    }
    remember();
    if (!resize && chosen().some((i) => i.type === "icon")) freezeIcons();
    drag = {
      p,
      resize,
      base: chosen().map((i) => displayItem(project, i, time, playing)),
    };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const p = point(event),
      dx = p.x - drag.p.x,
      dy = p.y - drag.p.y;
    const round = (v) => (snap ? Math.round(v / 8) * 8 : Math.round(v));
    for (const base of drag.base) {
      const i = project.items.find((i) => i.id === base.id);
      if (drag.resize) {
        i.w = Math.min(4096, Math.max(8, round(base.w + dx)));
        i.h = Math.min(4096, Math.max(8, round(base.h + dy)));
      } else {
        i.x = Math.max(-10000, Math.min(10000, base.x + round(dx)));
        i.y = Math.max(-10000, Math.min(10000, base.y + round(dy)));
      }
    }
    draw();
  });
  const endDrag = () => {
    if (!drag) return;
    drag = null;
    refresh();
    status("Posición actualizada · Sin guardar");
  };
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
    canvas.addEventListener(name, endDrag);
  canvas.addEventListener("keydown", (event) => {
    const delta = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key];
    if (!delta) return;
    event.preventDefault();
    remember();
    const step = event.shiftKey ? 10 : 1;
    for (const i of chosen()) {
      i.x += delta[0] * step;
      i.y += delta[1] * step;
    }
    refresh();
  });
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") return;
    event.stopPropagation();
  });
  async function hydrate(next) {
    const nextImages = new Map(
      [...images].filter(([key]) => !key.startsWith("img_")),
    );
    for (const i of next.items.filter((i) => i.type === "image")) {
      const image = await loadImage(i.src);
      if (
        image.width > 8192 ||
        image.height > 8192 ||
        image.width * image.height > 16777216 ||
        image.width % i.columns !== 0 ||
        image.height % i.rows !== 0
      )
        throw Error("Imagen demasiado grande o cuadrícula inválida.");
      nextImages.set(i.id, image);
    }
    project = next;
    images = nextImages;
    refresh();
  }
  async function restore(from, to) {
    if (!from.length) return;
    const next = validateProject(from.at(-1)),
      old = snapshot();
    await hydrate(next);
    from.pop();
    to.push(old);
    dirty = true;
    refresh();
    status("Historial restaurado · Sin guardar");
  }
  $(".hud-project-input").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 100000000)
        throw Error("Máximo 100 MB por archivo de proyecto.");
      const text = await file.text();
      const next = validateProject(
        text.startsWith("FUNKLAB/1\n")
          ? window.FunkLabProject.decode(text, "hud")
          : JSON.parse(text),
      );
      if (
        dirty &&
        !confirm(
          "¿Sustituir el proyecto actual? Guarda antes si quieres conservarlo.",
        )
      )
        return;
      const old = snapshot();
      await hydrate(next);
      history.push(old);
      future = [];
      dirty = false;
      time = 0;
      stop();
      refresh();
      status("Proyecto abierto.");
    } catch (error) {
      status(`No se pudo abrir: ${error.message}`);
    }
  });
  $(".hud-image-input").addEventListener("change", async (event) => {
    const files = [...event.target.files];
    event.target.value = "";
    if (!files.length) return;
    try {
      if (project.items.length + files.length > 150)
        throw Error("Máximo 150 elementos.");
      const loaded = [];
      for (const file of files) {
        if (
          !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
          file.size > 15000000
        )
          throw Error(
            "Usa PNG, JPEG o WebP de hasta 15 MB. Animación: hoja PNG.",
          );
        const src = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const image = await loadImage(src);
        if (
          image.width > 8192 ||
          image.height > 8192 ||
          image.width * image.height > 16777216
        )
          throw Error("Máximo 8192 px por lado y 16 megapíxeles.");
        const item = imageItem(
          `img_${globalThis.crypto?.randomUUID?.().replaceAll("-", "") || Date.now() + "_" + loaded.length}`,
          file.name,
          src,
          image.width,
          image.height,
        );
        loaded.push({ item, image });
      }
      if (
        [...project.items, ...loaded.map((x) => x.item)].reduce(
          (n, i) => n + (i.src?.length || 0),
          0,
        ) > 35000000
      )
        throw Error("Máximo 35 MB de imágenes codificadas por proyecto.");
      remember();
      for (const { item, image } of loaded) {
        images.set(item.id, image);
        project.items.push(item);
        selected = item.id;
      }
      refresh();
      setPanel("properties");
      status(
        "Imagen importada. Para animarla, configura su cuadrícula y pulsa Probar.",
      );
    } catch (error) {
      status(`No se pudo importar: ${error.message}`);
    }
  });
  function showInfo() {
    stop();
    dialog.innerHTML = `<div class="hud-dialog-layout"><header><h2>HUD · Guía rápida</h2>${button("close-dialog", "Cerrar")}</header><div class="hud-help"><p>Selecciona elementos en Capas o directamente en el lienzo. Arrastra para mover; el cuadrado de la esquina inferior derecha cambia el tamaño. Las propiedades dan medidas exactas en 1280 × 720.</p><p>Las líneas BF / oponente agrupan sus cuatro receptores. La exportación conserva sus posiciones con onUpdate y onUpdatePost; los iconos siguen el límite de vida si activas su opción; también puedes fijarlos.</p><p><b>Imágenes animadas:</b> importa una hoja PNG en cuadrícula uniforme. Ajusta primero columnas y filas, después frames y FPS. Las imágenes también admiten movimiento sinusoidal y un shader individual.</p><p><b>Shaders:</b> GLSL OpenFL con #pragma header, bitmap, openfl_TextureCoordv y flixel_texture2D. iTime avanza al pulsar Probar. El shader global de cámara también afecta las notas e imágenes. Las incidencias de previsualización se consultan desde Diagnóstico, fuera del lienzo.</p><p><b>Destino:</b> Psych Engine 0.7.3 / 1.0 con Lua y HScript. El juego oficial vanilla / V-Slice no ejecuta estos scripts. Exportar ZIP incluye scripts/, images/, shaders/ y el proyecto editable. Copia esas carpetas a la raíz del mod. Evita otros scripts que reposicionen el HUD.</p><p>La vista es orientativa, sin chart: usa tus skins del juego al ejecutar. El diseño fijo sustituye downscroll/middlescroll. GIF/WebP animado se exporta como imagen estática; usa hojas PNG para animación. Prueba el ZIP dentro de tu motor antes de distribuirlo.</p><p>Guarda el proyecto antes de cerrar: no se almacena automáticamente.</p></div></div>`;
    dialog.showModal();
  }
  async function editCode(target) {
    stop();
    const readOnly = target === "lua",
      customLua = target.startsWith("lua-"),
      isLua = readOnly || customLua;
    const items = chosen(),
      key =
        target === "lua-item"
          ? "lua"
          : target === "lua-hud"
            ? "hudLua"
            : target === "shader-hud"
              ? "hudShader"
              : target === "shader-notes"
                ? "notesShader"
                : "shader";
    const initial = readOnly
      ? generateLua(
          project,
          Object.fromEntries(
            [...images].map(([id, img]) => [
              id,
              { width: img.width, height: img.height },
            ]),
          ),
        )
      : (["shader", "lua"].includes(key) ? items[0][key] : project[key]) ||
        (customLua ? defaultLua : defaultShader);
    dialog.innerHTML = `<div class="hud-dialog-layout"><header><h2>${readOnly ? "Lua generado" : (customLua ? "Lua propio · " : "Shader GLSL · ") + (["shader", "lua"].includes(key) ? escape(items.length > 1 ? "línea seleccionada" : items[0].name) : ["hudShader", "hudLua"].includes(key) ? "cámara HUD" : "todas las notas")}</h2>${button("close-dialog", "Cancelar / cerrar")}</header><p class="hint">${readOnly ? "Copia del Lua actual: puedes editarla para Descargar Lua. Esos cambios no modifican el proyecto ni el ZIP." : customLua ? "Lua propio: se ejecuta SOLO al exportar a Psych Engine. element guarda valores persistentes, target identifica el objeto y lane su receptor. No se ejecuta en el navegador." : "Borrador independiente. Aplicar compila el shader antes de guardarlo. Los efectos globales de cámara se componen con los de cada elemento."}</p><div class="hud-code-tools">${button("code-search", "Buscar")}${button("code-wrap", "Ajustar líneas")}${!readOnly ? button("import-frag", customLua ? "Importar .lua" : "Importar .frag") : ""}<input type="file" accept="${customLua ? ".lua" : ".frag,.glsl"},text/plain" class="hud-frag-input" hidden></div><div class="hud-code-container"><textarea class="hud-code" spellcheck="false" aria-label="${isLua ? "Código Lua" : "Código GLSL"}" ${readOnly ? "readonly" : ""}></textarea></div><p class="hud-code-error" role="status"></p>${!isLua ? '<label class="hud-check hud-code-unvalidated"><input type="checkbox" class="hud-skip-validation"> Guardar sin validar en WebGL (probar en el motor)</label>' : ""}<footer>${readOnly ? button("download-lua", "Descargar Lua") : button("apply-code", customLua ? "Aplicar Lua" : "Aplicar shader") + button("clear-code", customLua ? "Quitar Lua" : "Quitar shader")}</footer></div>`;
    const textarea = $(".hud-code");
    textarea.value = initial;
    let editor = null,
      alive = true;
    const getValue = () => editor?.getValue() ?? textarea.value;
    dialog.showModal();
    dialog.oncancel = (e) => {
      if (
        !readOnly &&
        getValue() !== initial &&
        !confirm("¿Descartar el borrador del shader?")
      )
        e.preventDefault();
    };
    const close = () => {
      alive = false;
      editor?.destroy();
      editor = null;
      dialog.oncancel = null;
      dialog.onclose = null;
    };
    dialog.onclose = close;
    dialog.querySelector('[data-action="close-dialog"]').onclick = () => {
      if (
        !readOnly &&
        getValue() !== initial &&
        !confirm("¿Descartar el borrador del shader?")
      )
        return;
      dialog.close();
    };
    const apply = (source) => {
      remember();
      if (["shader", "lua"].includes(key))
        for (const i of items) i[key] = source;
      else project[key] = source;
      dialog.close();
      refresh();
      status(
        customLua
          ? "Lua guardado para exportar · Sin guardar"
          : "Shader aplicado · Sin guardar",
      );
    };
    if (readOnly)
      $('[data-action="download-lua"]').onclick = () =>
        download(getValue(), "funklab-hud.lua", "text/plain");
    else {
      $('[data-action="apply-code"]').onclick = () => {
        try {
          const source = getValue();
          if (source.length > 100000) throw Error("Máximo 100 KB por shader.");
          if (!isLua && source.trim() && !$(".hud-skip-validation").checked)
            shader.compile(source);
          apply(source);
        } catch (error) {
          $(".hud-code-error").textContent = error.message;
        }
      };
      $('[data-action="clear-code"]').onclick = () => apply("");
      $('[data-action="import-frag"]').onclick = () =>
        $(".hud-frag-input").click();
      $(".hud-frag-input").onchange = async (event) => {
        const file = event.target.files[0];
        if (!file) return;
        if (file.size > 100000) {
          $(".hud-code-error").textContent = "Máximo 100 KB.";
          return;
        }
        const text = await file.text();
        if (!alive) return;
        editor?.destroy();
        editor = null;
        textarea.hidden = false;
        textarea.value = text;
      };
    }
    let wrap = false;
    $('[data-action="code-wrap"]').onclick = () => {
      wrap = !wrap;
      if (editor) editor.setWrap(wrap);
      else textarea.wrap = wrap ? "soft" : "off";
    };
    $('[data-action="code-search"]').onclick = () => {
      if (editor) editor.search();
      else {
        const query = prompt("Buscar texto");
        if (query) {
          const at = textarea.value.indexOf(query);
          if (at >= 0) {
            textarea.focus();
            textarea.setSelectionRange(at, at + query.length);
          }
        }
      }
    };
    try {
      if (!window.FunkLabCodeEditor)
        await new Promise((resolve, reject) => {
          const tag = document.createElement("script");
          tag.src = "./src/editors/code-editor.js";
          tag.onload = resolve;
          tag.onerror = () => {
            tag.remove();
            reject(
              Error(
                "No se pudo cargar el editor avanzado. Puedes usar el editor de texto.",
              ),
            );
          };
          document.head.append(tag);
        });
      if (!alive) return;
      const value = textarea.value;
      textarea.hidden = true;
      editor = window.FunkLabCodeEditor.create({
        parent: $(".hud-code-container"),
        initial: value,
        language: isLua ? "lua" : "glsl",
        onUpdate: () => {},
      });
      editor.setWrap(wrap);
      editor.focus();
      // Lua is a scratch preview only: edits here do not modify the project.
    } catch (error) {
      if (alive) $(".hud-code-error").textContent = error.message;
    }
  }
  let busy = false;
  root.addEventListener("click", async (event) => {
    const selectButton = event.target.closest("[data-select]");
    if (selectButton) {
      select(selectButton.dataset.select);
      return;
    }
    const b = event.target.closest("[data-action]");
    if (!b || dialog.contains(b)) return;
    const a = b.dataset.action;
    if (busy) return;
    try {
      if (a.startsWith("panel-")) {
        setPanel(a.slice(6));
        return;
      }
      if (["opponent", "bf"].includes(a)) {
        stop();
        select(a);
        return;
      }
      if (a === "play") {
        play();
        return;
      }
      if (a === "diagnostics") {
        stop();
        dialog.innerHTML = `<div class="hud-dialog-layout"><header><h2>Diagnóstico de efectos</h2>${button("close-dialog", "Cerrar")}</header><div class="hud-help"><p>${diagnostics.length ? "Algunos efectos no pueden dibujarse en este navegador. El diseño se conserva. Revisa el shader o pruébalo en el motor." : "No hay incidencias de previsualización."}</p><details><summary>Detalles técnicos</summary><pre class="hud-diagnostics-text"></pre></details></div></div>`;
        dialog.querySelector("pre").textContent = diagnostics.join("\n\n");
        dialog.showModal();
        return;
      }
      if (a === "reset-hud") {
        if (
          !confirm(
            "¿Restablecer TODO el HUD, incluidas imágenes y código? Puedes deshacerlo.",
          )
        )
          return;
        remember();
        project = createProject();
        selected = "note0";
        stop();
        refresh();
        status("HUD restablecido · Puedes deshacer.");
        return;
      }
      if (a === "reset-line" || a === "reset-notes") {
        remember();
        const preset = createProject();
        preset.options = { ...project.options };
        applyPreset(preset);
        const lanes =
          a === "reset-notes"
            ? project.items.filter((i) => i.type === "note")
            : chosen().flatMap((i) =>
                i.type === "note"
                  ? project.items.filter(
                      (n) => n.type === "note" && n.lane >= 4 === i.lane >= 4,
                    )
                  : [],
              );
        for (const i of new Set(lanes)) {
          const original = preset.items.find((n) => n.id === i.id);
          for (const k of [
            "x",
            "y",
            "w",
            "h",
            "angle",
            "alpha",
            "visible",
            "downscroll",
          ])
            i[k] = original[k];
        }
        stop();
        refresh();
        status("Posiciones de notas restablecidas; código conservado.");
        return;
      }
      if (a === "help") {
        showInfo();
        return;
      }
      if (a === "image") {
        $(".hud-image-input").click();
        return;
      }
      if (a === "open") {
        $(".hud-project-input").click();
        return;
      }
      if (a === "save") {
        window.FunkLabProject.download("hud", project, "mi-hud");
        dirty = false;
        status("Proyecto descargado.");
        return;
      }
      if (a === "lua" || a.startsWith("shader-") || a.startsWith("lua-")) {
        await editCode(a);
        return;
      }
      if (a === "zip") {
        busy = true;
        b.disabled = true;
        status("Preparando ZIP…");
        download(await buildZip(structuredClone(project)), "funklab-hud.zip");
        status(
          "ZIP exportado. Copia scripts/, images/ y shaders/ a tu mod Psych Engine.",
        );
        return;
      }
      stop();
      if (a === "undo") {
        await restore(history, future);
        return;
      }
      if (a === "redo") {
        await restore(future, history);
        return;
      }
      const i = chosen()[0];
      if (a === "clear-global") {
        remember();
        project.hudShader = "";
        project.notesShader = "";
      }
      if (a === "clear-item") {
        remember();
        for (const item of chosen()) item.shader = "";
      }
      if (i?.type === "image") {
        if (a === "delete") {
          remember();
          project.items = project.items.filter((item) => item !== i);
          selected = "note0";
        }
        if (a === "duplicate") {
          if (project.items.length >= 150) throw Error("Máximo 150 elementos.");
          if (
            project.items.reduce((n, i) => n + (i.src?.length || 0), 0) +
              i.src.length >
            35000000
          )
            throw Error("Máximo 35 MB de imágenes codificadas por proyecto.");
          remember();
          const copy = {
            ...i,
            id: `img_${Date.now()}_${Math.random().toString(36).slice(2)}`,
            name: i.name + " copia",
            x: i.x + 24,
            y: i.y + 24,
          };
          project.items.push(copy);
          images.set(copy.id, images.get(i.id));
          selected = copy.id;
        }
      }
      if (i && i.type !== "note" && (a === "front" || a === "back")) {
        const index = project.items.indexOf(i),
          step = a === "front" ? 1 : -1;
        let next = index + step;
        while (
          next >= 0 &&
          next < project.items.length &&
          project.items[next].type === "note"
        )
          next += step;
        if (next >= 0 && next < project.items.length) {
          remember();
          [project.items[index], project.items[next]] = [
            project.items[next],
            project.items[index],
          ];
          status("Orden de capas actualizado.");
        }
      }

      refresh();
    } catch (error) {
      status(error.message);
    } finally {
      busy = false;
      if (a === "zip") b.disabled = false;
    }
  });
  // Help close action has no draft; shader dialogs install their own close guard.
  dialog.addEventListener("click", (event) => {
    if (event.target.closest('[data-action="close-dialog"]') && !dialog.onclose)
      dialog.close();
  });
  $("[data-preset]").onchange = (e) => {
    if (e.target.value === "custom") return;
    remember();
    const v = e.target.value;
    project.options.downscroll = v.includes("down");
    project.options.middlescroll = v.includes("middle");
    applyPreset(project);
    stop();
    refresh();
    status("Preset aplicado.");
  };
  root.addEventListener("change", (e) => {
    const key = e.target.dataset.setting;
    if (!key) return;
    remember();
    if (key === "followIcons" && !e.target.checked) freezeIcons();
    else project.options[key] = e.target.checked;
    if (key === "hideOpponent")
      for (const i of project.items.filter(
        (i) => i.type === "note" && i.lane < 4,
      ))
        i.visible = !e.target.checked;
    refresh();
  });
  $('[data-option="pattern"]').onchange = (e) => {
    remember();
    project.options.previewPattern = e.target.value;
    renderLayers();
    draw();
  };
  $('[data-option="speed"]').onchange = (e) => {
    remember();
    project.options.previewSpeed = Number(e.target.value);
    renderLayers();
    draw();
  };
  $('[data-option="snap"]').onchange = (e) => (snap = e.target.checked);
  $('[data-option="background"]').onchange = (e) => {
    background = e.target.checked;
    draw();
  };
  await Promise.all(
    Object.entries(previewAssets).map(async ([key, data]) =>
      images.set(key, await loadImage(data)),
    ),
  );
  for (const [index, d] of directions.entries()) {
    const original = images.get(`note-${d}`),
      c = document.createElement("canvas");
    c.width = original.width;
    c.height = original.height;
    const g = c.getContext("2d");
    g.drawImage(original, 0, 0);
    g.globalCompositeOperation = "multiply";
    g.fillStyle = ["#c879dd", "#65cde3", "#92d46a", "#e47b8e"][index];
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(original, 0, 0);
    images.set(`hit-${d}`, c);
  }
  await Promise.all(
    $$('link[rel="stylesheet"]').map((link) =>
      link.sheet
        ? Promise.resolve()
        : new Promise((resolve, reject) => {
            link.onload = resolve;
            link.onerror = () =>
              reject(Error("No se pudieron cargar los estilos del HUD."));
          }),
    ),
  );
  function fitCanvas() {
    const viewport = $(".hud-viewport"),
      padding = innerWidth <= 760 ? 16 : 32;
    if (viewport.clientWidth <= padding || viewport.clientHeight <= padding)
      return;
    const width = Math.min(
      viewport.clientWidth - padding,
      ((viewport.clientHeight - padding) * 16) / 9,
    );
    canvas.style.width = `${width}px`;
    canvas.style.height = `${(width * 9) / 16}px`;
  }
  const resizeObserver = new ResizeObserver(fitCanvas);
  resizeObserver.observe($(".hud-viewport"));
  setPanel("canvas");
  refresh();
}
window.FunkLabHUD = { mount };

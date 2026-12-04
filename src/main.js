const icons = {
  spark:
    '<path d="m12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8z"/>',
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-3a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v3"/>',
  notes:
    '<path d="M9 18V5l11-2v13M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="3"/><ellipse cx="17" cy="16" rx="3" ry="3"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .5-1.5 1-1.5 2M12 17h.01"/>',
  external:
    '<path d="M14 3h7v7m0-7L10 14M10 3H4a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  folder: '<path d="M3 7V5h6l3 3h9v12H3z"/>',
  shield:
    '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z"/><path d="m8 12 3 3 5-6"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18"/>',
};
const icon = (name, cls = "") =>
  `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.grid}</svg>`;
const tools = [
  {
    id: "character",
    name: "Character Editor",
    label: "Personajes",
    icon: "user",
    color: "purple",
    tag: "PERSONAJES",
    desc: "Dale vida a tus personajes. Ajusta animaciones, offsets y cada pequeño detalle.",
    formats: ["PNG + XML", "JSON"],
    file: "Character Editor.html",
  },
  {
    id: "notes",
    name: "NoteSkin Editor",
    label: "Skins de notas",
    icon: "notes",
    color: "green",
    tag: "NOTESKINS",
    desc: "Tu estilo en cada beat. Diseña notas, sustains y splashes que marquen la diferencia.",
    formats: ["PNG + XML", "ZIP"],
    file: "NoteSkin Editor.html",
  },
  {
    id: "sprites",
    name: "Spritesheet & XML",
    label: "Spritesheets y atlas",
    icon: "layers",
    color: "orange",
    tag: "SPRITES Y ATLAS",
    desc: "De imágenes sueltas a un atlas perfecto. Organiza, anima y exporta sin complicaciones.",
    formats: ["PNG + XML", "ATLAS", "FLA"],
    file: "Spritesheet-XML-Atlas.html",
  },
  {
    id: "stages",
    name: "Stage Editor",
    label: "Escenarios",
    navLabel: "Stages",
    icon: "grid",
    desc: "Edita stages y escenarios de Psych Engine con capas, personajes y shaders.",
    formats: ["PNG + XML", "JSON", "LUA", "ZIP", ".psychstage"],
    color: "blue",
    tag: "ESCENARIOS",
  },
  {
    id: "hud",
    name: "HUD Editor",
    label: "HUD",
    navLabel: "HUD",
    icon: "layers",
    desc: "Personaliza el HUD: notas individuales, líneas BF y oponente, barra de vida, iconos, imágenes animadas y shaders.",
    formats: ["PNG", "LUA", "ZIP", "JSON", ".frag"],
    color: "purple",
    tag: "HUD",
  },
];
let current = "home",
  query = "";
const mascot = () =>
  '<img src="./public/fnf/bf.png" alt="Boyfriend, Friday Night Funkin’" draggable="false">';
const arrow = (color, rotation = 0) => {
  const lane =
    rotation === -90
      ? "left"
      : rotation === 180
        ? "down"
        : rotation === 90
          ? "right"
          : "up";
  return `<img class="note-arrow" src="./public/fnf/note-${lane}.png" alt="Nota ${lane}" draggable="false">`;
};
const editorSessions = new Map();
function preview(t) {
  if (t.id === "character")
    return `<div class="preview character-preview"><span class="preview-label">idle <i></i> 24 FPS</span><div class="crosshair"></div><div class="mascot">${mascot()}</div><div class="mini-frames">${Array.from({ length: 7 }, (_, i) => `<span class="${i === 2 ? "selected" : ""}">${mascot()}<small>0${i + 1}</small></span>`).join("")}</div><span class="preview-chip">${icon("user")} boyfriend.json</span></div>`;
  if (t.id === "notes")
    return `<div class="preview notes-preview"><div class="note-guides"><i></i><i></i><i></i><i></i></div><div class="note-row">${arrow("#cc8de5", -90)}${arrow("#7adbe3", 180)}${arrow("#a8e77b")}${arrow("#f08393", 90)}</div><div class="sustain one"></div><div class="sustain two"></div><span class="preview-label">4 DIRECCIONES · INFINITAS POSIBILIDADES</span><span class="hit-spark">${icon("spark")}</span><span class="preview-chip">${icon("notes")} Tu ritmo. Tu skin.</span></div>`;
  if (t.id === "hud")
    return `<div class="preview hud-preview"><img class="hud-card-image" src="./public/fnf/hud-preview.svg" alt="HUD de FNF con notas individuales, barra de vida, iconos y capas editables" decoding="async"></div>`;
  if (t.id === "stages")
    return `<div class="preview stages-preview"><img class="stage-card-image" src="./public/fnf/stages-preview.png" alt="Escenario de FNF con cortinas, cuadrícula y un plano de diseño" decoding="async" draggable="false"></div>`;
  return `<div class="preview sprites-preview"><div class="sprite-sheet">${Array.from({ length: 12 }, (_, i) => `<div><span>${mascot("#e6b879")}</span><small>idle${String(i).padStart(4, "0")}</small></div>`).join("")}</div><span class="atlas-size">512 × 512</span><span class="preview-chip">${icon("layers")} Todo encaja.</span></div>`;
}
function shell() {
  document.querySelector("#app").innerHTML = `
    <div class="app-body">
      <div class="simple-navigation">
        <a class="brand" href="#" aria-label="FunkLab inicio">funklab<span>.</span></a>
        <nav class="simple-links" aria-label="Herramientas">
          <button class="active" aria-current="page" data-workspace-tab="home">Inicio</button>
          ${tools.map((t) => `<button data-workspace-tab="${t.id}">${t.navLabel || (t.label === "Spritesheets y atlas" ? "Sprites" : t.label === "Skins de notas" ? "Notas" : "Personajes")}</button>`).join("")}
        </nav>
        <div class="simple-actions"><button id="workflow-mode" aria-label="Cambiar a vista completa" aria-pressed="false" title="Alternar la vista sencilla y todas las opciones">Vista sencilla</button><button id="open-search" aria-label="Buscar herramientas">${icon("search")}</button><button data-help="guide" aria-label="Ayuda">${icon("help")}</button></div>
      </div>
      <main id="main"></main>
      <footer class="main-footer"><button id="music-toggle" aria-expanded="false" aria-controls="music-panel">♫ Música</button><button data-help="local">Tus archivos se quedan aquí ${icon("shield")}</button></footer>
    </div><dialog id="modal"></dialog><div id="toast" role="status"></div>`;
  document
    .querySelectorAll("[data-workspace-tab]")
    .forEach((b) => (b.onclick = () => navigate(b.dataset.workspaceTab)));
  const mode = document.querySelector("#workflow-mode");
  mode.onclick = () =>
    window.FunkLabWorkflow.setComplete(!window.FunkLabWorkflow.complete);
  window.addEventListener("funklab-workflow", ({ detail }) => {
    mode.textContent = detail.complete ? "Vista completa" : "Vista sencilla";
    mode.setAttribute("aria-pressed", String(detail.complete));
    mode.setAttribute(
      "aria-label",
      detail.complete ? "Cambiar a vista sencilla" : "Cambiar a vista completa",
    );
  });
  bindShell();
  window.FunkLabMusic.mount();
  renderHome();
}
function card(t) {
  const info = {
    character: [
      "Ajusta animaciones, offsets e iconos.",
      "Importa PNG, XML y JSON; exporta tu personaje o mod ZIP.",
    ],
    notes: [
      "Diseña notas, sustains y splashes.",
      "Personaliza colores, prueba la skin y exporta PNG, XML o ZIP.",
    ],
    stages: [
      "Crea escenarios con capas, personajes y efectos.",
      "Importa recursos; guarda .funklab y exporta JSON, Lua o ZIP.",
    ],
    hud: [
      "Edita notas, iconos, barras e imágenes por capas.",
      "Anima imágenes, añade shaders y exporta tu HUD para Psych Engine.",
    ],
    sprites: [
      "Organiza imágenes y crea tu atlas.",
      "Importa fotogramas o spritesheets; exporta PNG/XML, JSON o FLA.",
    ],
  }[t.id];
  return `<article class="tool-card ${t.color}"><div class="card-art" role="img" aria-label="Vista del editor ${t.label}">${preview(t)}</div><div class="tool-content"><span class="studio-card-category">${t.tag}</span><h3>${t.name}</h3><p>${info[0]}</p><p class="tool-detail">${info[1]}</p></div></article>`;
}
function renderHome() {
  const main = document.querySelector("#main");
  main.className = "dashboard studio-home";
  main.innerHTML = `<section class="intro"><div class="intro-copy"><span class="studio-eyebrow">FUNKLAB · ESTUDIO CREATIVO</span><h1>De una idea<br>a tu próximo mod.</h1><p>Personajes, notas, escenarios y HUD.<br>Un mismo espacio para darles forma.</p><span class="home-note">Elige un editor arriba. Exporta tus archivos antes de cerrar.</span></div><div class="intro-art" aria-hidden="true"><img class="intro-gf" src="./public/fnf/gf.png" alt="" decoding="async"><img class="intro-bf" src="./public/fnf/bf.png" alt="" decoding="async"></div></section><section class="tools-section" aria-label="Qué puedes hacer en FunkLab"><div class="tool-grid">${tools.map(card).join("")}</div></section>`;
}
function setActiveTab(id) {
  document
    .querySelectorAll("[data-nav]")
    .forEach((el) => el.classList.toggle("active", el.dataset.nav === id));
  document.querySelectorAll("[data-workspace-tab]").forEach((el) => {
    el.classList.toggle("active", el.dataset.workspaceTab === id);
    if (el.dataset.workspaceTab === id) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
}
let cancelEditorEntry = () => {};
function parkEditors() {
  cancelEditorEntry();
  cancelEditorEntry = () => {};
  for (const el of editorSessions.values()) {
    el.hidden = true;
    el.remove();
  }
}
function navigate(id) {
  if (tools.some((t) => t.id === id)) {
    openTool(id);
    return;
  }
  parkEditors();
  current = id;
  setActiveTab(id);
  renderHome();
}
function openTool(id) {
  const t = tools.find((t) => t.id === id);
  if (!t) return;
  parkEditors();
  current = id;
  setActiveTab(id);
  const main = document.querySelector("#main");
  main.className = "editor-main";
  main.innerHTML = "";
  let editor = editorSessions.get(id);
  if (!editor) {
    editor = document.createElement("funk-editor");
    editor.dataset.editor = id;
    editorSessions.set(id, editor);
  }
  editor.hidden = false;
  // Install listeners before connecting: an already-cached engine can be ready immediately.
  showEditorEntry(main, editor, t);
  main.append(editor);
}
function showEditorEntry(main, editor, tool) {
  const overlay = document.createElement("div");
  overlay.className = "editor-entry";
  overlay.innerHTML = `<div class="editor-entry-card" role="status" aria-live="polite"><span class="editor-entry-icon">${icon(tool.icon)}</span><strong>${tool.name}</strong><span>Preparando tu espacio…</span><div class="editor-entry-track" role="progressbar" aria-label="Cargando ${tool.name}"><span></span></div></div>`;
  main.setAttribute("aria-busy", "true");
  editor.inert = true;
  main.append(overlay);
  let timer;
  let finished = false;
  const started = performance.now();
  const cleanup = () => {
    finished = true;
    clearTimeout(timer);
    editor.removeEventListener("editor-ready", finish);
    editor.removeEventListener("editor-error", finish);
    overlay.remove();
    editor.inert = false;
    main.removeAttribute("aria-busy");
  };
  const finish = () => {
    if (finished) return;
    finished = true;
    // Brief, consistent transition on every entry; no invented download percentages.
    timer = setTimeout(
      () => {
        overlay.classList.add("is-ready");
        timer = setTimeout(cleanup, 120);
      },
      Math.max(0, 240 - (performance.now() - started)),
    );
  };
  editor.addEventListener("editor-ready", finish, { once: true });
  editor.addEventListener("editor-error", finish, { once: true });
  cancelEditorEntry = cleanup;
  if (editor.ready || editor.failed) finish();
}
window.openTool = openTool;
function bindHelp() {
  document
    .querySelectorAll("[data-help]")
    .forEach((b) => (b.onclick = () => help(b.dataset.help)));
}
function bindShell() {
  document.querySelector(".brand").onclick = (e) => {
    e.preventDefault();
    navigate("home");
  };
  document.querySelector("#open-search").onclick = showSearch;
  bindHelp();
  const modal = document.querySelector("#modal");
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.close();
  });
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "k") {
      e.preventDefault();
      showSearch();
    }
  });
}
function showModal(html) {
  const modal = document.querySelector("#modal");
  modal.innerHTML = `<button class="modal-close" aria-label="Cerrar">${icon("close")}</button>${html}`;
  modal.querySelector(".modal-close").onclick = () => modal.close();
  if (!modal.open) modal.showModal();
  return modal;
}
function showSearch() {
  const modal = showModal(
    `<div class="modal-eyebrow">TU CAJA DE HERRAMIENTAS</div><h2>¿Qué vamos a crear?</h2><label class="modal-search">${icon("search")}<input id="search-input" placeholder="Buscar personajes, notas, atlas, HUD…" autocomplete="off"></label><div id="search-results"></div><p class="modal-hint">Todo funciona en tu navegador. Sin instalaciones.</p>`,
  );
  function results() {
    const items = tools.filter((t) =>
      (t.name + " " + t.desc + " " + t.label + " " + t.formats.join(" "))
        .toLowerCase()
        .includes(query.toLowerCase()),
    );
    document.querySelector("#search-results").innerHTML =
      items
        .map(
          (t) =>
            `<button class="search-result" data-search-open="${t.id}"><span class="recent-icon ${t.color}">${icon(t.icon)}</span><span><strong>${t.name}</strong><small>${t.label}</small></span>${icon("arrow")}</button>`,
        )
        .join("") ||
      '<p class="no-results">No encontramos esa herramienta. Prueba con “notas” o “sprites”.</p>';
    modal.querySelectorAll("[data-search-open]").forEach(
      (b) =>
        (b.onclick = () => {
          modal.close();
          openTool(b.dataset.searchOpen);
        }),
    );
  }
  query = "";
  results();
  const input = modal.querySelector("input");
  input.oninput = () => {
    query = input.value;
    results();
  };
  input.focus();
}
function help(type) {
  const local = type === "local",
    editor = type === "editor";
  showModal(
    `<div class="modal-eyebrow">${local ? "HECHO PARA TI" : "BIENVENIDO AL LABORATORIO"}</div><h2>${local ? "Tu espacio es privado." : editor ? "Antes de darle al play." : "Tu laboratorio de creación."}</h2><p class="help-intro">${local ? "No necesitas una cuenta: tus archivos se procesan directamente en este dispositivo." : "FunkLab reúne tus editores de Friday Night Funkin’ en un solo lugar, sin instalaciones ni registros."}</p><div class="help-steps">${tools.map((t, i) => `<div><span class="recent-icon ${t.color}">${icon(t.icon)}</span><section><strong>${t.name}</strong><p>${["Importa tu spritesheet PNG y XML, configura las animaciones y offsets, y exporta el JSON de tu personaje.", "Sube tus imágenes, personaliza notas y splashes, prueba el resultado y exporta tu skin en ZIP.", "Importa imágenes, un spritesheet o un atlas. Ordena tus fotogramas y exporta PNG, XML o FLA.", "Importa un escenario o crea sus capas, ajusta personajes y efectos, y exporta JSON, Lua, ZIP o tu proyecto .psychstage."][i]}</p></section></div>`).join("")}</div><div class="help-notice">${icon("shield")}<p><strong>Recuerda exportar tu trabajo.</strong><br>Las sesiones se conservan al cambiar de pestaña, pero no al cerrar o recargar la web. Exporta tus archivos para guardarlos.</p></div><button class="primary-button modal-done">Entendido ${icon("check")}</button>`,
  ).querySelector(".modal-done").onclick = () =>
    document.querySelector("#modal").close();
}
window.addEventListener("beforeunload", (e) => {
  if (editorSessions.size) {
    e.preventDefault();
    e.returnValue = "";
  }
});
shell();

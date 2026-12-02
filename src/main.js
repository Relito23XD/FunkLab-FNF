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
];
function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}
let favorites = load("funklab-favorites", []),
  recent = load("funklab-recent", []),
  current = "home",
  filter = "all",
  query = "";
function save() {
  try {
    localStorage.setItem("funklab-favorites", JSON.stringify(favorites));
    localStorage.setItem("funklab-recent", JSON.stringify(recent));
  } catch {
    // Storage may be blocked for local files or in private browsing.
    // Keep the workspace functional with in-memory preferences.
  }
}
const mascot = (color = "#b9a4e2") =>
  `<svg viewBox="0 0 160 170" fill="none" xmlns="http://www.w3.org/2000/svg"><ellipse cx="84" cy="155" rx="55" ry="8" fill="#000" opacity=".2"/><path d="m43 119-16 20 30 4 15-17m28-6 22 19-28 7-12-19" fill="#dddde0" stroke="#222025" stroke-width="5" stroke-linejoin="round"/><path d="M44 72c-19-50 62-73 77-23 6 17 2 38-1 50l12 28-25-5-17 12-18-13-29 4 7-29z" fill="${color}" stroke="#222025" stroke-width="5" stroke-linejoin="round"/><path d="M50 63c-3-39 58-53 65-10" stroke="#222025" stroke-width="10"/><path d="m43 61-7 3 4 25 13-1-1-26zm74-10 10 1 3 25-12 3z" fill="#d5f59c" stroke="#222025" stroke-width="5"/><path d="m64 65 13 7-13 5m37-18-11 10 13 1" stroke="#222025" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M76 88q14 10 26-4l-3 16-18 1z" fill="#222025"/><path d="m51 96-17 4-9-12-9 7 13 22 25-5m58-21 19-5 2 13-16 10" fill="${color}" stroke="#222025" stroke-width="5" stroke-linejoin="round"/><rect x="130" y="69" width="13" height="33" rx="6" transform="rotate(-16 130 69)" fill="#343438" stroke="#222025" stroke-width="4"/><circle cx="133" cy="65" r="12" fill="#b7bbc1" stroke="#222025" stroke-width="4"/><path d="m124 63 15 4m-13-10 16 5" stroke="#55545d" stroke-width="2"/></svg>`;
const arrow = (color, rotation = 0) =>
  `<svg viewBox="0 0 90 90" style="--rotation:${rotation}deg" class="note-arrow"><path d="M34 78V44H12L45 10l33 34H56v34z" fill="${color}" stroke="#202623" stroke-width="8" stroke-linejoin="round"/><path d="M39 65V39H26l19-20 19 20H51v26" fill="none" stroke="white" stroke-opacity=".55" stroke-width="4"/></svg>`;
function preview(t) {
  if (t.id === "character")
    return `<div class="preview character-preview"><span class="preview-label">idle <i></i> 24 FPS</span><div class="crosshair"></div><div class="mascot">${mascot()}</div><div class="mini-frames">${Array.from({ length: 7 }, (_, i) => `<span class="${i === 2 ? "selected" : ""}">${mascot()}<small>0${i + 1}</small></span>`).join("")}</div><span class="preview-chip">${icon("user")} boyfriend.json</span></div>`;
  if (t.id === "notes")
    return `<div class="preview notes-preview"><div class="note-guides"><i></i><i></i><i></i><i></i></div><div class="note-row">${arrow("#cc8de5", -90)}${arrow("#7adbe3", 180)}${arrow("#a8e77b")}${arrow("#f08393", 90)}</div><div class="sustain one"></div><div class="sustain two"></div><span class="preview-label">4 DIRECCIONES · INFINITAS POSIBILIDADES</span><span class="hit-spark">${icon("spark")}</span><span class="preview-chip">${icon("notes")} Tu ritmo. Tu skin.</span></div>`;
  return `<div class="preview sprites-preview"><div class="sprite-sheet">${Array.from({ length: 12 }, (_, i) => `<div><span>${mascot("#e6b879")}</span><small>idle${String(i).padStart(4, "0")}</small></div>`).join("")}</div><span class="atlas-size">512 × 512</span><span class="preview-chip">${icon("layers")} Todo encaja.</span></div>`;
}
function navItem(id, label, ico, badge = "") {
  return `<button class="nav-item ${current === id ? "active" : ""}" data-nav="${id}">${icon(ico)}<span>${label}</span>${badge ? `<small>${badge}</small>` : ""}</button>`;
}
function shell() {
  document.querySelector("#app").innerHTML =
    `<aside class="sidebar"><a class="brand" href="#" aria-label="FunkLab inicio"><img src="./public/favicon.svg" alt=""><span>funklab<span class="brand-dot">.</span></span><b>BETA</b></a><div class="workspace-label"><span class="workspace-avatar">F</span><div>Mi espacio creativo<small>Friday Night Funkin’ tools</small></div><span class="workspace-chevron">⌄</span></div><div class="nav-caption">WORKSPACE</div><nav>${navItem("home", "Inicio", "home")}${navItem("all", "Todas las herramientas", "grid", "3")}${navItem("favorites", "Favoritos", "star")}<div class="nav-caption tools-caption">HERRAMIENTAS</div>${tools.map((t) => navItem(t.id, t.label, t.icon)).join("")}</nav><div class="sidebar-bottom"><div class="local-card"><span class="local-symbol">${icon("shield")}</span><strong>Tu creatividad. Tus archivos.</strong><p>Todo se procesa en tu navegador.<br>Sin subir nada. Sin límites.</p><span><i></i> 100% local y gratuito</span></div><button class="nav-item" data-help="guide">${icon("help")}<span>Ayuda y documentación</span>${icon("external")}</button><div class="sidebar-footer"><span class="tiny-logo">f.</span><span>Hecho para la comunidad FNF</span><span class="version">v1.0</span></div></div></aside><div class="app-body"><header class="topbar"><div class="breadcrumb"><button id="mobile-menu" aria-label="Abrir menú">☰</button><span>Workspace</span>${icon("chevron")}<strong id="breadcrumb-name">Inicio</strong></div><button class="search-button" id="open-search">${icon("search")}<span>Buscar herramientas...</span><kbd>⌘ K</kbd></button><div class="top-actions"><span class="online-dot"></span><span>Todos los sistemas listos</span><div class="top-divider"></div><button class="avatar" data-help="local" aria-label="Información de mi espacio local">FL</button></div></header><main id="main"></main><footer class="main-footer"><span>Menos complicaciones. Más creación.</span><span>Hecho con ${icon("notes")} para Friday Night Funkin’<b>·</b>FunkLab © ${new Date().getFullYear()}</span></footer></div><dialog id="modal"></dialog><div id="toast" role="status"></div>`;
  bindShell();
  renderHome();
}
function card(t) {
  return `<article class="tool-card ${t.color}"><button class="card-preview-button" data-open="${t.id}" aria-label="Abrir ${t.name}">${preview(t)}</button><div class="tool-content"><div class="card-kicker"><span>${icon(t.icon)} ${t.tag}</span><button class="favorite ${favorites.includes(t.id) ? "is-favorite" : ""}" data-favorite="${t.id}" aria-label="${favorites.includes(t.id) ? "Quitar de" : "Añadir a"} favoritos: ${t.name}" aria-pressed="${favorites.includes(t.id)}">${icon("star")}</button></div><h3><button data-open="${t.id}">${t.name}</button></h3><p>${t.desc}</p><div class="tool-card-bottom"><div class="formats">${t.formats.map((x) => `<span>${x}</span>`).join("")}</div><button class="open-tool" data-open="${t.id}" aria-label="Abrir ${t.name}">${icon("arrow")}</button></div></div></article>`;
}
function renderHome() {
  let fav = current === "favorites",
    all = current === "all";
  document.querySelector("#breadcrumb-name").textContent = fav
    ? "Favoritos"
    : all
      ? "Todas las herramientas"
      : "Inicio";
  document.querySelector("#main").className = "dashboard";
  document.querySelector("#main").innerHTML =
    `<div class="page-heading"><div><div class="eyebrow"><span></span> TU LABORATORIO CREATIVO</div><h1>${fav ? "Tus herramientas favoritas" : all ? "Todo lo que necesitas, aquí." : "Un buen mod empieza con una idea."}</h1><p>${fav ? "Guarda tus herramientas más usadas y tenlas siempre a mano." : "Las herramientas para hacerla realidad, en un solo lugar."}</p></div><span class="heading-sticker">LET’S MAKE<br><b>SOME NOISE!</b><svg viewBox="0 0 50 25"><path d="M3 10q20 20 43-3m-10 0h11v11"/></svg></span></div>${!fav && !all ? `<section class="hero"><div class="hero-text"><div class="hero-badge"><span>${icon("spark")}</span> MENOS SETUP. MÁS FUNKIN’.</div><h2>Tu próximo mod<br>empieza <span>aquí<svg viewBox="0 0 210 15"><path d="M3 9Q95-2 205 6M12 14Q120 4 192 11"/></svg></span><em>.</em></h2><p>Crea personajes, diseña tus notas y construye tus spritesheets.<br>Sin instalaciones. Sin vueltas. A tu ritmo.</p><button class="primary-button" id="start-creating">Empezar a crear ${icon("arrow")}</button><span class="hero-footnote">Gratis. En tu navegador. Hecho para ti.</span></div><div class="hero-art" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><span class="art-plus plus-one">${icon("spark")}</span><span class="art-plus plus-two">+</span><span class="art-scribble">MAKE IT<br>FUNKY.</span><div class="hero-note note-left">${arrow("#d6b0f0", -90)}</div><div class="hero-note note-up">${arrow("#c7f49c")}</div><div class="hero-note note-right">${arrow("#97d8db", 90)}</div><div class="art-bars">${[15, 28, 43, 24, 60, 83, 51, 101, 67, 39, 71, 43, 23, 39, 19].map((h) => `<i style="height:${h}px"></i>`).join("")}</div><span class="art-coordinate">CREATIVITY: UNLIMITED ↗</span></div><div class="hero-index">01 / CREATE WITHOUT LIMITS</div></section>` : ""}<section class="tools-section" id="tools"><div class="section-heading"><div><h2>${fav ? "Hechas para tu workflow" : "Abre una herramienta. Desata una idea."}</h2><p>Tres editores, infinitas posibilidades. ¿Qué vas a crear hoy?</p></div><span class="tool-count">${fav ? favorites.length : 3} herramientas ${icon("grid")}</span></div><div class="filter-row"><div class="filter-tabs"><button data-filter="all" class="${filter === "all" ? "selected" : ""}">Todas <span>3</span></button><button data-filter="character" class="${filter === "character" ? "selected" : ""}">Personajes</button><button data-filter="notes" class="${filter === "notes" ? "selected" : ""}">Notas</button><button data-filter="sprites" class="${filter === "sprites" ? "selected" : ""}">Sprites y atlas</button></div><span class="browser-label">${icon("check")} Listas para tu navegador</span></div><div class="tool-grid">${
      tools
        .filter(
          (t) =>
            (!fav || favorites.includes(t.id)) &&
            (filter === "all" || filter === t.id),
        )
        .map(card)
        .join("") ||
      `<div class="empty-state">${icon("star")}<h3>Aquí empieza tu colección</h3><p>Pulsa la estrella de una herramienta para guardarla en favoritos.</p><button class="secondary-button" data-nav="all">Explorar herramientas ${icon("arrow")}</button></div>`
    }</div></section><section class="recent-section"><div class="section-heading"><div class="recent-title">${icon("clock")}<h2>Tu actividad reciente</h2></div>${recent.length ? '<button class="text-button" id="clear-recent">Limpiar historial</button>' : '<span class="subtle">Tu siguiente gran idea te está esperando</span>'}</div>${
      recent.length
        ? `<div class="recent-list">${recent
            .map((r) => {
              let t = tools.find((t) => t.id === r.id);
              return `<button class="recent-item" data-open="${t.id}"><span class="recent-icon ${t.color}">${icon(t.icon)}</span><span><strong>${t.name}</strong><small>Volver al editor · Los archivos se importan en cada sesión</small></span><time>${new Date(r.at).toLocaleDateString("es", { day: "numeric", month: "short" })}</time>${icon("arrow")}</button>`;
            })
            .join("")}</div>`
        : `<div class="recent-empty"><span class="empty-folder">${icon("folder")}</span><div><strong>Un lienzo en blanco, mil posibilidades.</strong><p>Las herramientas que abras aparecerán aquí para que vuelvas más rápido.</p></div><button class="text-button" id="first-project">Crear algo nuevo ${icon("arrow")}</button></div>`
    }</section><section class="bottom-banner"><span class="banner-icon">${icon("spark")}</span><div><strong>De la primera nota al último fotograma.</strong><p>Un solo espacio para todo tu proceso creativo.</p></div><button class="text-button" data-help="guide">Conoce FunkLab ${icon("arrow")}</button></section>`;
  bindContent();
}
function navigate(id) {
  document.querySelector(".sidebar").classList.remove("mobile-open");
  if (tools.some((t) => t.id === id)) {
    openTool(id);
    return;
  }
  if (
    document.querySelector("#editor-frame") &&
    !confirm(
      "¿Volver al inicio? Exporta tus cambios antes de salir del editor.",
    )
  )
    return;
  current = id;
  filter = "all";
  document
    .querySelectorAll("[data-nav]")
    .forEach((el) => el.classList.toggle("active", el.dataset.nav === id));
  renderHome();
  window.scrollTo(0, 0);
}
function openTool(id) {
  if (
    document.querySelector("#editor-frame") &&
    !confirm(
      "¿Cambiar de herramienta? Exporta primero los cambios que quieras conservar.",
    )
  )
    return;
  const t = tools.find((t) => t.id === id);
  recent = [{ id, at: Date.now() }, ...recent.filter((r) => r.id !== id)].slice(
    0,
    3,
  );
  save();
  current = id;
  document.querySelector("#breadcrumb-name").textContent = t.name;
  document
    .querySelectorAll("[data-nav]")
    .forEach((el) => el.classList.toggle("active", el.dataset.nav === id));
  const main = document.querySelector("#main");
  main.className = "editor-main";
  main.innerHTML = `<div class="editor-top"><button class="secondary-button" id="back-home">← Volver al inicio</button><span>${icon(t.icon)}<strong>${t.name}</strong></span><button class="text-button" data-help="editor">${icon("help")} Antes de empezar</button></div><iframe id="editor-frame" title="${t.name}" src="./Editores%20Web%20FNF/${encodeURIComponent(t.file)}"></iframe>`;
  document.querySelector("#back-home").onclick = () => navigate("home");
  bindHelp();
  window.scrollTo(0, 0);
}
function bindContent() {
  document
    .querySelectorAll("[data-open]")
    .forEach((b) => (b.onclick = () => openTool(b.dataset.open)));
  document.querySelectorAll("[data-filter]").forEach(
    (b) =>
      (b.onclick = () => {
        filter = b.dataset.filter;
        renderHome();
      }),
  );
  document.querySelectorAll("[data-favorite]").forEach(
    (b) =>
      (b.onclick = () => {
        let id = b.dataset.favorite;
        favorites = favorites.includes(id)
          ? favorites.filter((x) => x !== id)
          : [...favorites, id];
        save();
        renderHome();
      }),
  );
  document
    .querySelectorAll("main [data-nav]")
    .forEach((b) => (b.onclick = () => navigate(b.dataset.nav)));
  document.querySelector("#start-creating")?.addEventListener("click", () => {
    document
      .querySelector("#tools")
      .scrollIntoView({ behavior: "smooth", block: "start" });
    document
      .querySelector('[data-open="character"]')
      .focus({ preventScroll: true });
  });
  document
    .querySelector("#first-project")
    ?.addEventListener("click", () => showSearch());
  document.querySelector("#clear-recent")?.addEventListener("click", () => {
    recent = [];
    save();
    renderHome();
  });
  bindHelp();
}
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
  document
    .querySelectorAll(".sidebar [data-nav]")
    .forEach((b) => (b.onclick = () => navigate(b.dataset.nav)));
  document.querySelector("#open-search").onclick = showSearch;
  document.querySelector("#mobile-menu").onclick = () =>
    document.querySelector(".sidebar").classList.toggle("mobile-open");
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
    `<div class="modal-eyebrow">TU CAJA DE HERRAMIENTAS</div><h2>¿Qué vamos a crear?</h2><label class="modal-search">${icon("search")}<input id="search-input" placeholder="Buscar personajes, notas, atlas…" autocomplete="off"></label><div id="search-results"></div><p class="modal-hint">Todo funciona en tu navegador. Sin instalaciones.</p>`,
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
    `<div class="modal-eyebrow">${local ? "HECHO PARA TI" : "BIENVENIDO AL LABORATORIO"}</div><h2>${local ? "Tu espacio es privado." : editor ? "Antes de darle al play." : "Una idea. Tres formas de crear."}</h2><p class="help-intro">${local ? "No necesitas una cuenta: tus archivos se procesan directamente en este dispositivo." : "FunkLab reúne tus editores de Friday Night Funkin’ en un solo lugar, sin instalaciones ni registros."}</p><div class="help-steps">${tools.map((t, i) => `<div><span class="recent-icon ${t.color}">${icon(t.icon)}</span><section><strong>${t.name}</strong><p>${["Importa tu spritesheet PNG y XML, configura las animaciones y offsets, y exporta el JSON de tu personaje.", "Sube tus imágenes, personaliza notas y splashes, prueba el resultado y exporta tu skin en ZIP.", "Importa imágenes, un spritesheet o un atlas. Ordena tus fotogramas y exporta PNG, XML o FLA."][i]}</p></section></div>`).join("")}</div><div class="help-notice">${icon("shield")}<p><strong>Recuerda exportar tu trabajo.</strong><br>Los cambios de los editores no se guardan al salir. Solo los favoritos y accesos recientes se guardan en este navegador.</p></div><button class="primary-button modal-done">Entendido ${icon("check")}</button>`,
  ).querySelector(".modal-done").onclick = () =>
    document.querySelector("#modal").close();
}
window.addEventListener("beforeunload", (e) => {
  if (document.querySelector("#editor-frame")) {
    e.preventDefault();
    e.returnValue = "";
  }
});
shell();

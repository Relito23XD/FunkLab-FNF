/* Progressive disclosure only: move real controls, never clone engines or project state. */
(() => {
  let complete = false;
  const hosts = new Set();
  const states = new WeakMap();
  const state = (host) => {
    if (!states.has(host)) states.set(host, new Map());
    return states.get(host);
  };
  function group(host, parent, nodes, title, key, open = false, menu = false) {
    nodes = nodes.filter(Boolean);
    if (
      !parent ||
      !nodes.length ||
      parent.querySelector(`:scope > [data-workflow-group="${key}"]`)
    )
      return;
    const d = document.createElement("details");
    d.className = menu ? "workflow-menu" : "workflow-group";
    d.dataset.workflowGroup = key;
    d.dataset.workflowDefault = String(open);
    d.open = state(host).get(key) ?? (complete || open);
    const summary = document.createElement("summary");
    summary.textContent = title;
    const content = document.createElement("div");
    content.className = "workflow-content";
    parent.insertBefore(d, nodes[0]);
    d.append(summary, content);
    nodes.forEach((n) => content.append(n));
    d.addEventListener("toggle", () => state(host).set(key, d.open));
    if (menu)
      d.addEventListener("click", (e) => {
        if (!complete && e.target.closest("button")) d.open = false;
      });
    return d;
  }
  function section(host, s, key, open) {
    if (!s || s.querySelector(":scope > details.workflow-group")) return;
    const h = s.querySelector(":scope > h3");
    if (!h) return;
    const title = h.textContent.replace("⌄", "").trim();
    h.hidden = true;
    group(
      host,
      s,
      [...s.children].filter((c) => c !== h),
      title,
      key,
      open,
    );
  }
  function hint(parent, title, text) {
    if (!parent || parent.querySelector(":scope > .workflow-hint")) return;
    const p = document.createElement("p");
    p.className = "workflow-hint";
    const strong = document.createElement("strong");
    strong.textContent = title;
    const span = document.createElement("span");
    span.textContent = text;
    p.append(strong, span);
    parent.prepend(p);
  }
  function refresh(host) {
    const r = host.shadowRoot;
    if (!r) return;
    if (host.dataset.editor === "hud") {
      const props = r.querySelector(".hud-properties");
      if (props)
        for (const title of [
          "Código del elemento",
          "Shader de selección",
          "Efectos globales",
          "Movimiento en bucle",
        ]) {
          const h = [...props.querySelectorAll(":scope > h3")].find(
            (h) => h.textContent === title,
          );
          if (!h) continue;
          const nodes = [h];
          let n = h.nextElementSibling;
          while (n && n.tagName !== "H3") {
            nodes.push(n);
            n = n.nextElementSibling;
          }
          group(
            host,
            props,
            nodes,
            title === "Código del elemento"
              ? "Lua del elemento"
              : title === "Shader de selección"
                ? "Shader del elemento"
                : title,
            `hud-${title}`,
          );
          h.hidden = true;
          const d = h.closest("details");
          const active =
            nodes.some((n) => /Editar| •/.test(n.textContent)) ||
            (d?.querySelector('[data-prop="motion"]')?.value &&
              d.querySelector('[data-prop="motion"]').value !== "none");
          if (d && active) {
            const badge = document.createElement("small");
            badge.className = "workflow-badge";
            badge.textContent = "Con ajustes";
            d.querySelector("summary").append(badge);
          }
        }
    }
  }
  function enhance(host) {
    hosts.add(host);
    host.dataset.uiMode = complete ? "complete" : "simple";
    const r = host.shadowRoot,
      $ = (s) => r.querySelector(s),
      key = host.dataset.editor;
    if (["character", "sprites"].includes(key)) {
      const header = $(key === "character" ? ".workspace-bar" : ".topbar");
      const title = document.createElement("span");
      title.className = "studio-tool-label";
      title.textContent = key === "character" ? "Personajes" : "Sprites";
      header.prepend(title);
    }
    if (key === "character") {
      const left = $(".left-panel");
      host.dataset.characterList = "animations";
      for (const n of left.querySelectorAll(
        ":scope > .library-title,:scope > .search,:scope > .catalog-filters,:scope > #library,:scope > #import",
      ))
        n.classList.add("workflow-character-library");
      for (const n of left.querySelectorAll(
        ":scope > .animation-heading,:scope > #animations",
      ))
        n.classList.add("workflow-character-animations");
      const tabs = document.createElement("div");
      tabs.className = "workflow-list-tabs";
      tabs.setAttribute("role", "group");
      tabs.setAttribute("aria-label", "Qué quieres editar");
      tabs.innerHTML =
        '<button data-character-list="animations" aria-pressed="true">Animaciones</button><button data-character-list="characters" aria-pressed="false">Personajes</button>';
      const choose = (value) => {
        host.dataset.characterList = value;
        for (const b of tabs.querySelectorAll("button"))
          b.setAttribute(
            "aria-pressed",
            String(b.dataset.characterList === value),
          );
      };
      tabs.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (b) choose(b.dataset.characterList);
      });
      left.prepend(tabs);
      r.addEventListener(
        "keydown",
        (e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
            e.preventDefault();
            e.stopPropagation();
            choose("characters");
            if (matchMedia("(max-width:760px)").matches)
              r.querySelector('[data-panel-target="left"]')?.click();
            r.querySelector("#search").focus();
          }
        },
        true,
      );
      left.addEventListener("click", (e) => {
        if (e.target.closest("#library .character")) choose("animations");
      });
      [...r.querySelectorAll(".props > section")].forEach((s, i) =>
        section(
          host,
          s,
          `character-${i}`,
          !s.classList.contains("engine-settings") &&
            !/Cámara|fantasma/.test(s.querySelector("h3")?.textContent || ""),
        ),
      );
      const engine = $(".engine-settings");
      if (engine && engine.nextElementSibling)
        engine.parentElement.insertBefore(
          engine,
          engine.nextElementSibling.nextElementSibling,
        );
      hint(
        $(".left-panel"),
        "Elige qué editar",
        "Animaciones para probar; Personajes para cambiar o importar.",
      );
      hint(
        $(".right-panel"),
        "Ajusta la selección",
        "Abre cada grupo para ver sus opciones.",
      );
    }
    if (key === "sprites") {
      const body = $(".left .panel-body");
      const fields = (ids) =>
        ids.map((id) => $("#" + id)?.closest(".field,.check"));
      group(
        host,
        body,
        fields(["padding", "padWidth", "addChar"]),
        "Nombres y separación",
        "sprite-packing",
      );
      group(
        host,
        body,
        fields(["adobeBitmapMode"]),
        "Atlas Adobe · interpretación",
        "sprite-adobe",
      );
      group(
        host,
        body,
        fields(["iconMode", "iconsPerRow"]),
        "Hoja de iconos",
        "sprite-icons",
      );
      const toolbar = $(".toolbar");
      group(
        host,
        toolbar,
        ["set-anim", "select-all", "clone-sel", "delete-sel"].map((a) =>
          $(`.toolbar [data-act="${a}"]`),
        ),
        "Organizar selección",
        "sprite-organize",
        false,
        true,
      );
      group(
        host,
        toolbar,
        ["view-xml", "gen-fla"].map((a) => $(`.toolbar [data-act="${a}"]`)),
        "Más herramientas",
        "sprite-tools",
        false,
        true,
      );
      hint(
        $(".left"),
        "Prepara la hoja",
        "Escala, recorte y tamaño de salida.",
      );
      hint(
        $(".right"),
        "Prueba la animación",
        "Elige una animación y pulsa Reproducir.",
      );
      const name = $('.toolbar [data-act="gen-zip"]');
      if (name) name.textContent = "Exportar PNG + XML";
    }
    if (key === "notes") {
      // The real mode buttons keep their listeners; give them their own desk
      // instead of mixing navigation with file/project actions.
      const modes = document.createElement("div");
      modes.className = "studio-notes-modes";
      const label = document.createElement("strong");
      label.textContent = "Biblioteca";
      modes.append(label, $(".view-nav"));
      $(".topbar").after(modes);
      const name = document.createElement("span");
      name.className = "studio-tool-label";
      name.textContent = "Notas";
      $(".topbar").prepend(name);
      group(
        host,
        $(".view-nav"),
        ["pixelNote", "pixelSplash"].map((v) => $(`[data-view="${v}"]`)),
        "Pixel",
        "notes-pixel",
        false,
        true,
      );
      const edit = $('[data-view="edit"] span');
      if (edit) edit.textContent = "Notas";
      const title = $("#pieces");
      if (title) title.textContent = "Elige una pieza";
      const intro = $(".workspace-heading p");
      if (intro)
        intro.textContent =
          "Toca una flecha o un efecto; sus ajustes aparecen en Propiedades.";
      const title2 = $(".inspector .panel-title");
      if (title2) title2.textContent = "Edita la pieza";
    }
    if (key === "hud") {
      group(
        host,
        $(".hud-actions"),
        ["lua", "reset-hud"].map((a) => $(`[data-action="${a}"]`)),
        "Más herramientas",
        "hud-tools",
        false,
        true,
      );
      group(
        host,
        $(".hud-presets"),
        [$(".hud-reset-lines")],
        "Restablecer notas",
        "hud-resets",
      );
      const h = $(".hud-layers > .hint");
      if (h)
        h.textContent =
          "Elige una capa o tócala en el lienzo. Arrastra para moverla; edita sus medidas a la derecha.";
      refresh(host);
    }
    // Escape and outside clicks close popovers without touching project state.
    if (!host._workflowBound) {
      host._workflowBound = true;
      // Native summary/button activation must not also run canvas/game shortcuts.
      r.addEventListener(
        "keydown",
        (e) => {
          if (
            e.target.closest?.(
              ".workflow-group > summary,.workflow-menu,.workflow-list-tabs,.fl-section-heading",
            ) &&
            [
              "Enter",
              " ",
              "ArrowLeft",
              "ArrowRight",
              "ArrowUp",
              "ArrowDown",
            ].includes(e.key)
          )
            e.stopPropagation();
        },
        true,
      );
      r.addEventListener("keydown", (e) => {
        if (!complete && e.key === "Escape")
          for (const d of r.querySelectorAll(".workflow-menu[open]")) {
            d.open = false;
            d.querySelector("summary").focus();
          }
      });
      r.addEventListener("click", (e) => {
        if (complete) return;
        for (const d of r.querySelectorAll(".workflow-menu[open]"))
          if (!e.composedPath().includes(d)) d.open = false;
      });
    }
    host.dispatchEvent(new Event("workflow-ready"));
  }
  function setComplete(value) {
    complete = !!value;
    for (const host of hosts) {
      host.dataset.uiMode = complete ? "complete" : "simple";
      for (const d of host.shadowRoot.querySelectorAll(
        ".workflow-group,.workflow-menu",
      )) {
        d.open = complete || d.dataset.workflowDefault === "true";
        state(host).set(d.dataset.workflowGroup, d.open);
      }
    }
    window.dispatchEvent(
      new CustomEvent("funklab-workflow", { detail: { complete } }),
    );
  }
  document.addEventListener("click", (e) => {
    if (complete) return;
    for (const host of hosts)
      if (!e.composedPath().includes(host))
        for (const d of host.shadowRoot.querySelectorAll(
          ".workflow-menu[open]",
        ))
          d.open = false;
  });
  window.FunkLabWorkflow = {
    enhance,
    refresh,
    setComplete,
    get complete() {
      return complete;
    },
  };
})();

/* Notes presentation only. Original controls/canvases are moved, never cloned;
   the native model, RGB pipeline, atlas generation and exports stay unchanged. */
(() => {
  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    return el;
  };
  function prepare(body) {
    body.classList.add("notes-workspace");
    const $ = (s) => body.querySelector(s);
    const toolbar = node("div", "notes-modebar");
    toolbar.append(
      node("strong", "notes-mode-label", "Espacio de trabajo"),
      $(".view-nav"),
    );
    const select = node("select", "notes-mobile-view");
    select.setAttribute("aria-label", "Vista de Notas");
    for (const button of toolbar.querySelectorAll("[data-view]")) {
      const option = document.createElement("option");
      option.value = button.dataset.view;
      option.textContent = {
        edit: "Notas",
        splash: "Splash",
        pixelNote: "Notas pixel",
        pixelSplash: "Splash pixel",
        play: "Prueba en juego",
        atlas: "Atlas y exportación",
        help: "Guía de instalación",
      }[option.value];
      select.append(option);
    }
    toolbar.append(select);
    $(".topbar").prepend(node("strong", "notes-brand", "Notas"));
    $(".topbar").after(toolbar);
    const rail = node("aside", "notes-state-rail");
    rail.setAttribute("aria-label", "Estados de las notas");
    rail.append(
      node("h2", "", "Piezas"),
      node("p", "notes-muted", "Elige el estado que quieres editar."),
      node("div", "notes-state-list"),
      node("div", "notes-row-tools"),
    );
    $(".edit-layout").prepend(rail);
    const matrixTitle = $("#matrixTitle");
    matrixTitle.classList.add("notes-active-state");
    matrixTitle.textContent = "Preparando piezas…";
    $(".matrix-wrap").setAttribute(
      "aria-label",
      "Cuatro direcciones de la pieza seleccionada",
    );
    $(".matrix-footer").textContent =
      "Selecciona una dirección para editar su imagen, tamaño y color.";
    $(".inspector .panel-title").textContent = "Propiedades de la pieza";
    const previewLabel = node("div", "notes-preview-label", "Vista previa");
    const background = node(
      "button",
      "notes-preview-background",
      "Fondo claro",
    );
    background.type = "button";
    background.setAttribute("aria-pressed", "false");
    background.onclick = () => {
      const light = $(".inspector-preview").classList.toggle(
        "notes-preview-light",
      );
      background.textContent = light ? "Fondo oscuro" : "Fondo claro";
      background.setAttribute("aria-pressed", String(light));
    };
    previewLabel.append(background);
    $(".inspector-preview").before(previewLabel);
  }
  function enhance(host, pages) {
    const root = host.shadowRoot,
      $ = (s) => root.querySelector(s);
    const matrix = $("#matrix"),
      list = $(".notes-state-list"),
      rowTools = $(".notes-row-tools");
    let rows = [],
      cards = [],
      active = 0;
    const selectState = (index, edit = false) => {
      if (!rows.length) return;
      active = Math.max(0, Math.min(index, rows.length - 1));
      cards.forEach((card) => {
        card.hidden = +card.dataset.notePart !== active;
      });
      rows.forEach((row, i) => {
        row.hidden = i !== active;
      });
      [...list.children].forEach((button, i) =>
        button.setAttribute("aria-pressed", String(i === active)),
      );
      $(".notes-active-state").textContent =
        rows[active].querySelector("h3").textContent;
      if (edit) {
        const selected = cards.find(
          (card) => card.getAttribute("aria-pressed") === "true",
        );
        const lane = selected?.dataset.noteLane || "0";
        cards
          .find(
            (card) =>
              +card.dataset.notePart === active &&
              card.dataset.noteLane === lane,
          )
          ?.click();
        // Choosing a state is navigation, not a request to open mobile properties.
        root.querySelector('[data-panel-target="canvas"]')?.click();
      }
    };
    const syncSelection = () => {
      const selected = cards.find(
        (card) => card.getAttribute("aria-pressed") === "true",
      );
      if (selected) selectState(+selected.dataset.notePart);
    };
    const observer = new MutationObserver((records) => {
      if (records.some((r) => r.type === "childList" && r.target === matrix))
        build();
      else syncSelection();
    });
    const observe = () =>
      observer.observe(matrix, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["aria-pressed"],
      });
    function build() {
      const children = [...matrix.children];
      if (!children.some((el) => el.classList.contains("rowhead"))) return;
      observer.disconnect();
      const headers = children.filter((el) =>
        el.classList.contains("lanehead"),
      );
      rows = children.filter((el) => el.classList.contains("rowhead"));
      cards = children.filter((el) => el.classList.contains("card"));
      list.replaceChildren();
      rows.forEach((row, i) => {
        const button = node(
          "button",
          "notes-state-button",
          row.querySelector("h3").textContent,
        );
        button.type = "button";
        button.onclick = () => selectState(i, true);
        list.append(button);
      });
      rowTools.replaceChildren(...rows);
      const lanes = headers.map((header, lane) => {
        const column = node("section", "notes-lane");
        column.setAttribute(
          "aria-label",
          header.querySelector("h3").textContent,
        );
        column.append(header);
        cards.forEach((card, index) => {
          card.dataset.notePart = String(Math.floor(index / 4));
          card.dataset.noteLane = String(index % 4);
          if (index % 4 === lane) column.append(card);
        });
        return column;
      });
      matrix.replaceChildren(...lanes);
      syncSelection();
      observe();
    }
    observe();
    build();
    const select = $(".notes-mobile-view");
    select.onchange = () => $(`[data-view="${select.value}"]`).click();
    const syncView = () => {
      const current = $('.view-nav [aria-current="page"]');
      if (current) select.value = current.dataset.view;
      host.dataset.notesView = select.value;
    };
    new MutationObserver(syncView).observe($(".view-nav"), {
      attributes: true,
      subtree: true,
      attributeFilter: ["aria-current"],
    });
    syncView();
    // On small screens, frames open above their dock instead of shrinking
    // the four direction cards into unusable slivers.
    const timeline = $("#splashTimeline");
    const dock = node("div", "notes-timeline-dock");
    const toggle = node(
      "button",
      "notes-timeline-toggle",
      "Fotogramas del splash",
    );
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", "splashTimeline");
    toggle.onclick = () =>
      toggle.setAttribute(
        "aria-expanded",
        String(dock.classList.toggle("is-open")),
      );
    timeline.before(dock);
    dock.append(toggle, timeline);
    const syncTimeline = () => {
      dock.hidden = timeline.hidden;
    };
    new MutationObserver(syncTimeline).observe(timeline, {
      attributes: true,
      attributeFilter: ["hidden"],
    });
    syncTimeline();
    const warnings = $("#warnings"),
      info = node("details", "notes-export-info");
    info.append(node("summary", "", "Información de exportación"));
    warnings.before(info);
    info.append(warnings);
    pages($(".guide ol"), ":scope > li", 1, "Pasos de instalación");
    pages($("#coordTable"), "tbody tr", 4, "Coordenadas del atlas");
    pages(
      $("#splashFrames"),
      ":scope > .splash-frame",
      4,
      "Fotogramas del splash",
    );
  }
  window.FunkLabNotes = { prepare, enhance };
})();

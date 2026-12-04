/* One capture-phase router. Text fields and code editors keep native clipboard/undo.
   Object clipboards are internal to each editor: no OS clipboard permissions needed. */
(() => {
  const labels = {
    undo: "Deshacer",
    redo: "Rehacer",
    copy: "Copiar",
    cut: "Cortar",
    paste: "Pegar",
    duplicate: "Duplicar",
    all: "Seleccionar todo",
    save: "Guardar proyecto",
    open: "Abrir proyecto",
    export: "Exportación",
  };
  let toastTimer;
  function notify(text) {
    let el = document.querySelector("#shortcut-status");
    if (!el) {
      el = document.createElement("div");
      el.id = "shortcut-status";
      el.setAttribute("role", "status");
      document.body.append(el);
    }
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 2200);
  }
  function help() {
    let dialog = document.querySelector("#shortcut-help");
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "shortcut-help";
      dialog.setAttribute("aria-label", "Atajos de teclado");
      dialog.innerHTML =
        '<form method="dialog"><header><h2>Atajos de teclado</h2><button aria-label="Cerrar atajos">×</button></header><dl><dt>Ctrl / ⌘ + Z</dt><dd>Deshacer</dd><dt>Ctrl / ⌘ + Shift + Z · Y</dt><dd>Rehacer</dd><dt>Ctrl / ⌘ + C · X · V</dt><dd>Copiar · Cortar · Pegar selección</dd><dt>Ctrl / ⌘ + D</dt><dd>Duplicar capas, animaciones o fotogramas</dd><dt>Ctrl / ⌘ + A</dt><dd>Seleccionar fotogramas (Sprites)</dd><dt>Ctrl / ⌘ + S · O</dt><dd>Guardar · Abrir proyecto</dd><dt>Ctrl / ⌘ + Shift + E</dt><dd>Exportación</dd><dt>?</dt><dd>Ver estos atajos</dd></dl><p>Fuera de los campos de texto: offsets en Personajes, piezas en Notas, fotogramas en Sprites y capas en Stages. El portapapeles de objetos es interno e independiente en cada editor. Dentro de un campo o del editor de código se mantienen sus atajos normales.</p></form>';
      document.body.append(dialog);
      dialog.addEventListener("click", (e) => {
        if (e.target === dialog) dialog.close();
      });
    }
    if (!dialog.open) dialog.showModal();
  }
  function journal({ read, write, key, limit = 30 }) {
    let entries = [],
      index = -1,
      restoring = false,
      queued = false;
    const record = () => {
      if (restoring) return;
      const value = read();
      if (!value) return;
      const signature = key(value);
      if (entries[index]?.signature === signature) {
        entries[index].value = value;
        return;
      }
      entries.splice(index + 1);
      entries.push({ value, signature });
      if (entries.length > limit) entries.shift();
      index = entries.length - 1;
    };
    return {
      record,
      queue() {
        if (!queued) {
          queued = true;
          queueMicrotask(() => {
            queued = false;
            record();
          });
        }
      },
      reset() {
        entries = [];
        index = -1;
        record();
      },
      move(delta) {
        record();
        const next = index + delta;
        if (next < 0 || next >= entries.length) return false;
        restoring = true;
        try {
          write(entries[next].value);
          index = next;
        } finally {
          restoring = false;
        }
        return true;
      },
    };
  }
  const map = {
    z: "undo",
    y: "redo",
    c: "copy",
    x: "cut",
    v: "paste",
    d: "duplicate",
    a: "all",
    s: "save",
    o: "open",
  };
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.defaultPrevented || event.isComposing || event.altKey) return;
      const target = event.composedPath().find((n) => n instanceof Element);
      const editing = target?.closest(
        'input,textarea,select,[contenteditable]:not([contenteditable="false"]),.cm-editor',
      );
      const mod = event.ctrlKey || event.metaKey,
        key = event.key.toLowerCase();
      if (!editing && !mod && event.key === "?") {
        event.preventDefault();
        event.stopImmediatePropagation();
        help();
        return;
      }
      if (!mod) return;
      const action =
        key === "z" && event.shiftKey
          ? "redo"
          : key === "e" && event.shiftKey
            ? "export"
            : map[key];
      if (!action || (editing && !["save", "open", "export"].includes(action)))
        return;
      if (
        document.querySelector("dialog[open]") ||
        target?.closest('dialog,[role="dialog"],.modal-bg,.modal-overlay')
      )
        return;
      const host = document.querySelector("funk-editor:not([hidden])");
      if (
        !host?.ready ||
        host.inert ||
        !host.shortcutAdapter?.supports.includes(action)
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (editing && ["save", "export"].includes(action))
        target?.closest("input,textarea,select")?.blur();
      try {
        Promise.resolve(host.shortcutAdapter.run(action))
          .then((result) => {
            if (typeof result === "string") notify(result);
          })
          .catch((error) =>
            notify(error.message || "No se pudo completar la acción."),
          );
      } catch (error) {
        notify(error.message || "No se pudo completar la acción.");
      }
    },
    true,
  );
  window.FunkLabShortcuts = { journal, notify, help, labels };
})();

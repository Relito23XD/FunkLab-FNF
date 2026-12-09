/* Native Funkfiles panel. Deliberately not an iframe or a fifth editor. */
(() => {
  "use strict";
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const size = (b) => {
    let i = 0,
      n = b || 0;
    while (n >= 1024 && i < 3) {
      n /= 1024;
      i++;
    }
    return `${n.toFixed(i && n < 10 ? 1 : 0)} ${["B", "KB", "MB", "GB"][i]}`;
  };
  const time = (s) => {
    s = Math.max(0, Math.floor(Number(s) || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  const paths = {
    music:
      "M9 18V6l10-2v12M4 18a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M14 16a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
    box: "m4 8 8-4 8 4v8l-8 4-8-4Zm0 0 8 5 8-5M12 13v7",
    download: "M12 4v11m-4-4 4 4 4-4M5 20h14",
    back: "m15 5-7 7 7 7",
    arrow: "m9 5 7 7-7 7",
    play: "m8 5 11 7-11 7Z",
    pause: "M8 5v14M16 5v14",
    close: "m6 6 12 12M18 6 6 18",
    refresh: "M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4",
    layers: "m12 4 8 4-8 4-8-4Zm-8 8 8 4 8-4M4 16l8 4 8-4",
  };
  const svg = (name) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name] || paths.box}"/></svg>`;
  const seed = window.FunkfilesCatalog || [],
    CACHE = "funklab-funkfiles-v1";
  const valid = (p, i) =>
    i &&
    typeof i.path === "string" &&
    i.path.startsWith(p.dir + "/") &&
    !i.path.split("/").includes("..") &&
    p.exts.includes(i.path.split(".").pop().toLowerCase()) &&
    typeof i.file === "string" &&
    typeof i.name === "string" &&
    typeof i.folder === "string" &&
    /^[a-f\d]{40}$/.test(i.sha) &&
    Number.isFinite(i.size) &&
    i.size >= 0;
  let projects = seed.map((p) => ({
    ...p,
    items: p.items.map((i) => ({ ...i })),
  }));
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE) || "[]");
    if (Array.isArray(cached))
      projects = projects.map((p) => {
        const hit = cached.find((c) => c.id === p.id);
        return hit &&
          Date.parse(hit.fetchedAt) > Date.parse(p.fetchedAt) &&
          Array.isArray(hit.items) &&
          hit.items.every((i) => valid(p, i))
          ? { ...p, items: hit.items, fetchedAt: hit.fetchedAt }
          : p;
      });
  } catch {}
  const repoURL = (p) =>
    `https://github.com/${p.repo}/tree/${encodeURIComponent(p.branch)}`;
  const rawURL = (p, i) =>
    `https://raw.githubusercontent.com/${p.repo}/${encodeURIComponent(p.branch)}/${i.path.split("/").map(encodeURIComponent).join("/")}`;
  const midiURL = (p, i) =>
    `https://api.github.com/repos/${p.repo}/git/blobs/${i.sha}`;
  let host = null,
    projectId = "",
    query = "",
    player = null,
    activePath = "",
    activeName = "",
    loading = false,
    playRequested = false,
    loadId = 0,
    refreshing = false,
    status = "",
    statusError = false;
  let playerBar = null,
    dialog = null;
  function mount(main) {
    host = main;
    main.className = "funkfiles-main";
    render();
  }
  function unmount() {
    closePlayer();
    host = null;
  }
  function footer() {
    return `<footer class="ff-foot"><a href="${repoURL(projects[0])}" target="_blank" rel="noopener noreferrer">MIDIs en GitHub ↗</a><a href="${repoURL(projects[1])}" target="_blank" rel="noopener noreferrer">Pack FLA en GitHub ↗</a><button data-ff-refresh ${refreshing ? "disabled" : ""}>${svg("refresh")}${refreshing ? "Actualizando…" : "Actualizar"}</button></footer>`;
  }
  function render() {
    if (!host) return;
    const project = projects.find((p) => p.id === projectId);
    host.innerHTML = `<section class="ff-page" aria-label="Funkfiles"><header class="ff-head">${project ? `<button class="ff-back" data-ff-home>${svg("back")} Funkfiles</button>` : ""}<div class="ff-heading"><div><h1>Funk<span>files</span>${project ? ` <small>/ ${esc(project.name)}</small>` : ""}</h1><p>${project ? `${project.items.length} archivos · ${size(project.items.reduce((n, i) => n + i.size, 0))} · <a href="${repoURL(project)}" target="_blank" rel="noopener noreferrer">${esc(project.repo)} ↗</a>` : "MIDIs y archivos FLA de Friday Night Funkin’. Elige un apartado."}</p></div>${project ? `<label class="ff-search"><span>Buscar archivos</span><input type="search" placeholder="Nombre o semana…" aria-label="Buscar archivos" value="${esc(query)}"></label>` : ""}</div></header><p class="ff-status ${statusError ? "error" : ""}" role="status" ${status ? "" : "hidden"}>${esc(status)}</p><div class="ff-content" tabindex="0" aria-label="${project ? "Lista de archivos" : "Apartados de descargas"}">${project ? '<div class="ff-list"></div>' : `<nav class="ff-portals" aria-label="Apartados de Funkfiles">${projects.map((p, i) => `<button class="ff-portal" data-ff-project="${p.id}"><span class="ff-portal-ico">${svg(p.id === "midi" ? "music" : "box")}</span><span class="ff-portal-body"><strong>${esc(p.name)}</strong><span>${esc(p.note)}</span><small>${p.items.length} archivos · ${size(p.items.reduce((n, i) => n + i.size, 0))}</small></span>${svg("arrow")}<span class="ff-num">0${i + 1}</span></button>`).join("")}</nav><p class="ff-notice">Vista previa MIDI sintetizada, sin librerías ni instrumentos externos. Las descargas y la actualización del catálogo necesitan conexión. Los editores siguen funcionando sin Internet.</p>`}</div>${footer()}<div class="ff-player-slot"></div></section>`;
    host.querySelector("[data-ff-home]")?.addEventListener("click", () => {
      closePlayer();
      projectId = "";
      query = "";
      render();
    });
    host.querySelectorAll("[data-ff-project]").forEach(
      (b) =>
        (b.onclick = () => {
          projectId = b.dataset.ffProject;
          query = "";
          status = "";
          render();
        }),
    );
    host.querySelector("[data-ff-refresh]").onclick = refresh;
    const input = host.querySelector(".ff-search input");
    if (input)
      input.oninput = () => {
        query = input.value;
        renderList();
      };
    if (project) renderList();
    if (playerBar) host.querySelector(".ff-player-slot").append(playerBar);
    reflect();
  }
  function renderList() {
    const p = projects.find((p) => p.id === projectId),
      list = host?.querySelector(".ff-list");
    if (!p || !list) return;
    const norm = (s) =>
      s
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const items = p.items.filter((i) =>
      norm(i.name + " " + i.folder).includes(norm(query)),
    );
    let folder = null;
    list.innerHTML = items.length
      ? items
          .map((i, n) => {
            const heading =
              i.folder !== folder && i.folder
                ? `<h2 class="ff-folder">${esc(i.folder)}</h2>`
                : "";
            folder = i.folder;
            return `${heading}<div class="ff-file"><span class="ff-n">${String(n + 1).padStart(2, "0")}</span><div class="ff-info"><strong title="${esc(i.file)}">${esc(i.name)}</strong><span>${esc(i.kind)} · ${size(i.size)}</span></div>${i.kind === "MIDI" ? `<button class="ff-listen" data-ff-play="${esc(i.path)}" aria-label="Escuchar ${esc(i.name)}" aria-pressed="false">${svg("play")}</button>` : ""}<a class="ff-download" href="${rawURL(p, i)}" data-ff-download="${esc(i.path)}" download="${esc(i.file)}" target="_blank" rel="noopener noreferrer" aria-label="Descargar ${esc(i.file)}">${svg("download")}<span>Descargar</span></a></div>`;
          })
          .join("")
      : '<p class="ff-empty">No hay archivos que coincidan con tu búsqueda.</p>';
    list.querySelectorAll("[data-ff-play]").forEach(
      (b) =>
        (b.onclick = () =>
          playItem(
            p,
            p.items.find((i) => i.path === b.dataset.ffPlay),
          )),
    );
    list.querySelectorAll("[data-ff-download]").forEach(
      (a) =>
        (a.onclick = (e) => {
          const item = p.items.find((i) => i.path === a.dataset.ffDownload);
          if (item.kind === "MIDI") {
            e.preventDefault();
            downloadMidi(p, item, a);
          }
        }),
    );
    reflect();
  }
  async function downloadMidi(p, item, a) {
    if (a.getAttribute("aria-busy") === "true") return;
    a.setAttribute("aria-busy", "true");
    try {
      const response = await fetch(midiURL(p, item));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data.encoding !== "base64" || typeof data.content !== "string")
        throw new Error("Respuesta no válida");
      const bytes = Uint8Array.from(
        atob(data.content.replace(/\s/g, "")),
        (c) => c.charCodeAt(0),
      );
      const url = URL.createObjectURL(
        new Blob([bytes], { type: "audio/midi" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = item.file;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      status =
        "No se pudo descargar el MIDI. Comprueba tu conexión o descárgalo desde el repositorio en GitHub.";
      statusError = true;
      render();
    } finally {
      a.removeAttribute("aria-busy");
    }
  }
  async function refresh() {
    if (refreshing) return;
    refreshing = true;
    status = "Consultando los repositorios…";
    statusError = false;
    render();
    let errors = 0;
    await Promise.all(
      projects.map(async (p) => {
        try {
          const res = await fetch(
            `https://api.github.com/repos/${p.repo}/git/trees/${encodeURIComponent(p.branch)}?recursive=1`,
            { cache: "no-store", signal: AbortSignal.timeout(20000) },
          );
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const json = await res.json();
          if (json.truncated || !Array.isArray(json.tree))
            throw new Error("Catálogo incompleto");
          const old = new Map(p.items.map((i) => [i.path, i]));
          const items = json.tree
            .filter(
              (n) =>
                n.type === "blob" &&
                n.path.startsWith(p.dir + "/") &&
                p.exts.includes(n.path.split(".").pop().toLowerCase()),
            )
            .map((n) => {
              const file = n.path.split("/").pop();
              return {
                name:
                  old.get(n.path)?.name ||
                  file
                    .replace(/\.[^.]+$/, "")
                    .replace(/[_.]+/g, " ")
                    .trim(),
                file,
                path: n.path,
                sha: n.sha,
                size: n.size || 0,
                kind:
                  p.id === "midi"
                    ? "MIDI"
                    : file.split(".").pop().toUpperCase(),
                folder: n.path.split("/").slice(1, -1).join(" / "),
              };
            })
            .sort((a, b) =>
              (a.folder + "/" + a.name).localeCompare(
                b.folder + "/" + b.name,
                "es",
                { numeric: true },
              ),
            );
          if (!items.length || !items.every((i) => valid(p, i)))
            throw new Error("Catálogo vacío o no válido");
          p.items = items;
          p.fetchedAt = new Date().toISOString();
        } catch {
          errors++;
        }
      }),
    );
    try {
      localStorage.setItem(
        CACHE,
        JSON.stringify(
          projects.map((p) => ({
            id: p.id,
            items: p.items,
            fetchedAt: p.fetchedAt,
          })),
        ),
      );
    } catch {}
    refreshing = false;
    statusError = !!errors;
    status = errors
      ? "No se pudieron actualizar todos los repositorios. Se conserva la lista anterior donde no hay conexión o se alcanzó el límite de GitHub."
      : "Catálogo actualizado desde GitHub.";
    render();
  }
  function reflect() {
    if (!host) return;
    host.querySelectorAll("[data-ff-play]").forEach((b) => {
      const on = b.dataset.ffPlay === activePath;
      const pressed = String(on && playRequested);
      if (b.getAttribute("aria-pressed") !== pressed) {
        b.setAttribute("aria-pressed", pressed);
        b.innerHTML = svg(on && playRequested ? "pause" : "play");
      }
      b.classList.toggle("on", on);
    });
    if (!playerBar) return;
    const play = playerBar.querySelector(".ff-p-play");
    // Pause remains available while fetching or waiting for AudioContext.resume.
    play.disabled = !loading && !player?.notes.length;
    const label = playRequested ? "Pausar MIDI" : "Reproducir MIDI";
    if (play.getAttribute("aria-label") !== label) {
      play.setAttribute("aria-label", label);
      play.innerHTML = svg(playRequested ? "pause" : "play");
    }
    const seek = playerBar.querySelector(".ff-seek");
    seek.disabled = loading;
    seek.max = String(player?.duration || 1);
    seek.value = String(player?.position || 0);
    seek.setAttribute(
      "aria-valuetext",
      `${time(player?.position)} de ${time(player?.duration)}`,
    );
    playerBar.querySelector(".ff-time").textContent =
      `${time(player?.position)} / ${time(player?.duration)}`;
    playerBar.querySelector(".ff-p-tracks").disabled =
      loading || !player?.tracks.length;
  }
  function errorMessage(error) {
    return error.name === "NotAllowedError"
      ? "Pulsa reproducir para activar el audio."
      : `No se pudo reproducir: ${error.message}. Prueba a actualizar el catálogo.`;
  }
  async function togglePlay() {
    const engine = player;
    if (!engine) return;
    try {
      if (playRequested || engine.playing) {
        playRequested = false;
        engine.pause();
      } else {
        playRequested = true;
        document.querySelector("#background-music")?.pause();
        reflect();
        if (!loading) await engine.play();
      }
      if (engine === player) reflect();
    } catch (e) {
      if (engine !== player) return;
      playRequested = false;
      playerBar?.querySelector(".ff-p-name")?.replaceChildren(errorMessage(e));
      reflect();
    }
  }
  async function playItem(p, item) {
    if (!item) return;
    if (activePath === item.path && playerBar) {
      await togglePlay();
      return;
    }
    // Stop the soundtrack in the click handler, not after the network request.
    document.querySelector("#background-music")?.pause();
    closePlayer();
    const id = ++loadId;
    activePath = item.path;
    activeName = item.name;
    loading = true;
    playRequested = true;
    player = new window.MidiPlayer();
    const engine = player;
    // Activate during the user gesture, before fetching (important on mobile).
    const activated = engine.activate().catch((e) => e);
    playerBar = document.createElement("section");
    playerBar.className = "ff-player";
    playerBar.setAttribute("aria-label", "Reproductor MIDI");
    playerBar.innerHTML = `<button class="ff-p-play" aria-label="Reproducir MIDI" disabled>${svg("play")}</button><div class="ff-p-mid"><span class="ff-p-name" role="status">Cargando «${esc(item.name)}»…</span><input class="ff-seek" type="range" min="0" max="1" step="0.1" value="0" aria-label="Posición del MIDI" disabled></div><span class="ff-time">0:00 / 0:00</span><label class="ff-volume"><span>Volumen MIDI</span><input type="range" min="0" max="100" value="50" aria-label="Volumen MIDI"></label><button class="ff-p-tracks" aria-label="Pistas MIDI" disabled>${svg("layers")}<span>Pistas</span></button><button class="ff-p-close" aria-label="Cerrar reproductor MIDI">${svg("close")}</button>`;
    host.querySelector(".ff-player-slot").append(playerBar);
    playerBar.querySelector(".ff-p-play").onclick = togglePlay;
    playerBar.querySelector(".ff-p-close").onclick = closePlayer;
    playerBar.querySelector(".ff-volume input").oninput = (e) =>
      engine.setVolume(Number(e.target.value) / 100);
    playerBar.querySelector(".ff-seek").oninput = (e) =>
      Promise.resolve(engine.seek(Number(e.target.value))).catch((err) => {
        if (playerBar)
          playerBar.querySelector(".ff-p-name").textContent = errorMessage(err);
      });
    playerBar.querySelector(".ff-p-tracks").onclick = openTracks;
    engine.onTick = reflect;
    engine.onEnd = () => {
      if (engine !== player) return;
      playRequested = false;
      reflect();
    };
    try {
      const data = await engine.load(midiURL(p, item));
      const activationError = await activated;
      if (activationError instanceof Error) throw activationError;
      if (id !== loadId) return;
      loading = false;
      playerBar.querySelector(".ff-p-name").textContent =
        `${item.name} · ${data.tracks.length} pistas · Vista previa sintetizada`;
      if (playRequested) await engine.play();
      if (id === loadId) reflect();
    } catch (e) {
      if (id !== loadId || e.name === "AbortError") return;
      loading = false;
      playRequested = false;
      playerBar.querySelector(".ff-p-name").textContent = errorMessage(e);
      reflect();
    }
  }
  function closePlayer() {
    loadId++;
    dialog?.close();
    dialog?.remove();
    dialog = null;
    player?.destroy();
    player = null;
    playerBar?.remove();
    playerBar = null;
    activePath = "";
    activeName = "";
    loading = false;
    playRequested = false;
    reflect();
  }
  function openTracks() {
    if (!player?.tracks.length) return;
    dialog?.remove();
    dialog = document.createElement("dialog");
    const openedDialog = dialog;
    dialog.className = "ff-dialog";
    dialog.innerHTML = `<h2>Pistas MIDI</h2><p>${esc(activeName)}. Desmarca lo que no quieras oír.</p><div class="ff-tracks">${player.tracks.map((t) => `<label class="ff-track"><input type="checkbox" data-ff-track="${t.index}" ${t.muted ? "" : "checked"}><span>${esc(t.name)}</span><small>${t.count} notas</small></label>`).join("")}</div><button class="ff-dialog-close">Cerrar</button>`;
    document.body.append(dialog);
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
    });
    dialog.querySelector(".ff-dialog-close").onclick = () => dialog.close();
    dialog.querySelectorAll("[data-ff-track]").forEach(
      (c) =>
        (c.onchange = () => {
          player?.toggleTrack(Number(c.dataset.ffTrack));
        }),
    );
    dialog.addEventListener(
      "close",
      () => {
        openedDialog.remove();
        if (dialog === openedDialog) {
          dialog = null;
          playerBar?.querySelector(".ff-p-tracks").focus();
        }
      },
      { once: true },
    );
    dialog.showModal();
  }
  window.Funkfiles = { mount, unmount };
})();

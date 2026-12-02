/* User-initiated music. No third-party requests until the user chooses YouTube. */
(() => {
  const VIDEO = "rjJhvb3P8ic";
  const SOURCE = `https://www.youtube.com/watch?v=${VIDEO}`;
  let apiPromise;
  function youtubeAPI() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (!apiPromise)
      apiPromise = new Promise((resolve, reject) => {
        const previous = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
          previous?.();
          resolve(window.YT);
        };
        const tag = document.createElement("script");
        tag.src = "https://www.youtube.com/iframe_api";
        tag.onerror = () => {
          apiPromise = null;
          tag.remove();
          reject(
            new Error(
              "No se pudo conectar con YouTube. Revisa tu conexión o usa un archivo de audio.",
            ),
          );
        };
        document.head.append(tag);
        setTimeout(() => {
          if (!window.YT?.Player) {
            apiPromise = null;
            reject(
              new Error(
                "YouTube no responde. Puedes usar un archivo de audio local.",
              ),
            );
          }
        }, 15000);
      });
    return apiPromise;
  }
  function preference() {
    try {
      const value = Number(localStorage.getItem("funklab-volume") ?? 25);
      return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 25;
    } catch {
      return 25;
    }
  }
  window.FunkLabMusic = {
    mount() {
      const toggle = document.querySelector("#music-toggle");
      const panel = document.createElement("section");
      panel.id = "music-panel";
      panel.className = "music-panel";
      panel.hidden = true;
      panel.setAttribute("aria-label", "Música de fondo");
      panel.innerHTML = `<div class="music-heading"><h2>Música de fondo</h2><button id="close-music" aria-label="Cerrar controles de música">×</button></div><p id="music-status" role="status">Reproducción en bucle. Pulsa reproducir para empezar.</p><div class="music-actions"><button id="music-play">▶ Reproducir canción</button><a href="${SOURCE}" target="_blank" rel="noopener noreferrer">Ver en YouTube ↗</a></div><div id="youtube-container" hidden><div id="youtube-player"></div></div><label class="music-volume" for="music-volume"><span>Volumen</span><input id="music-volume" type="range" min="0" max="100" step="1" value="${preference()}"><output for="music-volume" id="music-level">${preference()}%</output></label><label class="local-audio-label">Usar un archivo de audio<input id="music-file" type="file" accept="audio/*"></label><small>YouTube necesita internet y permite la reproducción según el vídeo y tu navegador. El archivo local también funciona sin conexión.</small>`;
      document.body.append(panel);
      const status = panel.querySelector("#music-status"),
        button = panel.querySelector("#music-play"),
        container = panel.querySelector("#youtube-container");
      const audio = new Audio();
      audio.loop = true;
      audio.preload = "none";
      audio.volume = preference() / 100;
      let player,
        ready = false,
        busy = false,
        playing = false,
        mode = "youtube",
        objectURL;
      const volume = panel.querySelector("#music-volume");
      function reflect(value) {
        playing = value;
        button.textContent = value ? "Ⅱ Pausar" : "▶ Reproducir canción";
        toggle.textContent = value ? "♫ Música · sonando" : "♫ Música";
      }
      function applyVolume() {
        const value = +volume.value;
        audio.volume = value / 100;
        panel.querySelector("#music-level").value = value + "%";
        player?.setVolume?.(value);
        try {
          localStorage.setItem("funklab-volume", String(value));
        } catch {}
      }
      function stop() {
        audio.pause();
        if (ready) player.pauseVideo();
        reflect(false);
      }
      toggle.onclick = () => {
        panel.hidden = !panel.hidden;
        toggle.setAttribute("aria-expanded", String(!panel.hidden));
        if (panel.hidden && mode === "youtube") stop();
      };
      panel.querySelector("#close-music").onclick = () => {
        panel.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
        if (mode === "youtube") stop();
        toggle.focus();
      };
      panel.addEventListener("keydown", (event) => {
        if (event.key === "Escape") panel.querySelector("#close-music").click();
      });
      volume.oninput = applyVolume;
      button.onclick = async () => {
        if (busy) return;
        if (playing) {
          stop();
          return;
        }
        if (mode === "local") {
          try {
            await audio.play();
            reflect(true);
            status.textContent = "Archivo local · bucle activado.";
          } catch {
            status.textContent =
              "No se puede reproducir ese archivo. Prueba con MP3, OGG o WAV.";
          }
          return;
        }
        if (ready) {
          container.hidden = false;
          player.playVideo();
          return;
        }
        busy = true;
        button.disabled = true;
        status.textContent = "Conectando con YouTube…";
        try {
          const YT = await youtubeAPI();
          container.hidden = false;
          player = new YT.Player("youtube-player", {
            width: 320,
            height: 200,
            videoId: VIDEO,
            host: "https://www.youtube-nocookie.com",
            playerVars: {
              playsinline: 1,
              controls: 1,
              loop: 1,
              playlist: VIDEO,
              rel: 0,
              ...(location.protocol !== "file:"
                ? { origin: location.origin }
                : {}),
            },
            events: {
              onReady() {
                ready = true;
                busy = false;
                button.disabled = false;
                applyVolume();
                status.textContent = "YouTube · bucle activado.";
                if (!panel.hidden && mode === "youtube") player.playVideo();
              },
              onStateChange(event) {
                if (mode !== "youtube") return;
                reflect(event.data === 1);
                if (event.data === 0 && !panel.hidden) {
                  player.seekTo(0);
                  player.playVideo();
                }
                if (event.data === 2) status.textContent = "Pausado.";
              },
              onError() {
                busy = false;
                button.disabled = false;
                reflect(false);
                status.textContent =
                  "YouTube ha bloqueado este vídeo en el reproductor. Ábrelo en YouTube o selecciona un archivo de audio local.";
              },
            },
          });
        } catch (error) {
          status.textContent = error.message;
          busy = false;
          button.disabled = false;
        }
      };
      panel.querySelector("#music-file").onchange = async (event) => {
        const file = event.target.files[0];
        if (!file) return;
        stop();
        mode = "local";
        busy = false;
        button.disabled = false;
        container.hidden = true;
        if (objectURL) URL.revokeObjectURL(objectURL);
        objectURL = URL.createObjectURL(file);
        audio.src = objectURL;
        audio.volume = +volume.value / 100;
        status.textContent = file.name + " · bucle activado.";
        try {
          await audio.play();
          reflect(true);
        } catch {
          status.textContent =
            "Archivo cargado. Pulsa reproducir para escucharlo.";
        }
      };
      audio.addEventListener("error", () => {
        reflect(false);
        status.textContent =
          "Ese archivo no se puede reproducir. Prueba con MP3, OGG o WAV.";
      });
      audio.addEventListener("pause", () => {
        if (mode === "local") reflect(false);
      });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden && mode === "youtube") stop();
      });
    },
  };
})();

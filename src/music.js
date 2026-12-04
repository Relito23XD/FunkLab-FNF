/* The bundled EditorMusic.mp3 is the only soundtrack. No external services. */
(() => {
  const PLAY =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  const PAUSE =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';
  function savedVolume() {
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
      const initialVolume = savedVolume();
      panel.id = "music-panel";
      panel.className = "music-panel";
      panel.hidden = true;
      panel.setAttribute("aria-label", "Controles de música");
      panel.innerHTML = `<div class="music-heading"><span class="music-disc" aria-hidden="true">♪</span><div class="music-track"><strong>Editor Music</strong><small>FunkLab · En bucle</small></div></div><button id="music-play" aria-label="Reproducir música" aria-pressed="false">${PLAY}</button><input id="music-volume" aria-label="Volumen de música" type="range" min="0" max="100" step="1" value="${initialVolume}"><output id="music-level" for="music-volume">${initialVolume}%</output><p id="music-status" role="status" hidden></p>`;
      const audio = document.createElement("audio");
      audio.id = "background-music";
      audio.loop = true;
      audio.preload = "none";
      audio.volume = initialVolume / 100;
      audio.hidden = true;
      toggle.closest(".music-dock").append(panel);
      document.body.append(audio);
      const play = panel.querySelector("#music-play");
      const volume = panel.querySelector("#music-volume");
      const level = panel.querySelector("#music-level");
      const status = panel.querySelector("#music-status");
      function reflect(playing) {
        play.innerHTML = playing ? PAUSE : PLAY;
        play.setAttribute(
          "aria-label",
          playing ? "Pausar música" : "Reproducir música",
        );
        play.setAttribute("aria-pressed", String(playing));
        toggle.dataset.playing = String(playing);
      }
      function close(returnFocus = false) {
        panel.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
        if (returnFocus) toggle.focus();
      }
      toggle.onclick = () => {
        panel.hidden = !panel.hidden;
        toggle.setAttribute("aria-expanded", String(!panel.hidden));
      };
      panel.addEventListener("keydown", (event) => {
        if (event.key === "Escape") close(true);
      });
      document.addEventListener("pointerdown", (event) => {
        if (
          !panel.hidden &&
          !panel.contains(event.target) &&
          !toggle.contains(event.target)
        )
          close();
      });
      volume.oninput = () => {
        const value = Number(volume.value);
        audio.volume = value / 100;
        level.value = `${value}%`;
        try {
          localStorage.setItem("funklab-volume", String(value));
        } catch {}
      };
      play.onclick = async () => {
        if (!audio.paused) {
          audio.pause();
          return;
        }
        status.hidden = true;
        // Defer the only audio request until the first explicit play action.
        if (!audio.getAttribute("src")) audio.src = "./EditorMusic.mp3";
        play.disabled = true;
        try {
          await audio.play();
        } catch (error) {
          reflect(false);
          status.textContent =
            error.name === "NotAllowedError"
              ? "Pulsa reproducir para activar la música."
              : "No se pudo cargar EditorMusic.mp3.";
          status.hidden = false;
        } finally {
          play.disabled = false;
        }
      };
      audio.addEventListener("playing", () => reflect(true));
      audio.addEventListener("pause", () => reflect(false));
      audio.addEventListener("error", () => {
        reflect(false);
        status.textContent = "No se pudo cargar EditorMusic.mp3.";
        status.hidden = false;
        play.disabled = false;
      });
    },
  };
})();

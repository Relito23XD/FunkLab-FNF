import { createRoot } from "react-dom/client";
import App from "./src/App";
import { useEditor } from "./src/store";
import { setStageHost, STAGE_VISIBILITY } from "./src/workspace-host";
import "./src/index.css";
import "./gray.css";
import "./behaviors.css";
import "../ui-theme.css";
import "../color-accents.css";

declare global {
  interface Window {
    FunkLabStages: { mount(host: HTMLElement): Promise<void> };
  }
}

window.FunkLabStages = {
  async mount(host) {
    setStageHost(host);
    const shadow = host.shadowRoot!;
    const style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = "./src/editors/stages.css";
    const loaded = new Promise<void>((resolve, reject) => {
      style.onload = () => resolve();
      style.onerror = () =>
        reject(new Error("No se pudo cargar el estilo de Stages."));
    });
    const container = document.createElement("div");
    container.id = "stage-root";
    container.setAttribute("aria-label", "Editor de stages");
    shadow.replaceChildren(style, container);
    await Promise.all([loaded, document.fonts.load('14px "Tiny5 Duo"')]);
    const booted = new Promise<void>((resolve) => {
      if (useEditor.getState().loaded) {
        resolve();
        return;
      }
      const unsubscribe = useEditor.subscribe((state) => {
        if (state.loaded) {
          unsubscribe();
          resolve();
        }
      });
    });
    createRoot(container).render(<App />);
    const visibility = () =>
      document.dispatchEvent(new Event(STAGE_VISIBILITY));
    Object.assign(host, { pauseFrames: visibility, resumeFrames: visibility });
    await booted;
  },
};

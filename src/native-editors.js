/* Native editor workspaces. Engines run against isolated DOM roots, not HTML pages. */
(() => {
  function neutralCSS(css) {
    return css.replace(/#([0-9a-f]{6})(?![0-9a-f])/gi, (match, hex) => {
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
      if (g > r && g > b && g - r < 100) {
        const light = Math.round((Math.max(r, g, b) + Math.min(r, g, b)) / 2);
        return (
          "#" +
          [light, Math.min(255, light + 2), Math.min(255, light + 7)]
            .map((c) => c.toString(16).padStart(2, "0"))
            .join("")
        );
      }
      return match;
    });
  }
  // One final, chrome-only skin for all engines, including their Shadow DOMs.
  async function editorTheme(root) {
    const loadStyle = async (href) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      const ready = new Promise((resolve, reject) => {
        link.onload = resolve;
        link.onerror = () =>
          reject(new Error("No se pudo cargar la interfaz."));
      });
      root.append(link);
      await ready;
    };
    if (root.host.dataset.editor === "notes") {
      await loadStyle("./src/notes-workspace.css");
      await loadStyle("./src/workspace-polish.css");
      await loadStyle("./src/color-accents.css");
      await loadStyle("./src/space-studio.css");
      await loadStyle("./src/fnf-cursor.css");
      await loadStyle("./src/scrollbars.css");
      return;
    }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "./src/editor-theme.css";
    const loaded = new Promise((resolve, reject) => {
      link.onload = resolve;
      link.onerror = () =>
        reject(new Error("No se pudo cargar el diseño del editor."));
    });
    root.append(link);
    await loaded;
    const studio = document.createElement("link");
    studio.rel = "stylesheet";
    studio.href = "./src/studio-design.css";
    const designed = new Promise((resolve, reject) => {
      studio.onload = resolve;
      studio.onerror = () =>
        reject(new Error("No se pudo cargar el diseño del estudio."));
    });
    root.append(studio);
    await designed;
    const adobe = document.createElement("link");
    adobe.rel = "stylesheet";
    adobe.href = "./src/adobe-design.css";
    const finished = new Promise((resolve, reject) => {
      adobe.onload = resolve;
      adobe.onerror = () => reject(new Error("No se pudo cargar la interfaz."));
    });
    root.append(adobe);
    await finished;
    await loadStyle("./src/workspace-polish.css");
    await loadStyle("./src/color-accents.css");
    await loadStyle("./src/space-studio.css");
    await loadStyle("./src/fnf-cursor.css");
    await loadStyle("./src/scrollbars.css");
  }
  const loading = new Map();
  function script(src) {
    if (!loading.has(src))
      loading.set(
        src,
        new Promise((resolve, reject) => {
          const tag = document.createElement("script");
          tag.src = src;
          tag.onload = resolve;
          tag.onerror = () => {
            loading.delete(src);
            tag.remove();
            reject(new Error("No se pudo cargar " + src));
          };
          document.head.append(tag);
        }),
      );
    return loading.get(src);
  }
  const resourceCache = new Map();
  async function loadResource(source) {
    if (!source?.startsWith("funklab:")) return source;
    const id = source.slice(8);
    if (!resourceCache.has(id))
      resourceCache.set(
        id,
        (async () => {
          await script(`./src/editors/resources/${id}.js`);
          const binary = atob(window.FunkLabResourceChunks[id]);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++)
            bytes[i] = binary.charCodeAt(i);
          delete window.FunkLabResourceChunks[id];
          document
            .querySelector(`script[src="./src/editors/resources/${id}.js"]`)
            ?.remove();
          return URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
        })().catch((error) => {
          resourceCache.delete(id);
          loading.delete(`./src/editors/resources/${id}.js`);
          throw error;
        }),
      );
    return resourceCache.get(id);
  }
  let characterData;
  async function assets() {
    if (!characterData)
      characterData = (async () => {
        await script("./src/editors/character-assets.js");
        const binary = atob(window.FunkLabAssets);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const stream = new Blob([bytes])
          .stream()
          .pipeThrough(new DecompressionStream("gzip"));
        const value = await new Response(stream).json();
        delete window.FunkLabAssets;
        return value;
      })().catch((error) => {
        characterData = undefined;
        throw error;
      });
    return characterData;
  }
  class FunkEditor extends HTMLElement {
    disconnectedCallback() {
      this.pauseFrames?.();
    }
    async connectedCallback() {
      if (this.started) {
        this.resumeFrames?.();
        return;
      }
      this.started = true;
      this.failed = false;
      const key = this.dataset.editor;
      const root = this.shadowRoot || this.attachShadow({ mode: "open" });
      root.innerHTML =
        '<style>:host{display:grid;place-items:center;height:100%;color:#aaa;font:14px "Tiny5 Duo",cursive}.loader{text-align:center}.loader b{display:block;color:#eee;margin-bottom:12px}</style><div class="loader"><b>Preparando tu mesa de trabajo…</b>Cargando motor y recursos del juego, todo en local.</div>';
      try {
        await script(`./src/editors/${key}.js`);
        if (key === "stages") {
          await window.FunkLabStages.mount(this);
          await editorTheme(root);
          window.FunkLabWorkflow.enhance(this);
          this.ready = true;
          this.dispatchEvent(
            new CustomEvent("editor-ready", { bubbles: true }),
          );
          return;
        }
        const data = key === "character" ? await assets() : {};
        const spec = window.FunkLabEditors[key];
        const style = document.createElement("style");
        style.textContent =
          neutralCSS(spec.css)
            .replace(/:root/g, ":host")
            .replace(/\bhtml\b/g, ":host")
            .replace(/\bbody\b/g, ".native-body") +
          `
          :host([hidden]){display:none!important}:host{display:block;height:100%;min-height:0;overflow:hidden;color-scheme:dark;--accent:#c8d0dd;--accent-hover:#e3e7ee;--blue:#a6b4ca;--blue-hi:#d3dce9;--blue-bg:#363c46;--base:#202124;--chrome:#252629;--panel:#292a2e;--border:#414247;--line:#404146;--muted:#989ba4;--bg:#222326;--bg2:#292a2d;--bg3:#303135;--panel-head:#303135;--topbar:#2d2e31;--topbar2:#292a2d;font-family:'Tiny5 Duo',sans-serif}
          .native-body{height:100%!important;min-height:0!important;width:100%;margin:0;display:flex;flex-direction:column;overflow:hidden;font-family:'Tiny5 Duo',sans-serif;font-size:11px;background:#222326;color:#dedfe3}
          .native-body>main,.native-body>.app,.native-body>.shell{flex:1;min-height:0;height:auto;overflow:hidden}
          .native-body>.topbar{position:relative;height:46px;min-height:46px;padding:0 14px;gap:12px;background:#2b2c30;border-bottom:1px solid #414247}
          .primary,button.primary,.btn.primary{background:#c4ccda!important;color:#222631!important;border-color:#d0d7e2!important}
          .primary:hover,button.primary:hover{background:#e1e5ed!important}
          button,input,select{font-family:inherit}input,select{background:#222326;border-color:#44464c}
          .left-panel,.right-panel,.left,.right,.panel{background:#292a2e;border-color:#414247}
          .panel-heading,.panel-head,.right-head,.panel-bar{background:#2d2e32;border-color:#414247}
          .workspace-bar{background:#2b2c30;border-bottom:1px solid #414247;height:44px;min-height:44px}
          .workspace-actions button{font-family:inherit}
          .stage{background:repeating-conic-gradient(#2b2c30 0% 25%,#27282c 0% 50%) 0/32px 32px}
          .character.selected,.anim-row.selected{background:#3b3f49;border-color:#616b7c}
          .timeline{height:130px;min-height:130px;background:#292a2e}
          .timeline-top{height:36px;min-height:36px}.timeline-foot{padding:5px 15px}
          .local-note,.stage-corner,.left-foot{display:none}
          main{min-height:0}.shell{padding:0!important;max-width:none!important;display:flex;flex-direction:column}
          [data-panel]{min-height:0;overflow:auto;height:100%}.workspace-heading{padding:14px 18px;margin:0;flex-shrink:0}
          .workspace-heading h1{font-size:21px}.workspace-heading p{font-size:11px}
          .workpanel{margin:0 14px 14px;min-height:0}.editor-layout{min-height:0;flex:1}
          .matrix-wrap{max-height:100%;overflow:auto}.view-nav{gap:2px}.view-nav button{font-size:10px;padding:6px 8px}
          .view-nav button[aria-current=page]{color:#e0e4ec;border-color:#bfc9d9}
          .header-workspace input{max-width:120px;font-size:11px}.project-tag{display:none}
          .toolbar{background:#292a2e;flex-wrap:wrap;padding:6px 10px;gap:5px}.toolbar button{font-size:10px;padding:6px 8px}
          .app{grid-template-columns:180px minmax(160px,1fr) 240px}.left .panel-body,.right{overflow:auto}
          .grid-wrap{background:#222326}.frame.selected{border-color:#c5cedc}
          .modal-bg,.modal-overlay{position:absolute;inset:0;z-index:300}
          @media(max-width:1100px){main{grid-template-columns:185px minmax(150px,1fr) 220px}.view-nav button{padding:6px;font-size:9px}.topbar{gap:8px!important}.view-nav .icon{display:none}.app{grid-template-columns:160px minmax(150px,1fr) 200px}}

        `;
        style.textContent += `
          :host{font-family:'Tiny5 Duo',sans-serif!important;--mono:'Tiny5 Duo',sans-serif}
          *,*::before,*::after{font-family:'Tiny5 Duo',sans-serif!important;font-weight:400!important;letter-spacing:normal!important}
          button,input,select,textarea,option,pre,code,kbd{font-family:'Tiny5 Duo',sans-serif!important}
          .panel-heading,.panel-head,.right-head,.prop-label{font-size:11px!important}
          .native-body>.topbar{background:#292a2e;border-bottom-color:#3e3d44}
        `;
        const body = document.createElement("div");
        body.className = "native-body";
        body.innerHTML = spec.body;
        if (key === "notes") {
          // Notes uses a freshly composed interface, not the inherited skins.
          style.textContent =
            ":host{display:block;height:100%;min-height:0;overflow:hidden;color-scheme:dark}";
          window.FunkLabNotes.prepare(body);
        }
        const mobileStyle = document.createElement("link");
        mobileStyle.rel = "stylesheet";
        mobileStyle.href = "./src/editor-mobile.css";
        const theme = document.createElement("link");
        theme.rel = "stylesheet";
        theme.href = "./src/ui-theme.css";
        root.replaceChildren(
          ...(key === "notes"
            ? [style, theme, body]
            : [style, mobileStyle, theme, body]),
        );
        await editorTheme(root);
        this.dataset.mobilePanel = "canvas";
        const mobileNav = document.createElement("nav");
        mobileNav.className = "mobile-editor-nav";
        mobileNav.setAttribute("aria-label", "Paneles del editor");
        const panels =
          key === "character"
            ? [
                ["canvas", "Lienzo"],
                ["left", "Personajes"],
                ["right", "Propiedades"],
              ]
            : key === "sprites"
              ? [
                  ["canvas", "Fotogramas"],
                  ["left", "Ajustes"],
                  ["right", "Animación"],
                ]
              : [
                  ["canvas", "Piezas"],
                  ["right", "Propiedades"],
                ];
        mobileNav.innerHTML = panels
          .map(
            ([id, label]) =>
              `<button data-panel-target="${id}" aria-pressed="${id === "canvas"}">${label}</button>`,
          )
          .join("");
        mobileNav.querySelectorAll("button").forEach(
          (button) =>
            (button.onclick = () => {
              this.dataset.mobilePanel = button.dataset.panelTarget;
              mobileNav
                .querySelectorAll("button")
                .forEach((b) =>
                  b.setAttribute("aria-pressed", String(b === button)),
                );
              window.dispatchEvent(new Event("resize"));
            }),
        );
        body.append(mobileNav);
        if (key === "notes")
          body.addEventListener("click", (event) => {
            if (
              matchMedia("(max-width:760px)").matches &&
              event.target.closest("#matrix .card")
            )
              mobileNav.querySelector('[data-panel-target="right"]').click();
          });
        // Touch control for the simulator, which otherwise expects a physical keyboard.
        if (key === "notes") {
          const touchKeys = document.createElement("div");
          touchKeys.className = "touch-note-keys";
          touchKeys.setAttribute("aria-label", "Teclas táctiles de prueba");
          touchKeys.innerHTML = ["←", "↓", "↑", "→"]
            .map(
              (label, index) =>
                `<button data-key="${["d", "f", "j", "k"][index]}" aria-label="Nota ${label}">${label}</button>`,
            )
            .join("");
          touchKeys.querySelectorAll("button").forEach((button) => {
            const dispatch = (type) =>
              window.dispatchEvent(
                new KeyboardEvent(type, {
                  key: button.dataset.key,
                  code: "Key" + button.dataset.key.toUpperCase(),
                  bubbles: true,
                }),
              );
            button.addEventListener("pointerdown", (event) => {
              event.preventDefault();
              button.setPointerCapture(event.pointerId);
              dispatch("keydown");
            });
            for (const type of [
              "pointerup",
              "pointercancel",
              "lostpointercapture",
            ])
              button.addEventListener(type, () => dispatch("keyup"));
          });
          root
            .querySelector("[data-panel=play] .panel-content")
            ?.append(touchKeys);
        }
        if (key === "sprites") {
          const empty = root.querySelector("#gridEmpty");
          empty.innerHTML =
            '<img src="./public/fnf/pico.png" alt="Pico" style="height:145px;max-width:140px;object-fit:contain;display:block;margin:0 auto 20px;opacity:.85"><strong style="font-size:16px;color:#c4c9d4">Cada fotograma cuenta.</strong><p>Arrastra tus PNG aquí o importa un spritesheet o atlas.<br>Usa Ajustes y Animación para configurar el atlas.</p>';
        }
        // Canvas labels need the same typeface as the DOM controls.
        const decorateCanvas = (canvas) => {
          const context = canvas.getContext("2d");
          if (!context || Object.hasOwn(context, "font")) return canvas;
          const descriptor = Object.getOwnPropertyDescriptor(
            CanvasRenderingContext2D.prototype,
            "font",
          );
          Object.defineProperty(context, "font", {
            configurable: true,
            get() {
              return descriptor.get.call(this);
            },
            set(value) {
              const match = String(value).match(
                /(?:\d*\.)?\d+(?:px|pt|em|rem|%)(?:\/[^\s]+)?/,
              );
              descriptor.set.call(
                this,
                match
                  ? String(value).slice(0, match.index) +
                      match[0] +
                      ' "Tiny5 Duo"'
                  : value,
              );
            },
          });
          for (const method of ["fillText", "strokeText", "measureText"]) {
            const original = context[method];
            context[method] = function (...args) {
              this.font = this.font;
              return original.apply(this, args);
            };
          }
          context.font = '12px "Tiny5 Duo"';
          return canvas;
        };
        body.querySelectorAll("canvas").forEach(decorateCanvas);
        await document.fonts.load('14px "Tiny5 Duo"');
        const immediate = (fn, ...args) => setTimeout(fn, 0, ...args);
        const pending = new Map();
        let frameToken = 0;
        const scheduleFrame = (token) =>
          requestAnimationFrame((time) => {
            const callback = pending.get(token);
            if (callback && this.isConnected && !this.hidden) {
              pending.delete(token);
              callback(time);
            }
          });
        const raf = (callback) => {
          const token = ++frameToken;
          pending.set(token, callback);
          if (this.isConnected && !this.hidden) scheduleFrame(token);
          return token;
        };
        const cancelRaf = (token) => pending.delete(token);
        this.resumeFrames = () => {
          for (const token of pending.keys()) scheduleFrame(token);
        };
        const state = {
          ...data,
          FunkLabLoadResource: loadResource,
          requestAnimationFrame: raf,
          cancelAnimationFrame: cancelRaf,
          setImmediate: immediate,
          clearImmediate: clearTimeout,
        };
        const on = (target, type, listener, options) =>
          target.addEventListener(
            type,
            (event) => {
              if (!this.hidden && this.isConnected)
                listener.call(target, event);
            },
            options,
          );
        const scopedDocument = new Proxy(document, {
          get: (target, prop) => {
            if (prop === "body" || prop === "documentElement") return body;
            if (prop === "createElement")
              return (...args) => {
                const element = target.createElement(...args);
                return String(args[0]).toLowerCase() === "canvas"
                  ? decorateCanvas(element)
                  : element;
              };
            if (prop === "activeElement") return root.activeElement || body;
            if (prop === "getElementById")
              return (id) => root.getElementById(id);
            if (prop === "querySelector")
              return (selector) => root.querySelector(selector);
            if (prop === "querySelectorAll")
              return (selector) => root.querySelectorAll(selector);
            if (prop === "addEventListener")
              return (type, fn, opts) => on(body, type, fn, opts);
            const value = Reflect.get(target, prop, target);
            return typeof value === "function" ? value.bind(target) : value;
          },
        });
        const scopedWindow = new Proxy(window, {
          get: (target, prop) => {
            if (prop === "document") return scopedDocument;
            if (prop === "addEventListener")
              return (type, fn, opts) => on(window, type, fn, opts);
            if (prop in state) return state[prop];
            const value = Reflect.get(target, prop, target);
            return typeof value === "function" &&
              [
                "postMessage",
                "setTimeout",
                "clearTimeout",
                "setInterval",
                "clearInterval",
                "requestAnimationFrame",
                "cancelAnimationFrame",
                "getComputedStyle",
                "matchMedia",
                "open",
                "alert",
                "confirm",
                "prompt",
                "dispatchEvent",
              ].includes(prop)
              ? value.bind(target)
              : value;
          },
          set: (_, prop, value) => {
            state[prop] = value;
            return true;
          },
        });
        let engineCode = spec.code;
        if (key === "character") {
          engineCode = engineCode
            // The engine starts asynchronously. Keep the entry overlay in place
            // until its first character is ready, rather than allowing edits
            // that the initial syncProperties() would silently overwrite.
            .replace("init();", "window.FunkLabCharacterReady=init();")
            .replace(
              "download(ch.id+'.slice',JSON.stringify(p))",
              "window.FunkLabProject.download('character',p,ch.id)",
            )
            .replace(
              "f.name.endsWith('.slice')",
              "/\\.(slice|funklab)$/i.test(f.name)",
            )
            .replace(
              "const p=JSON.parse(await pf.text());",
              "const text=await pf.text();const p=text.startsWith('FUNKLAB/1\\n')?window.FunkLabProject.decode(text,'character'):JSON.parse(text);",
            );
          root
            .querySelectorAll("input[type=file]")
            .forEach((input) => (input.accept += ",.funklab"));
        } else if (window.FunkLabProjectBridges[key]) {
          const bridge = window.FunkLabProjectBridges[key];
          if (key === "notes") {
            const at = engineCode.lastIndexOf("})();");
            engineCode =
              engineCode.slice(0, at) + bridge + engineCode.slice(at);
          } else engineCode += "\n" + bridge;
        }
        if (key === "character")
          engineCode = engineCode.replace(
            "redoHistory.push({id:ch.id,data:clone(ch.data),name:ch.name})",
            "redoHistory.push({id:ch.id,data:clone(ch.data),name:ch.name,geometry:clone(ch.engineGeometry||null)})",
          );
        const shortcutCode = window.FunkLabShortcutAdapters[key];
        if (shortcutCode) {
          if (key === "notes") {
            const at = engineCode.lastIndexOf("})();");
            engineCode =
              engineCode.slice(0, at) + shortcutCode + engineCode.slice(at);
          } else engineCode += "\n" + shortcutCode;
        }
        // Keep imported engine names private to the workspace; no IDs or globals leak.
        new Function(
          "document",
          "window",
          "self",
          "setImmediate",
          "clearImmediate",
          "requestAnimationFrame",
          "cancelAnimationFrame",
          engineCode,
        ).call(
          scopedWindow,
          scopedDocument,
          scopedWindow,
          scopedWindow,
          immediate,
          clearTimeout,
          raf,
          cancelRaf,
        );
        if (key === "character") await state.FunkLabCharacterReady;
        if (state.FunkLabShortcutAdapter) {
          const adapter = state.FunkLabShortcutAdapter;
          this.shortcutAdapter = {
            supports: adapter.supports,
            run: (action) => {
              const selectors =
                key === "character"
                  ? { save: "#save", open: "#fileInput", export: "#export" }
                  : {
                      save: "[data-project-save]",
                      open: "[data-project-input]",
                      export:
                        key === "notes"
                          ? "#btnZip"
                          : ".toolbar [data-act=gen-zip]",
                    };
              if (selectors[action]) {
                root.querySelector(selectors[action])?.click();
                return;
              }
              return adapter.run(action);
            },
          };
        }
        if (state.FunkLabProjectBridge) {
          const bar = document.createElement("div");
          bar.className = "funklab-project-controls";
          bar.innerHTML =
            '<button data-project-save>Guardar .funklab</button><button data-project-open>Abrir proyecto</button><input data-project-input type="file" accept=".funklab" hidden><span role="status"></span>';
          const toolbar = root.querySelector(".topbar");
          // The shared layout reserves room for these controls in the native header.
          (toolbar || body).append(bar);
          const label = bar.querySelector("span");
          let working = false;
          bar.querySelector("[data-project-save]").onclick = async () => {
            if (working) return;
            working = true;
            try {
              window.FunkLabProject.download(
                key,
                await state.FunkLabProjectBridge.save(),
                key,
              );
              label.textContent = "Proyecto guardado";
            } catch (e) {
              label.textContent = e.message;
            } finally {
              working = false;
            }
          };
          bar.querySelector("[data-project-open]").onclick = () =>
            bar.querySelector("input").click();
          bar.querySelector("input").onchange = async (e) => {
            const file = e.target.files[0];
            e.target.value = "";
            if (!file || working) return;
            working = true;
            try {
              if (file.size > 150000000)
                throw Error("Máximo 150 MB por proyecto.");
              const payload = window.FunkLabProject.decode(
                await file.text(),
                key,
              );
              if (
                !confirm("¿Abrir este proyecto y sustituir el trabajo actual?")
              )
                return;
              await state.FunkLabProjectBridge.open(payload);
              label.textContent = "Proyecto restaurado";
            } catch (error) {
              label.textContent = error.message;
            } finally {
              working = false;
            }
          };
        }
        if (key === "character") {
          const canvas = root.querySelector("#canvas");
          let pointer = null;
          canvas.addEventListener("pointerdown", (event) => {
            if (event.pointerType === "mouse") return;
            event.preventDefault();
            pointer = event.pointerId;
            canvas.setPointerCapture(pointer);
            canvas.dispatchEvent(
              new MouseEvent("mousedown", {
                clientX: event.clientX,
                clientY: event.clientY,
                button: 0,
                bubbles: true,
                composed: true,
              }),
            );
          });
          canvas.addEventListener("pointermove", (event) => {
            if (pointer !== event.pointerId) return;
            event.preventDefault();
            canvas.dispatchEvent(
              new MouseEvent("mousemove", {
                clientX: event.clientX,
                clientY: event.clientY,
                buttons: 1,
                bubbles: true,
                composed: true,
              }),
            );
          });
          for (const type of ["pointerup", "pointercancel"])
            canvas.addEventListener(type, (event) => {
              if (pointer !== event.pointerId) return;
              pointer = null;
              canvas.dispatchEvent(
                new MouseEvent("mouseup", {
                  clientX: event.clientX,
                  clientY: event.clientY,
                  button: 0,
                  bubbles: true,
                  composed: true,
                }),
              );
            });
        }
        window.FunkLabWorkflow.enhance(this);
        this.ready = true;
        this.dispatchEvent(new CustomEvent("editor-ready", { bubbles: true }));
      } catch (error) {
        console.error(error);
        this.failed = true;
        this.dispatchEvent(new CustomEvent("editor-error", { bubbles: true }));
        root.innerHTML = `<style>:host{display:grid;place-items:center;height:100%;font:14px "Tiny5 Duo",cursive;color:#ccc}button{padding:10px;margin:14px}</style><div>No se pudo iniciar el editor.<br><span></span><br><button>Reintentar</button></div>`;
        root.querySelector("span").textContent = error.message;
        root.querySelector("button").onclick = () => {
          this.started = false;
          this.failed = false;
          this.remove();
          window.openTool(key);
        };
      }
    }
  }
  customElements.define("funk-editor", FunkEditor);
})();

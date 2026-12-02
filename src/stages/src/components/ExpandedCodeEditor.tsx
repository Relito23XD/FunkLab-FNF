import type { CodeEditorHandle } from "../lib/codeEditorRuntime";
import { useEffect, useRef, useState } from "react";
import { Expand, Search, WrapText, X } from "lucide-react";
import { useEditor } from "../store";
import { setStageInteracting } from "../workspace-host";

let runtimePromise: Promise<void> | null = null;
function loadCodeEditor() {
  if (window.FunkLabCodeEditor) return Promise.resolve();
  if (!runtimePromise)
    runtimePromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "./src/editors/code-editor.js";
      script.onload = () => {
        script.remove();
        resolve();
      };
      script.onerror = () => {
        runtimePromise = null;
        script.remove();
        reject(
          new Error(
            "No se pudo cargar el editor. Cierra y vuelve a abrir para reintentar.",
          ),
        );
      };
      document.head.append(script);
    });
  return runtimePromise;
}

export function ExpandCodeButton({
  value,
  onApply,
  language,
  title,
}: {
  value: string;
  onApply: (code: string) => void;
  language: "lua" | "glsl";
  title: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="pss-expand-code"
        onClick={() => setOpen(true)}
        aria-label={`Ampliar editor: ${title}`}
      >
        <Expand size={14} /> Abrir editor ampliado
      </button>
      {open && (
        <CodeDialog
          initial={value}
          language={language}
          title={title}
          onApply={onApply}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function CodeDialog({
  initial,
  language,
  title,
  onApply,
  onClose,
}: {
  initial: string;
  language: "lua" | "glsl";
  title: string;
  onApply: (value: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const editor = useRef<CodeEditorHandle | null>(null);
  const [dirty, setDirty] = useState(false);
  const [wrap, setWrap] = useState(false);
  const [fontSize, setFontSize] = useState(15);
  const [position, setPosition] = useState("Línea 1 · Columna 1");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const discard = () => {
    if (
      editor.current &&
      editor.current.getValue() !== initial &&
      !window.confirm("¿Descartar los cambios de este editor?")
    )
      return;
    onClose();
  };
  useEffect(() => {
    const element = dialog.current!;
    const wasPlaying = useEditor.getState().playing;
    useEditor.setState({ playing: false });
    setStageInteracting(true);
    let cancelled = false;
    element.showModal();
    loadCodeEditor()
      .then(() => {
        if (cancelled) return;
        editor.current = window.FunkLabCodeEditor.create({
          parent: mount.current!,
          initial,
          language,
          onUpdate(value, position) {
            setDirty(value !== initial);
            setPosition(position);
          },
        });
        editor.current.setFontSize(15);
        setLoading(false);
        editor.current.focus();
      })
      .catch((error) => {
        if (!cancelled) {
          setLoadError(String(error.message || error));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
      editor.current?.destroy();
      editor.current = null;
      if (element.open) element.close();
      setStageInteracting(false);
      if (wasPlaying) useEditor.setState({ playing: true });
    };
    // This is a draft session: no live shader recompilation until Aplicar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!editor.current) return;
    // Only this extension changes; document, selection and undo history are preserved.
    editor.current.setWrap(wrap);
    editor.current.setFontSize(fontSize);
  }, [wrap, fontSize, loading]);
  return (
    <dialog
      ref={dialog}
      className="pss-code-dialog"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        discard();
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="pss-code-layout">
        <header className="pss-code-header">
          <div>
            <strong>{title}</strong>
            <span>
              {language === "lua"
                ? "Lua · Psych Engine"
                : "GLSL · Fragment shader"}
              {dirty ? " · Cambios sin aplicar" : ""}
            </span>
          </div>
          <button
            type="button"
            aria-label="Cerrar editor de código"
            onClick={discard}
          >
            <X size={20} />
          </button>
        </header>
        <div className="pss-code-tools">
          <button type="button" onClick={() => editor.current?.search()}>
            <Search size={15} /> Buscar / reemplazar
          </button>
          <button
            type="button"
            aria-pressed={wrap}
            onClick={() => setWrap(!wrap)}
          >
            <WrapText size={15} /> Ajustar líneas
          </button>
          <label>
            Tamaño{" "}
            <select
              aria-label="Tamaño del código"
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
            >
              {[13, 15, 18, 21].map((size) => (
                <option key={size} value={size}>
                  {size} px
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="pss-code-help">
          {language === "lua"
            ? "Los comentarios empiezan por --. Usa TAG para referirte al objeto; onUpdate(elapsed) se ejecuta en cada fotograma."
            : "Los comentarios empiezan por //. main() calcula cada píxel; gl_FragColor define su color final."}{" "}
          Tab: sangrar · Ctrl/Cmd+F: buscar · Ctrl/Cmd+Z: deshacer.
        </p>
        {loading && (
          <p className="pss-code-help" role="status">
            Cargando editor de código…
          </p>
        )}
        {loadError && (
          <p className="pss-code-help" role="alert">
            {loadError}
          </p>
        )}
        <div className="pss-code-surface" ref={mount} />
        <footer className="pss-code-footer">
          <span>{position}</span>
          <div>
            <button type="button" onClick={discard}>
              Cancelar
            </button>
            <button
              type="button"
              className="primary"
              disabled={loading || !!loadError}
              onClick={() => {
                onApply(editor.current?.getValue() ?? initial);
                onClose();
              }}
            >
              Aplicar cambios
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}

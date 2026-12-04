import { Download, Pause, Play, Redo2, Undo2 } from "lucide-react";
import { useEditor } from "../store";
import { IconBtn } from "./ui";
import { cn } from "../utils/cn";

export default function StageControls() {
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const playing = useEditor((s) => s.playing);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  return (
    <div
      role="toolbar"
      aria-label="Controles del escenario"
      className="fl-toolbar absolute bottom-2 left-2 flex items-center gap-0.5 rounded-2xl border border-white/10 bg-[#303030]/95 p-1 shadow-lg"
    >
      <IconBtn title="Deshacer (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
        <Undo2 size={18} />
      </IconBtn>
      <IconBtn title="Rehacer (Ctrl+Y)" disabled={!canRedo} onClick={redo}>
        <Redo2 size={18} />
      </IconBtn>
      <button
        onClick={() => useEditor.setState({ playing: !playing })}
        className={cn(
          "fl-button ml-1 flex h-9 items-center gap-1.5 rounded-xl px-3 text-[12px] font-bold transition active:scale-95",
          playing
            ? "bg-rose-500 text-white"
            : "bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-lg shadow-fuchsia-500/25",
        )}
        title="Reproducir vista previa (Espacio)"
        aria-label={playing ? "Detener" : "Probar"}
      >
        {playing ? <Pause size={16} /> : <Play size={16} />}
        <span className="hidden sm:inline">
          {playing ? "Detener" : "Probar"}
        </span>
      </button>
      <IconBtn
        title="Exportar"
        onClick={() => useEditor.setState({ panel: "export" })}
      >
        <Download size={18} />
      </IconBtn>
    </div>
  );
}

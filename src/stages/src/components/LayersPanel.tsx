import { memo, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Copy, Eye, EyeOff, GripVertical, ImagePlus, Lock, Pencil, Square, Trash2, Unlock, Sparkles, UserRoundPlus } from 'lucide-react';
import { useEditor } from '../store';
import type { AssetMeta, Layer } from '../types';
import { isCharKind } from '../lib/defaults';
import { characterInfo, characterSetup, characterSlotOf, isCharacterLayer } from '../lib/characters';
import { getRuntime } from '../lib/runtime';
import { addExtraCharacter, addImageFiles, addSquareLayer, deleteLayer, duplicateLayer, reorderLayer } from '../lib/actions';
import { FileButton, Btn, Pill } from './ui';
import { CharThumb } from './CharVisuals';
import { cn } from '../utils/cn';
import { useVirtualRows } from './useVirtualRows';

const ROW = 60;

export function Thumb({ layer, assets, size = 40 }: { layer: Layer; assets: AssetMeta[]; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const meta = assets.find((a) => a.path === layer.image);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext('2d');
    if (!g) return;
    const S = size * 2;
    c.width = S;
    c.height = S;
    g.clearRect(0, 0, S, S);
    if (isCharacterLayer(layer)) return;
    if (layer.kind === 'square') {
      g.fillStyle = '#' + layer.color;
      const r = layer.width / layer.height;
      const w = r >= 1 ? S * 0.8 : S * 0.8 * r;
      const h = r >= 1 ? (S * 0.8) / r : S * 0.8;
      g.fillRect((S - w) / 2, (S - h) / 2, w, h);
      return;
    }
    const rt = meta ? getRuntime(meta.id) : undefined;
    if (!rt) {
      g.strokeStyle = '#ff3c78';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(S * 0.25, S * 0.25);
      g.lineTo(S * 0.75, S * 0.75);
      g.moveTo(S * 0.75, S * 0.25);
      g.lineTo(S * 0.25, S * 0.75);
      g.stroke();
      return;
    }
    let sx = 0;
    let sy = 0;
    let sw = rt.img.naturalWidth;
    let sh = rt.img.naturalHeight;
    if (layer.kind === 'animated' && rt.frames && rt.frames.length) {
      const f = rt.frames[0];
      sx = f.x;
      sy = f.y;
      sw = f.w;
      sh = f.h;
    }
    const k = Math.min(S / sw, S / sh);
    g.drawImage(rt.img, sx, sy, sw, sh, (S - sw * k) / 2, (S - sh * k) / 2, sw * k, sh * k);
  }, [layer.kind, layer.color, layer.width, layer.height, meta, size]);
  const key = characterSlotOf(layer);
  if (key) {
    return (
      <CharThumb
        charKey={key}
        size={size}
        title="Cambiar personaje"
        onClick={(e) => {
          e.stopPropagation();
          useEditor.setState({ pickerSlot: key, pickerTab: 'base' });
        }}
      />
    );
  }
  return <canvas ref={ref} className="pss-checker shrink-0 rounded-lg" style={{ width: size, height: size }} />;
}

type LayerDrag = { id: string; startY: number; dy: number; from: number };
const LayerRow = memo(function LayerRow({ layer: l, di, n, zone, drag, setDrag }: {
  layer: Layer;
  di: number;
  n: number;
  zone: 'back' | 'front' | 'mid' | 'char';
  drag: LayerDrag | null;
  setDrag: Dispatch<SetStateAction<LayerDrag | null>>;
}) {
  const slot = characterSlotOf(l);
  const isChar = !!slot;
  const assets = useEditor((s) => s.assets);
  const selected = useEditor((s) => s.selectedId === l.id);
  const hiddenGf = useEditor((s) => l.kind === 'gf' && s.project.settings.hideGirlfriend);
  const character = useEditor((s) => slot ? characterSetup(s.project, slot) : undefined);
  const label = useEditor((s) => slot ? characterInfo(s.project, slot).label : l.name);
  const select = useEditor((s) => s.select);
  const updateLayer = useEditor((s) => s.updateLayer);
  const dragging = drag?.id === l.id;
  return (
            <div
              key={l.id}
              className={cn(
                'fl-layer absolute left-0 right-0 flex items-center gap-2 rounded-xl border px-1.5 transition-colors',
                selected ? 'fl-selected border-violet-400/60 bg-violet-500/15' : 'border-transparent bg-white/[0.03]',
                dragging && 'z-30 border-fuchsia-400/70 bg-[#2a1f4d] shadow-2xl',
                (l.hidden || hiddenGf) && 'opacity-50',
              )}
              style={{ top: di * ROW + 2, height: ROW - 4, transform: dragging ? `translateY(${drag!.dy}px)` : undefined }}
              onClick={() => select(l.id)}
            >
              <span
                className="flex h-full w-7 shrink-0 cursor-grab touch-none items-center justify-center text-white/30 active:text-white"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDrag({ id: l.id, startY: e.clientY, dy: 0, from: di });
                }}
                onPointerMove={(e) => drag && drag.id === l.id && setDrag({ ...drag, dy: e.clientY - drag.startY })}
                onPointerUp={() => {
                  if (drag && drag.id === l.id) {
                    const toDisplay = Math.max(0, Math.min(n - 1, drag.from + Math.round(drag.dy / ROW)));
                    if (toDisplay !== drag.from) reorderLayer(l.id, n - 1 - toDisplay);
                  }
                  setDrag(null);
                }}
                onPointerCancel={() => setDrag(null)}
              >
                <GripVertical size={16} />
              </span>
              <Thumb layer={l} assets={assets} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className={cn('truncate text-[13px] font-semibold', isChar ? 'text-white' : 'text-white/90')}>
                    {label}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  {isChar ? (
                    <>
                      <Pill color={character?.custom ? 'cyan' : 'gray'}>{character?.custom?.fileName ?? 'silueta'}</Pill>
                      {hiddenGf && <Pill color="amber">oculta</Pill>}
                    </>
                  ) : (
                    <>
                      <Pill color={l.kind === 'animated' ? 'pink' : l.kind === 'square' ? 'amber' : 'violet'}>
                        {l.kind === 'animated' ? 'anim' : l.kind === 'square' ? 'rect' : 'img'}
                      </Pill>
                      <Pill color={zone === 'front' ? 'cyan' : zone === 'mid' ? 'green' : 'gray'}>{zone === 'front' ? 'frente' : zone === 'mid' ? 'entre' : 'fondo'}</Pill>
                      {l.quality !== 'both' && <Pill color="amber">{l.quality === 'high' ? 'HQ' : 'LQ'}</Pill>}
                      {l.behaviors.some((b) => b.enabled) && <Pill color="green">fx {l.behaviors.filter((b) => b.enabled).length}</Pill>}
                      {l.camera !== 'game' && <Pill color="cyan">{l.camera}</Pill>}
                      {l.blend !== 'normal' && <Pill color="pink">{l.blend}</Pill>}
                      {(l.scrollX !== 1 || l.scrollY !== 1) && <Pill color="gray">sf {l.scrollX}</Pill>}
                    </>
                  )}
                </div>
              </div>
              <div className="studio-layer-actions">
              <button
                className="flex h-9 w-8 items-center justify-center text-white/50 active:text-white"
                title={l.hidden ? 'Mostrar en editor' : 'Ocultar en editor'}
                onClick={(e) => {
                  e.stopPropagation();
                  updateLayer(l.id, { hidden: !l.hidden });
                }}
              >
                {l.hidden ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
              <button
                className={cn('flex h-9 w-8 items-center justify-center', l.locked ? 'text-amber-300' : 'text-white/40 active:text-white')}
                title={l.locked ? 'Desbloquear' : 'Bloquear (no se selecciona en el lienzo)'}
                onClick={(e) => {
                  e.stopPropagation();
                  updateLayer(l.id, { locked: !l.locked });
                }}
              >
                {l.locked ? <Lock size={15} /> : <Unlock size={15} />}
              </button>
              <button
                className="flex h-9 w-8 items-center justify-center text-violet-300 active:text-white"
                title="Editar propiedades"
                onClick={(e) => {
                  e.stopPropagation();
                  select(l.id);
                  useEditor.setState({ panel: 'props' });
                }}
              >
                <Pencil size={15} />
              </button>
              </div>
            </div>
  );
});

export default function LayersPanel() {
  const layers = useEditor((s) => s.project.layers);
  const selectedId = useEditor((s) => s.selectedId);
  const loaded = useEditor((s) => s.loaded);
  const [drag, setDrag] = useState<LayerDrag | null>(null);
  const n = layers.length;
  const display = useMemo(() => [...layers].reverse(), [layers]);
  const selectedIndex = useMemo(() => display.findIndex((layer) => layer.id === selectedId), [display, selectedId]);
  const rows = useVirtualRows(n, ROW, selectedIndex);
  const visible = Array.from({ length: rows.end - rows.start }, (_, i) => rows.start + i);
  const draggingIndex = drag ? display.findIndex((layer) => layer.id === drag.id) : -1;
  if (draggingIndex >= 0 && !visible.includes(draggingIndex)) visible.push(draggingIndex);
  const bounds = useMemo(() => {
    const indices = layers.map((layer, i) => isCharKind(layer.kind) ? i : -1).filter((i) => i >= 0);
    return { first: indices.length ? Math.min(...indices) : -1, last: indices.length ? Math.max(...indices) : -1 };
  }, [layers]);
  const target = drag ? Math.max(0, Math.min(n - 1, drag.from + Math.round(drag.dy / ROW))) : -1;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <FileButton accept="image/*,.png,.jpg,.jpeg,.webp,.xml,.txt" multiple onFiles={addImageFiles} variant="primary" className="px-2">
          <ImagePlus size={16} /> Imagen
        </FileButton>
        <FileButton accept="image/png,.png,.xml,.txt" multiple onFiles={addImageFiles} variant="soft" className="px-2">
          <Sparkles size={16} /> Animado
        </FileButton>
        <Btn variant="soft" onClick={addSquareLayer} className="px-2">
          <Square size={16} /> Rect
        </Btn>
        <Btn variant="soft" onClick={addExtraCharacter} disabled={!loaded} className="col-span-3 px-2">
          <UserRoundPlus size={16} /> Personaje extra
        </Btn>
      </div>
      <details className="studio-layer-help">
        <summary>Importar y ordenar capas</summary>
      <p className="text-[11px] leading-snug text-white/40">
        Añade una imagen o un personaje y toca su capa para editarla. Para animaciones, importa <b className="text-white/60">PNG + XML</b> juntos. Arriba = delante. Reordena con el asa
        <GripVertical size={11} className="mx-0.5 inline" />
        para cambiar el orden; los personajes también se pueden mover entre capas.
      </p>
      </details>
      <div ref={rows.ref} className="relative" style={{ height: n * ROW }}>
        {drag && target >= 0 && (
          <div className="pointer-events-none absolute left-0 right-0 z-20 h-0.5 rounded bg-fuchsia-400 shadow-[0_0_10px_#e879f9]" style={{ top: (target > drag.from ? target + 1 : target) * ROW - 1 }} />
        )}
        {visible.map((di) => {
          const layer = display[di];
          if (!layer) return null;
          const idx = n - 1 - di;
          const zone = isCharKind(layer.kind) ? 'char' : bounds.first < 0 || idx < bounds.first ? 'back' : idx > bounds.last ? 'front' : 'mid';
          return <LayerRow key={layer.id} layer={layer} di={di} n={n} zone={zone} drag={drag?.id === layer.id ? drag : null} setDrag={setDrag} />;
        })}
      </div>
      {selectedId && !isCharKind(layers.find((l) => l.id === selectedId)?.kind ?? 'gf') && (
        <div className="grid grid-cols-2 gap-2">
          <Btn onClick={() => duplicateLayer(selectedId)}>
            <Copy size={15} /> Duplicar
          </Btn>
          <Btn variant="danger" onClick={() => deleteLayer(selectedId)}>
            <Trash2 size={15} /> Eliminar
          </Btn>
        </div>
      )}
    </div>
  );
}

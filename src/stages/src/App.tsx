import { stageFileName } from './lib/exportStage';
import { downloadBlob } from './lib/util';
import { stageIsActive } from './workspace-host';
import { memo, useEffect, useState, type ComponentType } from 'react';
import { Camera, Sparkles, Library, Play, ChevronDown, ChevronUp, Clapperboard, Images, Layers, Loader2, PackageOpen, SlidersHorizontal, X } from 'lucide-react';
import { useEditor } from './store';
import type { PanelId } from './types';
import { exportProjectFile, importProjectFile, loadState, saveState } from './lib/assets';
import { loadDemo } from './lib/demo';
import { copyLayer, pasteLayer, deleteLayer, duplicateLayer, nudgeSelected } from './lib/actions';
import StageCanvas from './components/StageCanvas';
import LayersPanel from './components/LayersPanel';
import PropertiesPanel from './components/PropertiesPanel';
import StagePanel from './components/StagePanel';
import AssetsPanel from './components/AssetsPanel';
import ExportPanel from './components/ExportPanel';
import CharacterPicker from './components/CharacterPicker';
import { cn } from './utils/cn';
import { characterSetup } from './lib/characters';

function PickerHost() {
  const slot = useEditor((s) => s.pickerSlot);
  const exists = useEditor((s) => s.pickerSlot ? !!characterSetup(s.project, s.pickerSlot) : false);
  if (!slot || !exists) return null;
  return <CharacterPicker slot={slot} onClose={() => useEditor.setState({ pickerSlot: null })} />;
}

const PANELS: { id: PanelId; label: string; title: string; icon: ComponentType<{ size?: number }> }[] = [
  { id: 'layers', label: 'Capas', title: 'Capas del escenario', icon: Layers },
  { id: 'props', label: 'Editar', title: 'Propiedades', icon: SlidersHorizontal },
  { id: 'stage', label: 'Escenario', title: 'Ajustes del escenario', icon: Clapperboard },
  { id: 'assets', label: 'Recursos', title: 'Imágenes y spritesheets', icon: Images },
  { id: 'camera', label: 'Cámara', title: 'Cámara', icon: Camera },
  { id: 'templates', label: 'Biblioteca', title: 'Escenarios y guardados', icon: Library },
  { id: 'effects', label: 'Efectos', title: 'Efectos del escenario', icon: Sparkles },
  { id: 'preview', label: 'Prueba', title: 'Vista previa y rendimiento', icon: Play },
  { id: 'export', label: 'Exportar', title: 'Exportar para el juego', icon: PackageOpen },
  { id: 'appearance', label: 'Apariencia', title: 'Apariencia de la capa', icon: Sparkles },
  { id: 'animations', label: 'Animaciones', title: 'Animaciones y notas', icon: Play },
  { id: 'behaviors', label: 'Comportamientos', title: 'Comportamientos de la capa', icon: Clapperboard },
  { id: 'shaders', label: 'Shaders', title: 'Shader Erect de la selección', icon: Sparkles },
  { id: 'character-code', label: 'Código del personaje', title: 'Lua y shader del personaje', icon: Clapperboard },
  { id: 'object-camera', label: 'Profundidad', title: 'Profundidad y cámara de la capa', icon: Camera },
  { id: 'saved', label: 'Guardados', title: 'Tus escenarios guardados', icon: Library },
  { id: 'events', label: 'Eventos', title: 'Cambio de escenario por evento', icon: Clapperboard },
  { id: 'reset', label: 'Restablecer', title: 'Restablecer el proyecto', icon: SlidersHorizontal },
  { id: 'rain', label: 'Lluvia', title: 'Lluvia en los fondos', icon: Sparkles },
  { id: 'performance', label: 'Rendimiento', title: 'Optimización de vista previa', icon: Play },
  { id: 'import', label: 'Proyectos', title: 'Abrir y guardar proyectos', icon: PackageOpen },
  { id: 'generated', label: 'Código generado', title: 'Código generado Lua y JSON', icon: PackageOpen },
  { id: 'diagnostics', label: 'Diagnóstico', title: 'Diagnóstico de exportación', icon: PackageOpen },
  { id: 'guide', label: 'Ayuda de exportación', title: 'Instalación y guía de exportación', icon: PackageOpen },
];

const ToolContent = memo(function ToolContent({ id }: { id: PanelId }) {
  switch (id) {
    case 'layers':
      return <LayersPanel />;
    case 'props': case 'appearance': case 'animations': case 'behaviors': case 'shaders': case 'character-code': case 'object-camera':
      return <PropertiesPanel tool={id} />;
    case 'stage':
      return <StagePanel />;
    case 'camera': case 'templates': case 'effects': case 'preview': case 'saved': case 'events': case 'reset': case 'rain': case 'performance':
      return <StagePanel view={id} />;
    case 'assets':
      return <AssetsPanel />;
    case 'export': case 'import': case 'generated': case 'diagnostics': case 'guide':
      return <ExportPanel tool={id} />;

  }
});

function useIsDesktop() {
  const q = '(min-width: 1024px)';
  const [d, setD] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const h = () => setD(mq.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);
  return d;
}

let booted = false;

function useBoot() {
  useEffect(() => {
    if (booted) return;
    booted = true;
    (async () => {
      let ok = false;
      try {
        ok = await loadState();
      } catch {
        ok = false;
      }
      if (!ok) {
        try {
          await loadDemo();
          setTimeout(() => useEditor.getState().toast('¡Bienvenido! Este es un escenario de ejemplo: pulsa "Probar" para verlo en acción.', 'info'), 400);
        } catch {
          /* sin demo */
        }
      }
      useEditor.setState({ loaded: true });
      const s = useEditor.getState();
      saveState(s.project, s.assets);
    })();
  }, []);
}

function useAutosave() {
  useEffect(() => {
    let timer: number | undefined;
    const unsub = useEditor.subscribe((s, prev) => {
      if (!s.loaded) return;
      if (s.project === prev.project && s.assets === prev.assets) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => saveState(s.project, s.assets), 700);
    });
    return () => {
      unsub();
      window.clearTimeout(timer);
    };
  }, []);
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!stageIsActive() || e.defaultPrevented || e.isComposing || e.altKey) return;
      const t = (e.composedPath()[0] || e.target) as HTMLElement | null;
      if(t?.closest('[role="dialog"],dialog'))return;
      const fileAction=(e.ctrlKey||e.metaKey)&&(['s','o'].includes(e.key.toLowerCase())||e.shiftKey&&e.key.toLowerCase()==='e');
      if (!fileAction && t?.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),.cm-editor')) return;
      if(fileAction && e.key.toLowerCase()!=='o')(t?.closest('input,textarea,select') as HTMLElement | null)?.blur();
      const st = useEditor.getState();
      if (st.pickerSlot) {
        if (e.key === 'Escape') useEditor.setState({ pickerSlot: null });
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && ['z','y','c','x','v','d','s','o'].includes(k) || mod && e.shiftKey && k === 'e') {
        e.preventDefault();
        if(e.repeat)return;
        if(k==='z')e.shiftKey?st.redo():st.undo();
        if(k==='y')st.redo();
        if((k==='c'||k==='x')&&st.selectedId){const copied=copyLayer(st.selectedId);if(copied&&k==='x')deleteLayer(st.selectedId);}
        if(k==='v')pasteLayer();
        if(k==='d'&&st.selectedId)duplicateLayer(st.selectedId);
        if(k==='s')void exportProjectFile().then(blob=>downloadBlob(blob,stageFileName(useEditor.getState().project)+'.funklab')).catch(()=>st.toast('No se pudo guardar el proyecto','err'));
        if(k==='o')(document.querySelector('funk-editor[data-editor=stages]')?.shadowRoot?.querySelector('[data-shortcut-project]') as HTMLInputElement)?.click();
        if(k==='e')useEditor.setState({panel:'export',sheetFull:true});
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (st.selectedId) {
          e.preventDefault();
          deleteLayer(st.selectedId);
        }
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        useEditor.setState({ playing: !st.playing });
        return;
      }
      if (e.key === 'Escape') {
        st.select(null);
        return;
      }
      const step = e.shiftKey ? 10 : 1;
      const map: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      if (map[e.key] && st.selectedId) {
        e.preventDefault();
        nudgeSelected(map[e.key][0], map[e.key][1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function Toasts() {
  const toasts = useEditor((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed left-1/2 top-14 z-[70] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            'pss-toast rounded-xl border px-3 py-2 text-[12.5px] font-medium shadow-2xl backdrop-blur',
            t.kind === 'err' ? 'border-rose-400/40 bg-rose-950/90 text-rose-100' : t.kind === 'info' ? 'border-violet-400/40 bg-[#1b1438]/95 text-violet-100' : 'border-emerald-400/40 bg-emerald-950/90 text-emerald-100',
          )}
        >
          {t.msg}
        </div>
      ))}
    </div>
  );
}

function LoadingOverlay() {
  const loaded = useEditor((s) => s.loaded);
  if (loaded) return null;
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#0b0916]/90">
      <Loader2 className="animate-spin text-fuchsia-400" size={34} />
      <p className="text-[13px] text-white/60">Preparando el escenario…</p>
    </div>
  );
}

function StorageBanner() {
  const warn = useEditor((s) => s.storageWarning);
  if (!warn) return null;
  return (
    <div className="flex items-center gap-2 bg-amber-500/15 px-3 py-1.5 text-[11px] text-amber-100">
      <span className="flex-1">No se pudo guardar en este navegador (incógnito o sin espacio). Usa "Guardar proyecto" en Exportar.</span>
      <button onClick={() => useEditor.setState({ storageWarning: false })}>
        <X size={14} />
      </button>
    </div>
  );
}

// Main panels stay stable; each exposes only its own options inside the inspector.
const PANEL_OPTIONS: Partial<Record<PanelId, PanelId[]>> = {
  props: ['props','appearance','object-camera','animations','behaviors','shaders','character-code'],
  stage: ['stage','events','reset'],
  camera: ['camera'],
  templates: ['templates','saved'],
  effects: ['effects','rain'],
  preview: ['preview','performance'],
  export: ['export','import','generated','diagnostics','guide'],
};
const MAIN_PANELS: PanelId[] = ['props','stage','camera','templates','effects','preview','export'];
const panelOf = (id:PanelId):PanelId => MAIN_PANELS.find(parent=>PANEL_OPTIONS[parent]?.includes(id)) ?? id;
const optionLabel = (id:PanelId) => ({props:'Transformar',stage:'Ajustes',templates:'Oficiales',effects:'Estilo',preview:'Reproducción',export:'Para el juego'} as Partial<Record<PanelId,string>>)[id] ?? PANELS.find(p=>p.id===id)?.label;
function PanelContent({id}:{id:PanelId}) {
  const parent=panelOf(id);
  const options=PANEL_OPTIONS[parent]??[];
  return <>
    {options.length>1 && <nav className="studio-panel-options" aria-label="Opciones del panel">
      {options.map(tool=><button key={tool} data-stage-tool={tool} aria-label={`Opción: ${optionLabel(tool)}`} aria-pressed={id===tool} onClick={()=>useEditor.setState({panel:tool})}>{optionLabel(tool)}</button>)}
    </nav>}
    <ToolContent key={id} id={id}/>
  </>;
}
function PanelSelect({value}:{value:PanelId|null}) {
  return <select className="studio-stage-panel-select" aria-label="Panel de Stages" value={value?panelOf(value):''} onChange={e=>useEditor.setState({panel:(e.target.value||null) as PanelId|null})}>
    <option value="">Lienzo</option>
    {PANELS.filter(p=>['layers','assets',...MAIN_PANELS].includes(p.id)).map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
  </select>;
}

function MobileLayout() {
  const panel = useEditor((s) => s.panel);
  const full = useEditor((s) => s.sheetFull);
  const set = useEditor.setState;
  const info = PANELS.find((p) => p.id === panel);
  return (
    <div className="studio-stage-mobile flex h-full flex-col overflow-hidden bg-[#0b0916] text-white">
      <StorageBanner />
      <PanelSelect value={panel} />
      <div className="relative min-h-0 flex-1">
        <StageCanvas docked />
        <LoadingOverlay />
      </div>
      {/* los créditos no van en la hoja inferior: se abren a pantalla completa */}
      {panel && info && (
        <section className={cn('pss-sheet fl-panel flex shrink-0 flex-col rounded-t-3xl border-t border-white/10 bg-[#110d22] shadow-[0_-12px_40px_rgba(0,0,0,0.5)]', full ? 'h-[68%]' : 'h-[47%]')}>
          <div className="flex items-center gap-2 px-3 pb-1 pt-1.5">
            <button className="flex flex-1 flex-col items-center" onClick={() => set({ sheetFull: !full })} aria-label="Expandir panel">
              <span className="mb-1 h-1 w-10 rounded-full bg-white/20" />
              <span className="flex w-full items-center gap-2">
                <span className="studio-stage-sheet-title text-[14px] font-bold text-white">{info.title}</span>
                {full ? <ChevronDown size={16} className="text-white/40" /> : <ChevronUp size={16} className="text-white/40" />}
              </span>
            </button>
            <button className="flex h-9 w-9 items-center justify-center rounded-xl text-white/60 active:bg-white/10" onClick={() => set({ panel: null })} aria-label="Cerrar">
              <X size={18} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-6 pt-1">
            <PanelContent key={panel} id={panel} />
          </div>
        </section>
      )}
      <nav className="fl-mobile-tabs flex shrink-0 border-t border-white/[0.07] bg-[#0f0c1e] pb-[env(safe-area-inset-bottom)]">
        {PANELS.filter(p => ['layers','props','stage','assets','export'].includes(p.id)).map((p) => {
          const Icon = p.icon;
          const active = panel != null && panelOf(panel) === p.id;
          return (
            <button
              key={p.id}
              aria-pressed={active}
              onClick={() => set({ panel: active ? null : p.id })}
              className={cn('flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition', active ? 'text-fuchsia-300' : 'text-white/50')}
            >
              <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition', active && 'bg-fuchsia-500/20')}>
                <Icon size={19} />
              </span>
              {p.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function DesktopLayout() {
  const panel = useEditor((s) => s.panel);
  const name = useEditor((s) => s.project.settings.name);
  const [left, setLeft] = useState<'layers' | 'assets'>('layers');
  const right: PanelId = panel && !['layers','assets'].includes(panel) ? panel : 'props';
  useEffect(() => {
    if (panel === 'layers' || panel === 'assets') setLeft(panel);
  }, [panel]);
  const tabBtn = (active: boolean) =>
    cn('fl-tab flex-1 rounded-xl py-2 text-[12px] font-bold transition', active ? 'fl-selected bg-violet-500/25 text-white' : 'text-white/50 hover:text-white/80');
  return (
    <div className="studio-stage-desktop flex h-full flex-col overflow-hidden bg-[#0b0916] text-white">
      <StorageBanner />
      <header className="studio-stage-project">
        <div className="studio-stage-document">
          <Clapperboard size={20} />
          <div><small>ESCENARIO</small><strong>{name || 'Sin título'}</strong></div>
        </div>
        <div className="studio-stage-navigation fl-panel-tabs flex gap-1 p-2">
          {MAIN_PANELS.map((id) => (
            <button
              key={id}
              aria-pressed={panelOf(right) === id}
              className={tabBtn(panelOf(right) === id)}
              onClick={() => useEditor.setState({ panel: id })}
            >
              {PANELS.find(p => p.id === id)?.label}
            </button>
          ))}
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="fl-panel flex w-[310px] shrink-0 flex-col border-r border-white/[0.07] bg-[#100c20]">
          <div className="studio-panel-heading">
            <Layers size={18} />
            <div><strong>Explorador</strong><span>Organiza tu escena</span></div>
          </div>
          <div className="fl-panel-tabs flex gap-1 p-2">
            <button className={tabBtn(left === 'layers')} onClick={() => setLeft('layers')}>
              Capas
            </button>
            <button className={tabBtn(left === 'assets')} onClick={() => setLeft('assets')}>
              Recursos
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-6">{left === 'layers' ? <LayersPanel /> : <AssetsPanel />}</div>
        </aside>
        <main className="relative min-w-0 flex-1">
          <StageCanvas docked />
          <LoadingOverlay />
        </main>
        <aside className="fl-panel flex w-[360px] shrink-0 flex-col border-l border-white/[0.07] bg-[#100c20]">
          <div className="studio-panel-heading">
            <SlidersHorizontal size={18} />
            <div>
              <strong>Inspector</strong>
              <span>{right === 'props' ? 'Tu selección' : PANELS.find(p => p.id === right)?.title}</span>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-6">
            <PanelContent key={right} id={right} />
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function App() {
  const isDesktop = useIsDesktop();
  useBoot();
  useAutosave();
  useShortcuts();
  return (
    <>
      {isDesktop ? <DesktopLayout /> : <MobileLayout />}
      <input data-shortcut-project type="file" accept=".funklab,.psychstage,application/json" hidden onChange={async e=>{
        const file=e.target.files?.[0];e.target.value='';if(!file)return;
        const st=useEditor.getState();
        if(file.size>150000000){st.toast('El proyecto es demasiado grande','err');return;}
        if(!confirm('¿Abrir este proyecto y reemplazar el escenario actual?'))return;
        try{await importProjectFile(await file.text());st.toast('Proyecto abierto','ok');}catch(error){st.toast((error as Error).message,'err');}
      }} />
      <PickerHost />
      <Toasts />
    </>
  );
}

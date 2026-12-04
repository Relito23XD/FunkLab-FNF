import { useMemo, useState } from 'react';
import { Camera, CloudRain, FilePlus2, FolderCog, Gauge, Music, Palette, Repeat, RotateCcw, Sparkles } from 'lucide-react';
import { changeImageFolder, gatherIntoFolder, normFolder } from '../lib/assets';
import BaseStagesPanel from './BaseStagesPanel';
import { useEditor } from '../store';
import type { PerfMode, StageSettings, TargetVersion } from '../types';
import { newBehavior } from '../lib/defaults';
import { isCharacterLayer } from '../lib/characters';
import { loadDemo, newEmptyProject } from '../lib/demo';
import { Btn, Field, NumberInput, Section, Segmented, Select, SliderRow, TextInput, Toggle } from './ui';

const TARGET_INFO: Record<TargetVersion, string> = {
  '0.6': 'JSON clásico + .lua con makeLuaSprite / objectPlayAnimation. Para ports móviles 0.6.3.',
  '0.7': 'JSON con stageUI + .lua con playAnim, addOffset y animaciones por índices con loop.',
  '1.0': 'JSON + Lua compatibles con Psych 1.0 y P-Slice. Las capas se crean en Lua para evitar el fallo del cargador JSON; la web conserva sus datos editables.',
};

export default function StagePanel({ view = 'stage' }: { view?: 'stage' | 'camera' | 'effects' | 'preview' | 'templates' | 'saved' | 'events' | 'reset' | 'rain' | 'performance' }) {
  const s = useEditor((st) => st.project.settings);
  const commit = useEditor((st) => st.commit);
  const resetToOrigin = useEditor((st) => st.resetToOrigin);
  const assets = useEditor((st) => st.assets);
  const outside = useMemo(() => {
    const f = normFolder(s.imageFolder);
    return assets.filter((a) => a.role === 'stage' && (f ? !a.path.startsWith(f + '/') : a.path.includes('/')));
  }, [assets, s.imageFolder]);
  const lowQuality = useEditor((st) => st.lowQuality);
  const storyMode = useEditor((st) => st.storyMode);
  const showHud = useEditor((st) => st.showHud);
  const perfMode = useEditor((st) => st.perfMode);
  const setPerfMode = useEditor((st) => st.setPerfMode);
  const set = (patch: Partial<StageSettings>) =>
    commit((d) => {
      Object.assign(d.settings, patch);
    }, 'settings:' + Object.keys(patch).join());
  const uiOpts = ['normal', 'pixel'].includes(s.stageUI) ? ['normal', 'pixel'] : ['normal', 'pixel', s.stageUI];

  /* ---- lluvia del escenario: el rain.frag real, puesto en el fondo como hace P-Slice ---- */
  const [rainI, setRainI] = useState(0.4);

  const applyRain = () =>
    commit((d) => {
      // Explicit background action: attach rain only to image layers, never characters.
      for (const l of d.layers) {
        if (isCharacterLayer(l) || l.kind === 'square') continue;
        const rb = l.behaviors.find((b) => b.type === 'rain');
        if (rb) Object.assign(rb, { enabled: true, rainIntensity: rainI });
        else l.behaviors.push(newBehavior('rain', { rainScale: 7.2, rainIntensity: rainI }));
      }
    }, 'stageRain');
  const clearRain = () =>
    commit((d) => {
      for (const l of d.layers) l.behaviors = l.behaviors.filter((b) => b.type !== 'rain');
    }, 'stageRainClear');


  return (
    <div className="space-y-3">
      {view === 'stage' && (<Section title="Archivo y versión" icon={<FolderCog size={15} />}>
        <Field label="Nombre del escenario" hint="Será stages/NOMBRE.json. Úsalo en el chart como 'stage'. Mejor en minúsculas.">
          <TextInput value={s.name} onCommit={(v) => set({ name: v.trim().replace(/[^A-Za-z0-9_\-]/g, '_') })} mono />
        </Field>
        <Field label="Versión de Psych Engine">
          <Segmented
            value={s.target}
            options={[
              { value: '0.6', label: '0.6.x' },
              { value: '0.7', label: '0.7.x' },
              { value: '1.0', label: '1.0.x' },
            ]}
            onChange={(v) => set({ target: v })}
          />
        </Field>
        <p className="rounded-xl bg-violet-500/10 p-2.5 text-[11px] leading-snug text-violet-100/80">{TARGET_INFO[s.target]}</p>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Carpeta de imágenes" hint="Al cambiarla se mueven las imágenes ya subidas">
            <TextInput value={s.imageFolder} onCommit={(v) => changeImageFolder(v)} placeholder="(raíz de images/)" mono />
          </Field>
          <Field label="Carpeta del mod" hint="Vacío = mods/ directo">
            <TextInput value={s.modFolder} onCommit={(v) => set({ modFolder: v.trim().replace(/[^A-Za-z0-9_\- ]/g, '_') })} placeholder="MiMod" />
          </Field>
        </div>
        <div className="rounded-xl bg-black/25 p-2.5 font-mono text-[11px] leading-relaxed text-white/60">
          <span className="text-white/35">las imágenes irán en </span>
          <span className="text-emerald-300">
            mods/{s.modFolder.trim() ? s.modFolder.trim().replace(/[^A-Za-z0-9_\- ]/g, '_') + '/' : ''}images/{normFolder(s.imageFolder) ? normFolder(s.imageFolder) + '/' : ''}
          </span>
          <br />
          <span className="text-white/35">en el código: </span>
          <span className="text-violet-200">'{normFolder(s.imageFolder) ? normFolder(s.imageFolder) + '/' : ''}nombre'</span>
        </div>
        {outside.length > 0 && (
          <div className="space-y-2 rounded-xl border border-amber-400/25 bg-amber-500/10 p-2.5">
            <p className="text-[11px] leading-snug text-amber-100">
              {outside.length} imagen(es) están en otra carpeta (por ejemplo <span className="font-mono">{outside[0].path}</span>) y se exportarán ahí.
            </p>
            <Btn variant="soft" className="w-full" onClick={gatherIntoFolder}>
              Mover todas a images/{normFolder(s.imageFolder) || ''}
            </Btn>
          </div>
        )}
      </Section>)}

      {view === 'events' && (<Section title='Evento "Change Stage"' defaultOpen={false} icon={<Repeat size={15} />}>
        <Toggle
          checked={s.changeStageEvent}
          onChange={(v) => set({ changeStageEvent: v })}
          label="Incluir el evento en el ZIP"
          hint="custom_events/Change Stage.lua + .txt: cambia a otro escenario en mitad de la canción."
        />
        <p className="text-[11px] leading-snug text-white/50">
          Psych Engine no trae un evento para cambiar de escenario. Este sí: todos los escenarios que exportas desde aquí son compatibles. Exporta cada escenario, ponlos en el mismo mod y en el chart usa:
        </p>
        <div className="space-y-1 rounded-xl bg-black/25 p-2.5 text-[11px] leading-relaxed text-white/65">
          <p>
            Editor de charts → <b>Events</b> → <span className="font-mono text-fuchsia-200">Change Stage</span>
          </p>
          <p>
            Value 1: <span className="font-mono text-white/85">nombre del otro escenario</span> (para volver: <span className="font-mono text-white/85">{s.name || 'miescenario'}</span>)
          </p>
          <p>
            Value 2: vacío = instantáneo · <span className="font-mono">flash</span> · <span className="font-mono">flash:FF0000:0.5</span> · <span className="font-mono">fade</span> ·{' '}
            <span className="font-mono">fade:0.8</span>
          </p>
        </div>
        <p className="text-[11px] leading-snug text-white/40">
          Al empezar la canción el evento precarga los escenarios que aparecen en el chart (sin tirones). Al cambiar se aplican el zoom, la cámara, las posiciones de los personajes, sus shaders y si se ve Girlfriend de cada escenario. También funciona con escenarios de Psych 1.0 hechos solo con JSON (Stage Editor).
        </p>
      </Section>)}

      {view === 'camera' && (<Section title="Cámara" defaultOpen icon={<Camera size={15} />}>
        <SliderRow label="Zoom por defecto (defaultZoom)" value={s.defaultZoom} onChange={(v) => set({ defaultZoom: Math.max(0.05, v) })} min={0.3} max={2} step={0.01} />
        <SliderRow label="Velocidad de cámara (camera_speed)" value={s.cameraSpeed} onChange={(v) => set({ cameraSpeed: Math.max(0, v) })} min={0} max={4} step={0.05} />
        <Toggle checked={s.fixedCamera} onChange={(v) => set({ fixedCamera: v })} label="Cámara fija" hint="La cámara no sigue a nadie (estilo escenario estático)." />
        {s.fixedCamera && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <NumberInput label="X" value={s.fixedCamX} onChange={(v) => set({ fixedCamX: v })} step={10} precision={1} />
              <NumberInput label="Y" value={s.fixedCamY} onChange={(v) => set({ fixedCamY: v })} step={10} precision={1} />
            </div>
            <Btn
              variant="soft"
              className="w-full"
              onClick={() => {
                const v = useEditor.getState().view;
                set({ fixedCamX: Math.round(v.cx), fixedCamY: Math.round(v.cy) });
              }}
            >
              Usar el centro de la vista actual
            </Btn>
          </>
        )}
      </Section>)}

      {view === 'effects' && (<Section title="Estilo" icon={<Palette size={15} />}>
        <Toggle
          checked={s.isPixelStage}
          onChange={(v) => set({ isPixelStage: v, stageUI: v ? 'pixel' : s.stageUI === 'pixel' ? 'normal' : s.stageUI })}
          label="Escenario pixel (isPixelStage)"
          hint="Usa la interfaz pixel (estilo week 6). Las capas nuevas se crean sin suavizado."
        />
        <Field label="stageUI (0.7+)" hint="Interfaz de combo/cuenta atrás. Puedes escribir una personalizada.">
          <div className="flex gap-2">
            <Select value={s.stageUI} options={uiOpts.map((o) => ({ value: o, label: o }))} onChange={(v) => set({ stageUI: v })} className="flex-1" />
            <TextInput value={s.stageUI} onCommit={(v) => set({ stageUI: v.trim() || 'normal' })} className="w-32" mono />
          </div>
        </Field>
        <Field label="directory" hint="Carpeta de semana para assets compartidos. Normalmente vacío en mods.">
          <TextInput value={s.directory} onCommit={(v) => set({ directory: v.trim() })} mono />
        </Field>
      </Section>)}

      {view === 'preview' && (<Section title="Vista previa (▶)" icon={<Music size={15} />}>
        <div className="grid grid-cols-2 gap-2">
          <Field label="BPM">
            <NumberInput value={s.bpm} onChange={(v) => set({ bpm: Math.max(20, v) })} step={1} min={20} max={400} precision={1} />
          </Field>
          <div className="flex items-end">
            <Toggle checked={s.autoCamera} onChange={(v) => set({ autoCamera: v })} label="Cámara auto" />
          </div>
        </div>
        <p className="text-[11px] text-white/40">Con "Cámara auto", al reproducir la cámara alterna DAD → BF cada sección (4 beats) con el zoom en beat, como en una canción.</p>
        <Toggle checked={lowQuality} onChange={(v) => useEditor.setState({ lowQuality: v })} label="Simular Low Quality" hint="Oculta las capas 'Solo HQ' y muestra las 'Solo LQ'." />
        <Toggle checked={storyMode} onChange={(v) => useEditor.setState({ storyMode: v })} label="Simular Story Mode" />
        <Toggle checked={showHud} onChange={(v) => useEditor.setState({ showHud: v })} label="HUD falso en vista de juego" hint="Flechas, barra de vida y zonas del hitbox móvil." />
      </Section>)}

      {view === 'performance' && (<Section title="Optimización de la web" defaultOpen={false} icon={<Gauge size={15} />}>
        <p className="text-[11px] leading-snug text-white/50">
          Por defecto nada se pixela: la web optimiza por dentro sin tocar la calidad visual. Si usas un móvil modesto o un escenario gigante,
          puedes activar uno de los modos opcionales (nunca afectan al ZIP exportado).
        </p>
        <Segmented
          value={perfMode}
          options={[
            { value: 'nitido', label: 'Nítido (100%)' },
            { value: 'equilibrado', label: 'Fluido' },
            { value: 'rendimiento', label: 'Ahorro' },
          ]}
          onChange={(v) => setPerfMode(v as PerfMode)}
        />
        <div className="rounded-xl border border-white/10 bg-black/25 p-2.5 text-[11px] leading-snug text-white/70">
          {perfMode === 'nitido' && (
            <>
              <b className="text-violet-200">Nítido (por defecto — sin pixelar):</b> resolución nativa completa en capas, personajes, lluvia y
              shaders <span className="font-mono">.frag</span>. Optimiza sin pérdida reutilizando texturas directamente en la GPU, refractando solo
              sub-regiones, descartando objetos fuera de cámara y pausando en pestañas ocultas.
            </>
          )}
          {perfMode === 'equilibrado' && (
            <>
              <b className="text-emerald-200">Fluido (optimización ligera):</b> mantiene la imagen nítida sin pixelar, limitando la densidad de
              pantalla a 1.5x, fijando el refresco en 60 FPS y procesando texturas gigantes de shaders hasta calidad HD (1600 px).
            </>
          )}
          {perfMode === 'rendimiento' && (
            <>
              <b className="text-amber-200">Ahorro máximo (opcional para equipos lentos):</b> reduce el lienzo a 1x DPR, limita la vista previa a 30
              FPS y baja la resolución interna de efectos pesados mientras editas. El escenario exportado sigue saliendo a máxima calidad.
            </>
          )}
        </div>
      </Section>)}

      {view === 'rain' && (<Section title="Lluvia del escenario" defaultOpen icon={<CloudRain size={15} />}>
        <p className="text-[11px] leading-snug text-white/50">
          El <span className="font-mono">rain.frag</span> del mod <b className="text-white/75">Lluvia</b> (el RainShader de P-Slice): 4 capas de
          gotas a distintas profundidades que refractan el dibujo y lo tiñen de azul. Se pone en las capas del fondo, como hace P-Slice, y se
          exporta en <span className="font-mono">shaders/rain.frag</span>. Para ponérselo a una capa concreta, añádeselo en sus Comportamientos.
        </p>
        <div className="space-y-2.5 rounded-xl border border-sky-400/25 bg-sky-500/[0.06] p-3">
          <SliderRow label="intensidad (iIntensity)" value={rainI} onChange={setRainI} min={0} max={1} step={0.01} />
          <div className="grid grid-cols-2 gap-2">
            <Btn variant="soft" onClick={applyRain}>
              <CloudRain size={14} /> Poner lluvia
            </Btn>
            <Btn variant="danger" onClick={clearRain}>
              Quitar lluvia
            </Btn>
          </div>
          <p className="text-[10px] leading-snug text-white/35">
            En modo Nítido se calcula a resolución completa re-muestreando únicamente cada gota; en el juego corre el .frag real en GPU.
          </p>
        </div>
      </Section>)}

      {(view === 'templates' || view === 'saved') && <BaseStagesPanel view={view} />}

      {view === 'reset' && (<Section title="Proyecto y restablecer" icon={<Sparkles size={15} />} defaultOpen={false}>
        <p className="text-[11px] text-white/40">Tu proyecto se guarda solo en este navegador. Para pasarlo a otro dispositivo usa "Guardar proyecto" en Exportar.</p>
        <Btn
          variant="danger"
          className="w-full"
          onClick={() => {
            if (confirm('¿Restablecer el escenario al estado original (el que tenía al abrirlo o importarlo)?')) resetToOrigin();
          }}
        >
          <RotateCcw size={15} /> Restablecer al estado original
        </Btn>
        <p className="text-[11px] leading-snug text-white/35">Deshace todo lo que hayas cambiado desde que cargaste el escenario. Se puede deshacer con Ctrl+Z.</p>
        <div className="grid grid-cols-2 gap-2">
          <Btn
            onClick={() => {
              if (confirm('¿Empezar un escenario vacío? Se borrará el proyecto actual (guárdalo antes si lo necesitas).')) newEmptyProject();
            }}
          >
            <FilePlus2 size={15} /> Nuevo vacío
          </Btn>
          <Btn
            variant="soft"
            onClick={() => {
              if (confirm('¿Cargar el escenario de ejemplo? Se reemplazará el proyecto actual.')) loadDemo();
            }}
          >
            <Sparkles size={15} /> Ejemplo
          </Btn>
        </div>
      </Section>)}
    </div>
  );
}

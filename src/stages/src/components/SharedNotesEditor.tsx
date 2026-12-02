import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { CharacterSlot, SharedNote } from '../types';
import { useEditor } from '../store';
import { characterInfo, characterSetup, characterSlots, extraCharacter } from '../lib/characters';
import { newSharedNote, sharedNoteIssues, sharedNoteName } from '../lib/sharedNotes';
import { Btn, Field, IconBtn, Select, TextInput } from './ui';
import { CharThumb } from './CharVisuals';
import SingingAnimationEditor from './SingingAnimationEditor';

export default function SharedNotesEditor({ slot }: { slot: CharacterSlot }) {
  const project = useEditor((s) => s.project);
  const loaded = useEditor((s) => s.loaded);
  const commit = useEditor((s) => s.commit);
  const [selected, setSelected] = useState('');
  const notes = project.sharedNotes ?? [];
  const note = notes.find((item) => item.id === selected) ?? notes.find((item) => item.singers.includes(slot)) ?? notes[0];
  const slots = characterSlots(project);
  const update = (patch: Partial<SharedNote>, key?: string) => {
    if (!note) return;
    commit((draft) => {
      const target = (draft.sharedNotes ?? []).find((item) => item.id === note.id);
      if (target) Object.assign(target, patch);
    }, `shared-note:${note.id}:${key ?? Object.keys(patch).join()}`);
  };
  const create = () => {
    let id = '';
    commit((draft) => {
      const added = newSharedNote(draft, slot);
      draft.sharedNotes ??= [];
      draft.sharedNotes.push(added);
      id = added.id;
    });
    setSelected(id);
  };
  const issue = note ? sharedNoteIssues(project).find((message) => message.includes(`"${note.noteType}"`)) : null;

  return (
    <div className="space-y-3">
      <p className="text-[11px] leading-snug text-white/50">Una misma nota hace cantar a los personajes que marques. Las otras notas mantienen sus ajustes actuales.</p>
      {!note ? (
        <Btn variant="soft" className="w-full" onClick={create} disabled={!loaded}><Plus size={15} /> Crear nota compartida</Btn>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Select value={note.id} options={notes.map((item) => ({ value: item.id, label: item.noteType }))} onChange={setSelected} />
            </div>
            <IconBtn title="Crear otra nota compartida" onClick={create}><Plus size={16} /></IconBtn>
            <IconBtn title="Eliminar esta nota compartida" onClick={() => {
              commit((draft) => { draft.sharedNotes = (draft.sharedNotes ?? []).filter((item) => item.id !== note.id); });
              setSelected('');
            }}><Trash2 size={15} /></IconBtn>
          </div>
          <Field label="Tipo de nota compartida" hint="El ZIP incluye este tipo en custom_notetypes/. Asignalo a las notas del chart que cantaran juntos.">
            <TextInput value={note.noteType} onCommit={(value) => update({ noteType: sharedNoteName(value) })} />
          </Field>
          <Field label="Lado del chart">
            <Select value={note.side} options={[{ value: 'both', label: 'Ambos lados' }, { value: 'dad', label: 'Solo notas del oponente' }, { value: 'boyfriend', label: 'Solo notas del jugador' }]} onChange={(side) => update({ side })} />
          </Field>
          <SingingAnimationEditor value={note} onChange={update} subjects={note.singers.map((singer) => ({ label: characterInfo(project, singer).label, character: characterSetup(project, singer)?.custom }))} />
          <fieldset className="space-y-1">
            <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-violet-200/70">Personajes que cantan</legend>
            <div className="mb-1 flex items-center gap-2 text-[11px]">
              <span className="flex-1 text-white/50" aria-live="polite">{note.singers.filter((singer) => slots.includes(singer)).length} de {slots.length} seleccionados</span>
              <button type="button" onClick={() => update({ singers: slots })} className="py-1 text-violet-300 hover:text-white">Todos</button>
              <button type="button" onClick={() => update({ singers: [] })} className="py-1 text-white/45 hover:text-white">Ninguno</button>
            </div>
            {slots.map((singer) => {
              const info = characterInfo(project, singer);
              const extra = extraCharacter(project, singer);
              const label = singer === 'boyfriend' ? 'BF - Boyfriend' : singer === 'dad' ? 'DAD - Oponente' : singer === 'gf' ? 'GF - Girlfriend' : info.label;
              const inactive = singer === 'gf' && project.settings.hideGirlfriend ? 'oculta' : extra && !extra.custom ? 'sin personaje' : null;
              return (
                <label key={singer} className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-2 transition hover:bg-white/[0.05]">
                  <input type="checkbox" aria-label={label} checked={note.singers.includes(singer)} onChange={(event) => update({ singers: event.target.checked ? [...new Set([...note.singers, singer])] : note.singers.filter((value) => value !== singer) })} className="h-4 w-4 shrink-0 accent-violet-500" />
                  <CharThumb charKey={singer} size={25} />
                  <span className="min-w-0 flex-1 truncate text-[12px] text-white/85">{label}</span>
                  {inactive && <span className="text-[10px] text-amber-200/70">{inactive}</span>}
                </label>
              );
            })}
          </fieldset>
          {issue && <p role="alert" className="text-[11px] leading-snug text-amber-200">{issue}</p>}
          <p className="text-[10px] leading-snug text-white/40">En estas notas solo cantan los marcados, sin duplicar el canto de BF o DAD. Puedes crear otros tipos con grupos diferentes.</p>
        </>
      )}
    </div>
  );
}
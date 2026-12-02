import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { CharacterSlot, ExtraNoteVariant, SingingAnimationSettings } from '../types';
import { useEditor } from '../store';
import { extraCharacter } from '../lib/characters';
import { extraNoteVariantIssues, newExtraNoteVariant, noteTypeName } from '../lib/singingVariants';
import { Btn, Field, IconBtn, Select, TextInput, Toggle } from './ui';
import SingingAnimationEditor from './SingingAnimationEditor';

export default function ExtraNoteVariantsEditor({ slot }: { slot: CharacterSlot }) {
  const project = useEditor((s) => s.project);
  const loaded = useEditor((s) => s.loaded);
  const commit = useEditor((s) => s.commit);
  const [selected, setSelected] = useState('');
  const extra = extraCharacter(project, slot);
  if (!extra) return null;
  const variants = extra.noteVariants ?? [];
  const variant = variants.find((item) => item.id === selected) ?? variants[0];
  const create = (kind: 'alt' | 'custom') => {
    let id = '';
    commit((draft) => {
      const target = extraCharacter(draft, slot);
      if (!target) return;
      const added = newExtraNoteVariant(draft, target, kind);
      target.noteVariants ??= [];
      target.noteVariants.push(added);
      id = added.id;
    });
    setSelected(id);
  };
  const update = (patch: Partial<ExtraNoteVariant> | Partial<SingingAnimationSettings>) => {
    if (!variant) return;
    commit((draft) => {
      const target = extraCharacter(draft, slot)?.noteVariants?.find((item) => item.id === variant.id);
      if (target) {
        Object.assign(target, patch);
        target.animation = target.animation === 'alt' ? 'alt' : 'custom';
      }
    }, `extra-variant:${slot}:${variant.id}:${Object.keys(patch).join()}`);
  };
  const issue = variant ? extraNoteVariantIssues(project).find((message) => message.includes(`"${variant.noteType}"`) || message.includes(`"${extra.name}"`)) : null;

  return <div className="space-y-3">
    <p className="text-[11px] leading-snug text-white/50">Alt Animation del chart ya usa -alt cuando el extra sigue las notas de ese lado. Aqui puedes crear tipos Alt dedicados o notas con otro nombre y sufijo, sin reemplazar el canto habitual.</p>
    <div className="grid grid-cols-2 gap-2">
      <Btn variant="soft" onClick={() => create('alt')} disabled={!loaded}><Plus size={14} /> Nota Alt</Btn>
      <Btn variant="soft" onClick={() => create('custom')} disabled={!loaded}><Plus size={14} /> Personalizada</Btn>
    </div>
    {variant && <>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1"><Select value={variant.id} options={variants.map((item) => ({ value: item.id, label: item.noteType }))} onChange={setSelected} /></div>
        <IconBtn title="Eliminar esta variante" onClick={() => {
          commit((draft) => {
            const target = extraCharacter(draft, slot);
            if (target) target.noteVariants = (target.noteVariants ?? []).filter((item) => item.id !== variant.id);
          });
          setSelected('');
        }}><Trash2 size={15} /></IconBtn>
      </div>
      <Field label="Nombre de la nota alternativa" hint="Este es el Note Type que elegiras en el chart. Puede ser distinto del sufijo de sus animaciones.">
        <TextInput value={variant.noteType} onCommit={(text) => update({ noteType: noteTypeName(text, 'Nota alternativa') })} />
      </Field>
      <Field label="Lado de la nota alternativa">
        <Select value={variant.side} options={[{ value: 'both', label: 'Ambos lados' }, { value: 'dad', label: 'Solo notas del oponente' }, { value: 'boyfriend', label: 'Solo notas del jugador' }]} onChange={(side) => update({ side })} />
      </Field>
      <SingingAnimationEditor value={variant} onChange={update} allowChart={false} subjects={[{ label: extra.name, character: extra.custom }]} />
      <Toggle checked={variant.exclusive} onChange={(exclusive) => update({ exclusive })} label="Evitar el canto automatico de BF/DAD" hint="Otros extras conservan sus ajustes. Para elegir todos los participantes usa una nota compartida." />
      {issue && <p role="alert" className="text-[11px] leading-snug text-amber-200">{issue}</p>}
      <p className="text-[10px] leading-snug text-white/40">El ZIP incluye custom_notetypes/. Para cambiar tambien a varios participantes, usa la animacion Alt o personalizada de una nota compartida.</p>
    </>}
  </div>;
}
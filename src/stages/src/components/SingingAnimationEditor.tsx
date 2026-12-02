import type { CustomChar, SingingAnimationMode, SingingAnimationSettings } from '../types';
import { animationSuffix, missingSingingAnimations, singingAnimationIssues, singingSuffix, SING_ANIMATIONS } from '../lib/singingVariants';
import { Field, Select, TextInput, Toggle } from './ui';

export default function SingingAnimationEditor({ value, onChange, allowChart = true, subjects = [] }: {
  value: SingingAnimationSettings;
  onChange: (patch: Partial<SingingAnimationSettings>) => void;
  allowChart?: boolean;
  subjects?: { label: string; character: CustomChar | null | undefined }[];
}) {
  const mode = value.animation ?? 'chart';
  const suffix = singingSuffix(value);
  const examples = suffix === null ? [] : SING_ANIMATIONS.map((name) => name + (mode === 'custom' && !suffix ? '-custom' : suffix));
  const issue = singingAnimationIssues(value)[0];
  return (
    <div className="space-y-3">
      <Field label="Animacion de canto">
        <Select value={mode} options={[
          ...(allowChart ? [{ value: 'chart', label: 'Seguir el chart (normal / Alt)' }, { value: 'normal', label: 'Canto normal' }] : []),
          { value: 'alt', label: 'Alt (-alt)' },
          { value: 'custom', label: 'Personalizada (otro sufijo)' },
        ]} onChange={(animation) => onChange({ animation: animation as SingingAnimationMode, ...(animation === 'custom' && value.animationSuffix === undefined ? { animationSuffix: '-custom' } : {}) })} />
      </Field>
      {mode === 'custom' && (
        <Field label="Sufijo de la animacion" hint="Puedes escribir angry, -angry o _robot. El nombre de la nota se configura aparte.">
          <TextInput value={value.animationSuffix ?? '-custom'} onCommit={(text) => onChange({ animationSuffix: animationSuffix(text) })} placeholder="-angry" mono />
        </Field>
      )}
      {examples.length > 0 && <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-white/65">Nombres requeridos en el JSON del personaje:</p>
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono text-[11px] text-violet-200">
          {examples.map((name) => <code key={name} className="break-all">{name}</code>)}
        </div>
        <p className="text-[10px] leading-snug text-white/40">Son los valores de anim, no los prefijos del XML. Deben existir con sus sprites y offsets; no se crean animaciones nuevas.</p>
      </div>}
      {suffix !== null && mode !== 'normal' && <>
        <Toggle checked={value.fallbackToNormal !== false} onChange={(fallbackToNormal) => onChange({ fallbackToNormal })} label="Usar canto normal si falta la variante" hint="Si lo desactivas, una direccion que no exista no se reproduce." />
        <p className="text-[10px] leading-snug text-white/40">Para sustains puedes incluir {`singLEFT${suffix || '-custom'}-hold`} y su variante -loop. Las cuatro direcciones siguen el mismo formato.</p>
      </>}
      {issue && <p role="alert" className="text-[11px] leading-snug text-amber-200">{issue}</p>}
      {suffix && subjects.map(({ label, character }) => {
        const missing = character ? missingSingingAnimations(character, value) : [];
        return missing.length ? <p key={label} className="text-[10px] leading-snug text-amber-200/85">{label}: no incluye {missing.join(', ')}.{value.fallbackToNormal !== false ? ' Se usara el canto normal disponible.' : ' Esas direcciones no se reproduciran.'}</p> : null;
      })}
    </div>
  );
}
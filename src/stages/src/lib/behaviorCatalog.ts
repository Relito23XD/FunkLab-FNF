import type { Behavior, BehaviorType } from "../types";

/** One entry per basic effect. FNF presets only appear when they add real configuration. */
export const BEHAVIOR_GROUPS: {
  id: string;
  label: string;
  types: BehaviorType[];
}[] = [
  {
    id: "motion",
    label: "Movimiento",
    types: ["float", "swing", "spin", "scroll", "orbit", "shake", "breathe"],
  },
  {
    id: "rhythm",
    label: "Ritmo",
    types: ["beatAnim", "danceLR", "beatBump", "passBy"],
  },
  {
    id: "light",
    label: "Luz y clima",
    types: ["fade", "blink", "lightCycle", "lightning", "rain"],
  },
  { id: "code", label: "Código", types: ["custom", "frag"] },
];

// The renderer can apply only one rain / custom fragment shader per layer.
// Keep the first enabled instance (or the first when all are off), preserving order.
export const SINGLE_BEHAVIORS = new Set<BehaviorType>(["rain", "frag"]);
export function withoutDuplicateBehaviors(items: Behavior[]): Behavior[] {
  const keep = new Map<BehaviorType, Behavior>();
  for (const item of items) {
    if (!SINGLE_BEHAVIORS.has(item.type)) continue;
    const first = keep.get(item.type);
    if (!first || (!first.enabled && item.enabled)) keep.set(item.type, item);
  }
  return items.filter(
    (item) => !SINGLE_BEHAVIORS.has(item.type) || keep.get(item.type) === item,
  );
}
export const catalogText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

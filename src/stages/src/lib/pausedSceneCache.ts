import type { Drawable } from "./render";
import type { PerfMode } from "../types";

// Conservative equality: any changed render input invalidates the raster.
export function sameDrawables(a: Drawable[], b: Drawable[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i],
      y = b[i];
    const keys = Object.keys(x) as (keyof Drawable)[];
    if (keys.length !== Object.keys(y).length) return false;
    for (const key of keys) {
      if (key === "box") continue;
      if (x[key] !== y[key]) return false;
    }
    for (const key of ["a", "b", "c", "d", "e", "f"] as const)
      if (x.box[key] !== y.box[key]) return false;
  }
  return true;
}

/** Two transparent static segments around the selected object. No artwork is changed.
 * Only source-over is associative: special blend modes, rain and custom shaders
 * must use the regular renderer. Keep a strict 48 MiB total backing-store budget.
 */
export class PausedSceneCache {
  private segments: {
    canvas: HTMLCanvasElement;
    items: Drawable[];
    dpr: number;
    mode: PerfMode;
  }[] = [];
  clear() {
    this.segments = [];
  }
  draw(
    ctx: CanvasRenderingContext2D,
    items: Drawable[],
    selectedId: string | null,
    width: number,
    height: number,
    dpr: number,
    mode: PerfMode,
    paint: (ctx: CanvasRenderingContext2D, d: Drawable) => void,
  ) {
    const selected = items.findIndex((d) => d.id === selectedId);
    if (
      selected < 0 ||
      width * height * 4 * 2 > 48 * 1024 * 1024 ||
      items.some((d) => d.blend !== "source-over" || d.rain || d.frag)
    ) {
      this.clear();
      for (const d of items) paint(ctx, d);
      return;
    }
    const groups = [items.slice(0, selected), items.slice(selected + 1)];
    const composite = (index: number) => {
      const group = groups[index];
      let entry = this.segments[index];
      if (
        !entry ||
        entry.canvas.width !== width ||
        entry.canvas.height !== height ||
        entry.dpr !== dpr ||
        entry.mode !== mode ||
        !sameDrawables(entry.items, group)
      ) {
        const canvas = entry?.canvas ?? document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const target = canvas.getContext("2d");
        if (!target) {
          for (const d of group) paint(ctx, d);
          return;
        }
        for (const d of group) paint(target, d);
        entry = { canvas, items: group, dpr, mode };
        this.segments[index] = entry;
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(entry.canvas, 0, 0);
      ctx.restore();
    };
    composite(0);
    paint(ctx, items[selected]);
    composite(1);
  }
}

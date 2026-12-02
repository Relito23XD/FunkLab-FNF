import type { SparrowFrame } from '../types';
import { parseAtlas, type AtlasType } from './sparrow';
import { loadImageFromBlob } from './util';

export interface RuntimeAsset {
  id: string;
  img: HTMLImageElement;
  frames: SparrowFrame[] | null;
  /** texto del atlas (.xml Sparrow o .txt Packer) */
  xml: string | null;
  atlasType: AtlasType | null;
  png: Blob;
  tints: Map<string, HTMLCanvasElement>;
}

const runtime = new Map<string, RuntimeAsset>();
const tintCache = new Map<string, { rt: RuntimeAsset; color: string; bytes: number }>();
const TINT_BUDGET = 64 * 1024 * 1024;
let tintBytes = 0;
const listeners = new Set<() => void>();
let runtimeVersion = 0;
export const getRuntimeVersion = () => runtimeVersion;

export function onRuntimeChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function emit() {
  runtimeVersion++;
  listeners.forEach((f) => f());
}

function releaseTints(rt: RuntimeAsset) {
  for (const [key, entry] of tintCache) if (entry.rt === rt) {
    tintBytes -= entry.bytes;
    tintCache.delete(key);
  }
  rt.tints.clear();
}

export async function registerRuntime(id: string, png: Blob, xml: string | null): Promise<RuntimeAsset> {
  const img = await loadImageFromBlob(png);
  const atlas = parseAtlas(xml);
  const rt: RuntimeAsset = { id, img, frames: atlas ? atlas.frames : null, atlasType: atlas ? atlas.type : null, xml, png, tints: new Map() };
  const old = runtime.get(id);
  if (old) { releaseTints(old); URL.revokeObjectURL(old.img.src); }
  runtime.set(id, rt);
  emit();
  return rt;
}

export function setRuntimeXml(id: string, xml: string | null) {
  const rt = runtime.get(id);
  if (!rt) return;
  const atlas = parseAtlas(xml);
  rt.xml = xml;
  rt.frames = atlas ? atlas.frames : null;
  rt.atlasType = atlas ? atlas.type : null;
  emit();
}

export function getRuntime(id: string | null | undefined): RuntimeAsset | undefined {
  if (!id) return undefined;
  return runtime.get(id);
}

export function removeRuntime(id: string) {
  const rt = runtime.get(id);
  if (rt) { releaseTints(rt); URL.revokeObjectURL(rt.img.src); }
  runtime.delete(id);
  emit();
}

export function clearRuntime() {
  runtime.forEach((rt) => URL.revokeObjectURL(rt.img.src));
  runtime.clear();
  tintCache.clear();
  tintBytes = 0;
  emit();
}

/** Imagen tintada (multiplicación de color como FlxSprite.color) */
export function getTinted(rt: RuntimeAsset, hex: string): CanvasImageSource {
  if (!hex || hex === 'FFFFFF') return rt.img;
  let c = rt.tints.get(hex);
  const key = rt.id + '\u0000' + hex;
  const cached = tintCache.get(key);
  if (cached) { tintCache.delete(key); tintCache.set(key, cached); }
  if (!c) {
    c = document.createElement('canvas');
    c.width = rt.img.naturalWidth;
    c.height = rt.img.naturalHeight;
    const g = c.getContext('2d');
    if (!g) return rt.img;
    g.drawImage(rt.img, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = '#' + hex;
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(rt.img, 0, 0);
    rt.tints.set(hex, c);
    const bytes = c.width * c.height * 4;
    tintCache.set(key, { rt, color: hex, bytes });
    tintBytes += bytes;
    // Drop cache ownership, not live canvases still being painted by the browser.
    while (tintBytes > TINT_BUDGET && tintCache.size > 1) {
      const oldestKey = tintCache.keys().next().value!;
      const oldest = tintCache.get(oldestKey)!;
      oldest.rt.tints.delete(oldest.color);
      tintBytes -= oldest.bytes;
      tintCache.delete(oldestKey);
    }
  }
  return c;
}

let probe: HTMLCanvasElement | null = null;
let probeCtx: CanvasRenderingContext2D | null = null;

/** Alfa (0-255) del pixel de la imagen en coordenadas de atlas */
export function alphaAt(rt: RuntimeAsset, px: number, py: number): number {
  if (px < 0 || py < 0 || px >= rt.img.naturalWidth || py >= rt.img.naturalHeight) return 0;
  if (!probe) {
    probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    probeCtx = probe.getContext('2d', { willReadFrequently: true });
  }
  if (!probeCtx) return 255;
  probeCtx.clearRect(0, 0, 1, 1);
  probeCtx.drawImage(rt.img, Math.floor(px), Math.floor(py), 1, 1, 0, 0, 1, 1);
  return probeCtx.getImageData(0, 0, 1, 1).data[3];
}

import type { EditorState } from '../store';
import type { PerfMode } from '../types';

export interface PerfConfig {
  /** DPR máximo del canvas principal */
  dprMax: number;
  /** Lado máximo de texturas WebGL para .frag propios (0 = límite nativo de la GPU) */
  fragMaxSide: number;
  /** Píxeles máximos al procesar adjustColor/dropShadow en CPU (0 = resolución nativa completa) */
  erectMaxPixels: number;
  /** Área máxima (px²) para el buffer de lluvia (0 = resolución nativa completa) */
  rainMaxArea: number;
  /** Límite de fotogramas por segundo durante la reproducción (0 = refresco nativo) */
  fpsCap: number;
  /** Calidad alta de interpolación bilineal cuando el suavizado del sprite está activo */
  highQualityAA: boolean;
}

// Reuse immutable presets: queried on every animation frame and shader pass.
const PERF_CONFIGS: Record<PerfMode, Readonly<PerfConfig>> = {
  equilibrado: Object.freeze({
    dprMax: 1.5, fragMaxSide: 1600, erectMaxPixels: 2_400_000,
    rainMaxArea: 1440 * 900, fpsCap: 60, highQualityAA: false,
  }),
  rendimiento: Object.freeze({
    dprMax: 1, fragMaxSide: 640, erectMaxPixels: 900_000,
    rainMaxArea: 512 * 512, fpsCap: 30, highQualityAA: false,
  }),
  nitido: Object.freeze({
    dprMax: 2.5, fragMaxSide: 0, erectMaxPixels: 0,
    rainMaxArea: 0, fpsCap: 0, highQualityAA: true,
  }),
};
export function perfConfig(mode: PerfMode = 'nitido'): Readonly<PerfConfig> {
  return PERF_CONFIGS[mode] ?? PERF_CONFIGS.nitido;
}

export interface CanvasBounds { left: number; top: number; right: number; bottom: number }
export interface MatrixValues { a: number; b: number; c: number; d: number; e: number; f: number }

export function transformedBounds(m: MatrixValues, left: number, top: number, right: number, bottom: number): CanvasBounds {
  const x1 = m.a * left + m.c * top + m.e;
  const x2 = m.a * right + m.c * top + m.e;
  const x3 = m.a * right + m.c * bottom + m.e;
  const x4 = m.a * left + m.c * bottom + m.e;
  const y1 = m.b * left + m.d * top + m.f;
  const y2 = m.b * right + m.d * top + m.f;
  const y3 = m.b * right + m.d * bottom + m.f;
  const y4 = m.b * left + m.d * bottom + m.f;
  return { left: Math.min(x1, x2, x3, x4), top: Math.min(y1, y2, y3, y4), right: Math.max(x1, x2, x3, x4), bottom: Math.max(y1, y2, y3, y4) };
}

export function boundsIntersect(a: CanvasBounds, b: CanvasBounds, margin = 0): boolean {
  return a.right >= b.left - margin && a.left <= b.right + margin && a.bottom >= b.top - margin && a.top <= b.bottom + margin;
}

export function virtualRowWindow(count: number, rowHeight: number, listTop: number, viewportTop: number, viewportHeight: number, overscan = 5) {
  const start = Math.max(0, Math.min(count, Math.floor((viewportTop - listTop) / rowHeight) - overscan));
  const end = Math.max(start, Math.min(count, Math.ceil((viewportTop + viewportHeight - listTop) / rowHeight) + overscan));
  return { start, end };
}

const canvasKeys = ['project', 'assets', 'view', 'focus', 'playing', 'selectedId', 'showGrid', 'snap', 'parallax', 'lowQuality', 'storyMode', 'showHud', 'perfMode', 'loaded', 'fitRequest'] as const;
export function canvasStateChanged(state: EditorState, previous: EditorState): boolean {
  return canvasKeys.some((key) => state[key] !== previous[key]);
}
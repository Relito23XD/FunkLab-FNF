/**
 * Ejecuta y valida fragment shaders (.frag) de Psych Engine / P-Slice en la vista previa con WebGL,
 * garantizando compatibilidad 1:1 con FlxRuntimeShader de OpenFL / Flixel.
 *
 * En Psych Engine real, `#pragma header` define `bitmap`, `openfl_TextureCoordv`,
 * `openfl_TextureSize`, `flixel_texture2D(...)` y las variables de transformación de color de
 * OpenFL, pero NO declara `uTime`, `iTime` ni `elapsed`. Cualquier uniform extra debe declararse
 * explícitamente en el `.frag` (por ejemplo `uniform float uTime;`).
 */

const VERT =
  'attribute vec2 aPos;attribute vec2 aTex;varying vec2 openfl_TextureCoordv;' +
  'void main(){gl_Position=vec4(aPos,0.0,1.0);openfl_TextureCoordv=aTex;}';

let glCanvas: HTMLCanvasElement | null = null;
let gl: WebGLRenderingContext | null = null;
let hwMaxSide = 4096;
let stageCanvas: HTMLCanvasElement | null = null;
let stageCtx: CanvasRenderingContext2D | null = null;
let quadBuf: WebGLBuffer | null = null;
let texBuf: WebGLBuffer | null = null;

/** Texturas ya subidas a la GPU por firma de contenido (`sig@WxH`) */
const texPool = new Map<string, WebGLTexture>();
const MAX_TEX_POOL = 64;

/** Caché de salida para shaders estáticos (que no usan uTime/iTime/elapsed) */
const staticOutPool = new Map<string, HTMLCanvasElement>();
const MAX_STATIC_POOL = 20;

interface ProgEntry {
  prog: WebGLProgram;
  uBitmap: WebGLUniformLocation | null;
  uSize: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uITime: WebGLUniformLocation | null;
  uElapsed: WebGLUniformLocation | null;
  uIResolution: WebGLUniformLocation | null;
  iResDim: 2 | 3 | 0;
  uAlpha: WebGLUniformLocation | null;
  uHasColorTransform: WebGLUniformLocation | null;
  uHasTransform: WebGLUniformLocation | null;
  aPos: number;
  aTex: number;
  animated: boolean;
}

const progs = new Map<string, ProgEntry>();
const broken = new Map<string, string>();

function hashFrag(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Quita comentarios // y /* ... *\/ conservando saltos de línea para analizar tokens GLSL reales */
export function stripGlslComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, '');
}

export interface FragUniformInfo {
  hasPragmaHeader: boolean;
  uTimeDeclared: boolean;
  uTimeUsed: boolean;
  iTimeDeclared: boolean;
  iTimeUsed: boolean;
  elapsedDeclared: boolean;
  elapsedUsed: boolean;
  iResolutionDeclared: 'vec2' | 'vec3' | null;
  iResolutionUsed: boolean;
  animated: boolean;
}

/** Analiza qué uniforms declara y usa realmente un código .frag */
export function fragUniforms(code: string): FragUniformInfo {
  const clean = stripGlslComments(code.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
  const hasPragmaHeader = /^\s*#pragma\s+header\b/m.test(clean);

  const uTimeDeclRe = /\buniform\s+(?:(?:highp|mediump|lowp)\s+)?float\s+uTime\b/;
  const iTimeDeclRe = /\buniform\s+(?:(?:highp|mediump|lowp)\s+)?float\s+iTime\b/;
  const elapsedDeclRe = /\buniform\s+(?:(?:highp|mediump|lowp)\s+)?float\s+elapsed\b/;
  const iResDeclMatch = clean.match(/\buniform\s+(?:(?:highp|mediump|lowp)\s+)?(vec2|vec3)\s+iResolution\b/);

  const withoutDecls = clean
    .replace(/\buniform\s+[^;]+;/g, '')
    .replace(/^\s*#pragma\s+header[^\n]*$/gm, '');

  const uTimeDeclared = uTimeDeclRe.test(clean);
  const iTimeDeclared = iTimeDeclRe.test(clean);
  const elapsedDeclared = elapsedDeclRe.test(clean);
  const iResolutionDeclared = (iResDeclMatch ? iResDeclMatch[1] : null) as 'vec2' | 'vec3' | null;

  const uTimeUsed = /\buTime\b/.test(withoutDecls);
  const iTimeUsed = /\biTime\b/.test(withoutDecls);
  const elapsedUsed = /\belapsed\b/.test(withoutDecls);
  const iResolutionUsed = /\biResolution\b/.test(withoutDecls);

  return {
    hasPragmaHeader,
    uTimeDeclared,
    uTimeUsed,
    iTimeDeclared,
    iTimeUsed,
    elapsedDeclared,
    elapsedUsed,
    iResolutionDeclared,
    iResolutionUsed,
    animated: uTimeUsed || iTimeUsed || elapsedUsed,
  };
}

/** ¿Al código le falta `#pragma header` o declarar algún uniform temporal que usa (ej. uTime)? */
export function needsPsychFix(code: string): boolean {
  if (!code.trim()) return false;
  const info = fragUniforms(code);
  if (!info.hasPragmaHeader) return true;
  // FlxGraphicsShader hace replace literal de "#pragma header"
  if (!/^#pragma header$/m.test(code.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'))) return true;
  if (info.uTimeUsed && !info.uTimeDeclared) return true;
  if (info.iTimeUsed && !info.iTimeDeclared) return true;
  if (info.elapsedUsed && !info.elapsedDeclared) return true;
  if (info.iResolutionUsed && !info.iResolutionDeclared) return true;
  return false;
}

/**
 * Normaliza un .frag para que FNF Psych Engine (0.6, 0.7, 1.0 y P-Slice en PC/Android)
 * pueda compilarlo siempre sin tener que editarlo a mano fuera de la web:
 *  - Saltos de línea LF (\n) y `#pragma header` exacto (FlxGraphicsShader usa replace literal).
 *  - Si el shader usa `uTime`, `iTime`, `elapsed` o `iResolution` sin declararlos, inserta sus
 *    `uniform` justo debajo de `#pragma header`.
 */
export function preparePsychFrag(code: string): string {
  const trimmed = code.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!trimmed) return '';

  const info = fragUniforms(trimmed);
  const missingUniforms: string[] = [];
  if (info.uTimeUsed && !info.uTimeDeclared) missingUniforms.push('uniform float uTime;');
  if (info.iTimeUsed && !info.iTimeDeclared) missingUniforms.push('uniform float iTime;');
  if (info.elapsedUsed && !info.elapsedDeclared) missingUniforms.push('uniform float elapsed;');
  if (info.iResolutionUsed && !info.iResolutionDeclared) missingUniforms.push('uniform vec3 iResolution;');

  let out = trimmed;
  if (info.hasPragmaHeader) {
    out = out.replace(/^[ \t]*#pragma[ \t]+header[^\n]*$/m, () =>
      missingUniforms.length ? '#pragma header\n\n' + missingUniforms.join('\n') : '#pragma header',
    );
  } else {
    out = ['#pragma header', ...(missingUniforms.length ? ['', ...missingUniforms] : []), '', out].join('\n');
  }
  return out + '\n';
}

/**
 * Preámbulo equivalente al `#pragma header` real de OpenFL / FlxGraphicsShader.
 * IMPORTANTE: NO incluye `uTime` ni `elapsed` para que el compilador WebGL valide exactamente
 * igual que Psych Engine (evitando que un shader sin `uniform float uTime;` parezca válido aquí
 * y falle en el juego, o que `uniform float uTime;` dé error por redefinición).
 */
function fragPreamble(): string {
  return [
    '#ifdef GL_ES',
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    '#endif',
    'float openfl_Alphav = 1.0;',
    'vec4 openfl_ColorMultiplierv = vec4(1.0);',
    'vec4 openfl_ColorOffsetv = vec4(0.0);',
    'varying vec2 openfl_TextureCoordv;',
    'uniform bool openfl_HasColorTransform;',
    'uniform vec2 openfl_TextureSize;',
    'uniform sampler2D bitmap;',
    'uniform bool hasTransform;',
    'uniform bool hasColorTransform;',
    'vec4 flixel_texture2D(sampler2D tex, vec2 uv){return texture2D(tex, uv);}',
    '',
  ].join('\n');
}

function expandFrag(src: string): string {
  const norm = src.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  return /^\s*#pragma\s+header\b/m.test(norm)
    ? norm.replace(/^\s*#pragma\s+header[^\n]*$/m, fragPreamble())
    : fragPreamble() + '\n' + norm;
}

function getGL(): WebGLRenderingContext | null {
  if (gl) return gl;
  if (typeof document === 'undefined') return null;
  glCanvas = document.createElement('canvas');
  gl = glCanvas.getContext('webgl', {
    premultipliedAlpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    alpha: true,
  }) as WebGLRenderingContext | null;
  if (!gl) return null;
  try {
    const maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
    hwMaxSide = Math.max(1024, Math.min(4096, maxTex));
  } catch {
    hwMaxSide = 4096;
  }
  quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  texBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, texBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), gl.STATIC_DRAW);
  return gl;
}

function compile(g: WebGLRenderingContext, fragSrc: string): { prog: WebGLProgram } | { error: string } {
  const vs = g.createShader(g.VERTEX_SHADER)!;
  g.shaderSource(vs, VERT);
  g.compileShader(vs);
  if (!g.getShaderParameter(vs, g.COMPILE_STATUS)) {
    const err = 'vertex: ' + g.getShaderInfoLog(vs);
    g.deleteShader(vs);
    return { error: err };
  }
  const fs = g.createShader(g.FRAGMENT_SHADER)!;
  g.shaderSource(fs, fragSrc);
  g.compileShader(fs);
  if (!g.getShaderParameter(fs, g.COMPILE_STATUS)) {
    const err = String(g.getShaderInfoLog(fs) || 'error de compilación');
    g.deleteShader(vs);
    g.deleteShader(fs);
    return { error: err };
  }
  const prog = g.createProgram()!;
  g.attachShader(prog, vs);
  g.attachShader(prog, fs);
  g.linkProgram(prog);
  g.deleteShader(vs);
  g.deleteShader(fs);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) {
    const err = String(g.getProgramInfoLog(prog) || 'error de enlace');
    g.deleteProgram(prog);
    return { error: err };
  }
  return { prog };
}

function buildProgEntry(g: WebGLRenderingContext, prog: WebGLProgram, info: FragUniformInfo): ProgEntry {
  return {
    prog,
    uBitmap: g.getUniformLocation(prog, 'bitmap'),
    uSize: g.getUniformLocation(prog, 'openfl_TextureSize'),
    uTime: g.getUniformLocation(prog, 'uTime'),
    uITime: g.getUniformLocation(prog, 'iTime'),
    uElapsed: g.getUniformLocation(prog, 'elapsed'),
    uIResolution: g.getUniformLocation(prog, 'iResolution'),
    iResDim: info.iResolutionDeclared === 'vec2' ? 2 : info.iResolutionDeclared === 'vec3' ? 3 : 0,
    uAlpha: g.getUniformLocation(prog, 'openfl_Alphav'),
    uHasColorTransform: g.getUniformLocation(prog, 'openfl_HasColorTransform'),
    uHasTransform: g.getUniformLocation(prog, 'hasTransform'),
    aPos: g.getAttribLocation(prog, 'aPos'),
    aTex: g.getAttribLocation(prog, 'aTex'),
    animated: info.animated,
  };
}

function friendlyError(rawErr: string, info: FragUniformInfo): string {
  if (!info.uTimeDeclared && /\buTime\b/.test(rawErr)) {
    return `${rawErr.trim()} — En Psych Engine debes declarar "uniform float uTime;" debajo de #pragma header.`;
  }
  if (!info.iTimeDeclared && /\biTime\b/.test(rawErr)) {
    return `${rawErr.trim()} — Declara "uniform float iTime;" debajo de #pragma header.`;
  }
  if (!info.elapsedDeclared && /\belapsed\b/.test(rawErr)) {
    return `${rawErr.trim()} — Declara "uniform float elapsed;" debajo de #pragma header.`;
  }
  return rawErr.trim();
}

/**
 * Comprueba si un .frag compila con las mismas reglas reales que Psych Engine (`FlxRuntimeShader`).
 * Devuelve null si compila bien o el mensaje de error para enseñárselo al usuario.
 */
export function checkFrag(code: string): string | null {
  if (!code.trim()) return null;
  const info = fragUniforms(code);
  if (!info.hasPragmaHeader) {
    return 'Falta "#pragma header" al principio del shader (Psych Engine lo exige para bitmap y openfl_TextureCoordv).';
  }
  const g = getGL();
  if (!g) return null;
  const key = 'strict:' + code.length + ':' + hashFrag(code);
  if (broken.has(key)) return broken.get(key)!;
  if (progs.has(key)) return null;
  const r = compile(g, expandFrag(code));
  if ('error' in r) {
    const msg = friendlyError(r.error, info);
    broken.set(key, msg);
    return msg;
  }
  progs.set(key, buildProgEntry(g, r.prog, info));
  return null;
}

/** Calcula el tamaño de textura al que se procesará el shader respetando el modo de optimización */
export function fragTargetSize(fw: number, fh: number, maxSide = 0): { w: number; h: number; scale: number } {
  getGL();
  const limit = maxSide > 0 ? Math.min(hwMaxSide, maxSide) : hwMaxSide;
  const scale = Math.min(1, limit / Math.max(1, fw, fh));
  return {
    w: Math.max(1, Math.round(fw * scale)),
    h: Math.max(1, Math.round(fh * scale)),
    scale,
  };
}

/**
 * Permite a render.ts saber si la textura del sprite ya está subida a la GPU:
 * cuando devuelve true, nos ahorramos redibujar el sprite en Canvas 2D cada fotograma.
 */
export function hasFragTexture(sig: string | undefined, w: number, h: number): boolean {
  if (!sig || !gl) return false;
  return texPool.has(sig + '@' + w + 'x' + h);
}

/**
 * Ejecuta el fragment shader `code` sobre la textura (ya en caché por `sig` o subida desde `src`).
 * Por defecto (`maxSide = 0`) trabaja a resolución nativa completa sin pixelar la imagen.
 */
export function runFragShader(
  code: string,
  src: CanvasImageSource | null,
  sx: number,
  sy: number,
  fw: number,
  fh: number,
  time: number,
  sig?: string,
  maxSide = 0,
): HTMLCanvasElement | null {
  const g = getGL();
  if (!g || !glCanvas || fw < 1 || fh < 1) return null;

  // En vista previa preparamos también proyectos antiguos que usaban uTime sin declararlo
  const readyCode = needsPsychFix(code) ? preparePsychFrag(code) : code;
  const key = 'run:' + readyCode.length + ':' + hashFrag(readyCode);
  if (broken.has(key)) return null;

  let entry = progs.get(key);
  if (!entry) {
    const info = fragUniforms(readyCode);
    const r = compile(g, expandFrag(readyCode));
    if ('error' in r) {
      broken.set(key, r.error);
      if (broken.size > 100) broken.clear();
      return null;
    }
    entry = buildProgEntry(g, r.prog, info);
    progs.set(key, entry);
    if (progs.size > 60) {
      const oldestKey = progs.keys().next().value as string;
      const old = progs.get(oldestKey);
      progs.delete(oldestKey);
      if (old) g.deleteProgram(old.prog);
    }
  }

  const { w, h } = fragTargetSize(fw, fh, maxSide);
  const tkey = (sig ?? '') + '@' + w + 'x' + h;

  // Si el shader no usa tiempo (ej. la plantilla base sin efecto o un filtro fijo), reutilizamos
  // directamente el canvas ya renderizado sin volver a ejecutar WebGL cada fotograma.
  if (!entry.animated && sig) {
    const skey = key + '|' + tkey;
    const cachedStatic = staticOutPool.get(skey);
    if (cachedStatic) {
      staticOutPool.delete(skey);
      staticOutPool.set(skey, cachedStatic);
      return cachedStatic;
    }
  }

  let tex = sig ? texPool.get(tkey) : undefined;
  if (tex && sig) {
    // LRU touch
    texPool.delete(tkey);
    texPool.set(tkey, tex);
  } else {
    if (!src) return null;
    if (!stageCanvas) {
      stageCanvas = document.createElement('canvas');
      stageCtx = stageCanvas.getContext('2d');
    }
    if (stageCanvas.width !== w || stageCanvas.height !== h) {
      stageCanvas.width = w;
      stageCanvas.height = h;
    }
    const sc = stageCtx!;
    sc.clearRect(0, 0, w, h);
    sc.drawImage(src, sx, sy, fw, fh, 0, 0, w, h);
    tex = g.createTexture()!;
    g.bindTexture(g.TEXTURE_2D, tex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, stageCanvas);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    if (sig) {
      texPool.set(tkey, tex);
      while (texPool.size > MAX_TEX_POOL) {
        const oldest = texPool.keys().next().value as string;
        const old = texPool.get(oldest);
        texPool.delete(oldest);
        if (old) g.deleteTexture(old);
      }
    }
  }

  if (glCanvas.width !== w || glCanvas.height !== h) {
    glCanvas.width = w;
    glCanvas.height = h;
  }
  g.viewport(0, 0, w, h);
  g.useProgram(entry.prog);
  g.bindBuffer(g.ARRAY_BUFFER, quadBuf);
  if (entry.aPos >= 0) {
    g.enableVertexAttribArray(entry.aPos);
    g.vertexAttribPointer(entry.aPos, 2, g.FLOAT, false, 0, 0);
  }
  g.bindBuffer(g.ARRAY_BUFFER, texBuf);
  if (entry.aTex >= 0) {
    g.enableVertexAttribArray(entry.aTex);
    g.vertexAttribPointer(entry.aTex, 2, g.FLOAT, false, 0, 0);
  }
  g.activeTexture(g.TEXTURE0);
  g.bindTexture(g.TEXTURE_2D, tex);
  if (entry.uBitmap) g.uniform1i(entry.uBitmap, 0);
  if (entry.uSize) g.uniform2f(entry.uSize, w, h);
  if (entry.uTime) g.uniform1f(entry.uTime, time);
  if (entry.uITime) g.uniform1f(entry.uITime, time);
  if (entry.uElapsed) g.uniform1f(entry.uElapsed, 1 / 60);
  if (entry.uIResolution) {
    if (entry.iResDim === 2) g.uniform2f(entry.uIResolution, w, h);
    else g.uniform3f(entry.uIResolution, w, h, 1);
  }
  if (entry.uAlpha) g.uniform1f(entry.uAlpha, 1);
  if (entry.uHasColorTransform) g.uniform1i(entry.uHasColorTransform, 0);
  if (entry.uHasTransform) g.uniform1i(entry.uHasTransform, 1);
  g.clearColor(0, 0, 0, 0);
  g.clear(g.COLOR_BUFFER_BIT);
  g.drawArrays(g.TRIANGLE_STRIP, 0, 4);

  if (!sig) g.deleteTexture(tex);

  if (!entry.animated && sig && w * h <= 2048 * 2048) {
    const copy = document.createElement('canvas');
    copy.width = w;
    copy.height = h;
    const cg = copy.getContext('2d');
    if (cg) {
      cg.drawImage(glCanvas, 0, 0);
      const skey = key + '|' + tkey;
      staticOutPool.set(skey, copy);
      while (staticOutPool.size > MAX_STATIC_POOL) {
        const oldest = staticOutPool.keys().next().value as string;
        staticOutPool.delete(oldest);
      }
      return copy;
    }
  }

  return glCanvas;
}

/** Último error de compilación registrado para un código */
export function fragError(code: string): string | null {
  const key = 'strict:' + code.length + ':' + hashFrag(code);
  return broken.get(key) ?? null;
}

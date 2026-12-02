import JSZip from 'jszip';
import type { AnimDef, Behavior, BlendName, CamTarget, CharKey, ExtraChar, Layer, PlayMode, Project, Quality, SharedNote, ShaderFx, ShaderKind } from '../types';
import { CHAR_KEYS, emptyProject, isCharKind, newBehavior, newLayer, normalizeProject } from './defaults';
import { defaultShader } from './shaders';
import { addAsset, resetAll, saveCharLib } from './assets';
import { makeCharThumb } from './charthumb';
import { characterSetup } from './characters';
import { characterFragName, extractCharacterCode, type CharacterScriptMetadata } from './characterScripts';
import { applyLuaBehaviors } from './luaBehaviors';
import { useEditor } from '../store';
import { baseName, normHex, sanitizeTag, uid } from './util';

export interface ImportResult {
  project: Project;
  warnings: string[];
  /** sprites creados por el .lua (solo parseStageLua) */
  spriteCount?: number;
}

function arr2(v: unknown): [number, number] | null {
  if (Array.isArray(v) && v.length >= 2) return [Number(v[0]) || 0, Number(v[1]) || 0];
  return null;
}

function qualityFromFilters(f: number): { quality: Quality; mode: PlayMode } {
  const qbits = f & 3;
  const quality: Quality = qbits === 2 ? 'high' : qbits === 1 ? 'low' : 'both';
  const mode: PlayMode = f & 4 ? 'story' : f & 8 ? 'freeplay' : 'both';
  return { quality, mode };
}

/* ------------------------------ JSON ------------------------------ */

function restoreExtraMetadata(project: Project, data: Record<string, unknown>): Project {
  const meta = data._psychStageStudio as { target?: Project['settings']['target']; extraChars?: ExtraChar[]; sharedNotes?: SharedNote[]; characterScripts?: CharacterScriptMetadata[]; layerOrder?: Pick<Layer, 'id' | 'kind' | 'name'>[] } | undefined;
  if (!meta || !Array.isArray(meta.extraChars)) return project;
  const extraChars = meta.extraChars.filter((extra) => extra && typeof extra.id === 'string' && typeof extra.name === 'string');
  const p = normalizeProject({ ...project, extraChars, sharedNotes: meta.sharedNotes ?? project.sharedNotes });
  for (const script of Array.isArray(meta.characterScripts) ? meta.characterScripts : []) {
    if (!script || typeof script.slot !== 'string') continue;
    const target = characterSetup(p, script.slot);
    if (!target) continue;
    if (typeof script.customCode === 'string') target.customCode = script.customCode;
    if (typeof script.customFrag === 'string') target.customFrag = script.customFrag;
  }
  if (meta.target && ['0.6', '0.7', '1.0'].includes(meta.target)) p.settings.target = meta.target;
  if (Array.isArray(meta.layerOrder)) {
    const used = new Set<string>();
    const ordered: Layer[] = [];
    for (const item of meta.layerOrder) {
      const layer = p.layers.find((l) => !used.has(l.id) && (l.id === item.id || (l.kind === item.kind && l.name === item.name)));
      if (layer) { ordered.push(layer); used.add(layer.id); }
    }
    p.layers = [...ordered, ...p.layers.filter((l) => !used.has(l.id))];
  }
  return p;
}

export function parseStageJson(text: string, base?: Project): ImportResult {
  const raw = JSON.parse(text) as Record<string, unknown>;
  const editor = raw._psychStageStudio as { runtime?: string; objects?: unknown[] } | undefined;
  const data = editor?.runtime === 'lua' && Array.isArray(editor.objects) && !Array.isArray(raw.objects)
    ? { ...raw, objects: editor.objects }
    : raw;
  const p = base ? structuredClone(base) : emptyProject();
  const w: string[] = [];
  const s = p.settings;
  if (typeof data.directory === 'string') s.directory = data.directory;
  if (typeof data.defaultZoom === 'number') s.defaultZoom = data.defaultZoom;
  // Psych 1.0 llama cameraZoom a lo que el formato antiguo llama defaultZoom: es la
  // distancia de cámara del escenario, y sin esto los imports externos la perdían
  if (typeof data.cameraZoom === 'number' && data.cameraZoom > 0) s.defaultZoom = data.cameraZoom;
  if (typeof data.isPixelStage === 'boolean') s.isPixelStage = data.isPixelStage;
  if (typeof data.stageUI === 'string') s.stageUI = data.stageUI;
  if (typeof data.hide_girlfriend === 'boolean') s.hideGirlfriend = data.hide_girlfriend;
  if (typeof data.camera_speed === 'number') s.cameraSpeed = data.camera_speed;
  const setChar = (k: CharKey, pos: unknown, cam: unknown) => {
    const a = arr2(pos);
    const b = arr2(cam);
    if (a) {
      p.characters[k].x = a[0];
      p.characters[k].y = a[1];
    }
    if (b) {
      p.characters[k].camX = b[0];
      p.characters[k].camY = b[1];
    }
  };
  setChar('boyfriend', data.boyfriend, data.camera_boyfriend);
  setChar('gf', data.girlfriend, data.camera_girlfriend);
  setChar('dad', data.opponent, data.camera_opponent);

  if (Array.isArray(data.objects)) {
    const layers: Layer[] = [];
    const taken = new Set<string>();
    for (const raw of data.objects as Record<string, unknown>[]) {
      const type = String(raw.type ?? '');
      const ck = type.replace('Group', '');
      if (ck === 'gf' || ck === 'dad' || ck === 'boyfriend') {
        if (!layers.some((l) => l.kind === ck)) layers.push(newLayer(ck as CharKey));
        continue;
      }
      if (type !== 'sprite' && type !== 'animatedSprite' && type !== 'square') {
        w.push('Tipo de objeto desconocido: ' + type);
        continue;
      }
      const kind = type === 'animatedSprite' ? 'animated' : type === 'square' ? 'square' : 'sprite';
      let name = sanitizeTag(String(raw.name ?? 'obj'));
      while (taken.has(name)) name += '_';
      taken.add(name);
      const scale = arr2(raw.scale) ?? [1, 1];
      const scroll = arr2(raw.scroll) ?? [1, 1];
      const f = qualityFromFilters(typeof raw.filters === 'number' ? raw.filters : 3);
      const l = newLayer(kind, {
        name,
        image: typeof raw.image === 'string' ? raw.image : '',
        x: Number(raw.x) || 0,
        y: Number(raw.y) || 0,
        scrollX: scroll[0],
        scrollY: scroll[1],
        alpha: typeof raw.alpha === 'number' ? raw.alpha : 1,
        angle: typeof raw.angle === 'number' ? raw.angle : 0,
        color: normHex(String(raw.color ?? 'FFFFFF')),
        antialiasing: raw.antialiasing !== false,
        flipX: raw.flipX === true,
        flipY: raw.flipY === true,
        quality: f.quality,
        mode: f.mode,
      });
      if (kind === 'square') {
        l.width = Math.max(1, Math.round(scale[0]));
        l.height = Math.max(1, Math.round(scale[1]));
      } else {
        l.scaleX = scale[0];
        l.scaleY = scale[1];
      }
      if (kind === 'animated' && Array.isArray(raw.animations)) {
        l.animations = (raw.animations as Record<string, unknown>[]).map((a) => {
          const off = arr2(a.offsets) ?? [0, 0];
          return {
            id: uid(),
            anim: String(a.anim ?? 'idle'),
            prefix: String(a.name ?? ''),
            fps: Number(a.fps) || 24,
            loop: a.loop === true,
            indices: Array.isArray(a.indices) ? (a.indices as number[]).join(',') : '',
            offsetX: off[0],
            offsetY: off[1],
          } as AnimDef;
        });
        l.firstAnimation = typeof raw.firstAnimation === 'string' ? raw.firstAnimation : '';
      }
      layers.push(l);
    }
    for (const k of CHAR_KEYS) if (!layers.some((l) => l.kind === k)) layers.push(newLayer(k));
    p.layers = layers;
    const meta = data._editorMeta as Record<string, string> | undefined;
    if (meta) {
      if (meta.gf) p.characters.gf.previewName = meta.gf;
      if (meta.dad) p.characters.dad.previewName = meta.dad;
      if (meta.boyfriend) p.characters.boyfriend.previewName = meta.boyfriend;
    }
    s.target = '1.0';
  } else if (Array.isArray(data.props)) {
    /**
     * Psych Engine 1.0 y los escenarios de mods que no son de esta web: el escenario es una
     * lista de "props" con assetPath, position, scale, scroll y zIndex, y los personajes van
     * en su propio bloque con su zIndex y sus cameraOffsets. No hay "objects" ni
     * "boyfriend"/"opponent", así que antes no se traducía nada: ni las capas, ni el orden de
     * dibujo, ni las posiciones de los personajes.
     */
    const SLOT: Record<string, CharKey> = { bf: 'boyfriend', boyfriend: 'boyfriend', gf: 'gf', girlfriend: 'gf', dad: 'dad', opponent: 'dad' };
    const CHAR_Z: Record<CharKey, number> = { gf: 100, dad: 200, boyfriend: 300 };
    const chars = ((data.characters && typeof data.characters === 'object' ? data.characters : {}) ?? {}) as Record<string, Record<string, unknown>>;
    for (const [slot, info] of Object.entries(chars)) {
      const key = SLOT[slot];
      if (key && info) setChar(key, info.position, info.cameraOffsets);
    }
    const items: { z: number; i: number; layer: Layer }[] = [];
    const takenNames = new Set<string>();
    (data.props as Record<string, unknown>[]).forEach((raw, i) => {
      let name = sanitizeTag(String(raw.name ?? 'prop' + i));
      while (takenNames.has(name)) name += '_';
      takenNames.add(name);
      const anims: AnimDef[] = Array.isArray(raw.animations)
        ? (raw.animations as Record<string, unknown>[]).map((a) => {
            const off = arr2(a.offsets) ?? [0, 0];
            return {
              id: uid(),
              // en 1.0 el nombre de la animación puede venir como "anim" o como "name",
              // y el prefijo del atlas como "prefix" o como "name"
              anim: String(a.anim ?? a.name ?? 'idle'),
              prefix: String(a.prefix ?? a.name ?? ''),
              fps: Number(a.fps) || 24,
              loop: a.loop === true,
              indices: Array.isArray(a.indices) ? (a.indices as number[]).join(',') : '',
              offsetX: off[0],
              offsetY: off[1],
            };
          })
        : [];
      const pos = arr2(raw.position) ?? [0, 0];
      const scale = arr2(raw.scale) ?? [1, 1];
      const scroll = arr2(raw.scroll) ?? [1, 1];
      const behaviors: Behavior[] = [];
      // danceEvery del propio JSON: baila en cada beat (izq/der si tiene esas dos animaciones)
      const danceEvery = Math.max(0, Math.round(Number(raw.danceEvery) || 0));
      if (danceEvery && anims.length) {
        const L = anims.find((a) => a.anim === 'danceLeft');
        const R = anims.find((a) => a.anim === 'danceRight');
        behaviors.push(
          L && R
            ? newBehavior('danceLR', { anim: L.anim, anim2: R.anim, every: danceEvery })
            : newBehavior('beatAnim', { anim: anims[0].anim, every: danceEvery }),
        );
      }
      if (raw.isPixel === true) s.isPixelStage = true;
      items.push({
        z: Number(raw.zIndex) || 0,
        i,
        layer: newLayer(anims.length ? 'animated' : 'sprite', {
          name,
          image: typeof raw.assetPath === 'string' ? raw.assetPath : '',
          x: pos[0],
          y: pos[1],
          scrollX: scroll[0],
          scrollY: scroll[1],
          scaleX: scale[0],
          scaleY: scale[1],
          alpha: typeof raw.alpha === 'number' ? raw.alpha : 1,
          angle: typeof raw.angle === 'number' ? raw.angle : 0,
          color: normHex(String(raw.color ?? 'FFFFFF')),
          antialiasing: raw.isPixel !== true,
          flipX: raw.flipX === true,
          blend: (raw.blend as BlendName) ?? 'normal',
          quality: 'both',
          animations: anims,
          firstAnimation: anims[0] ? anims[0].anim : '',
          behaviors,
        }),
      });
    });
    // los personajes entran en la misma cola de zIndex, que es lo que decide quién tapa a quién
    for (const k of CHAR_KEYS) {
      const layer = p.layers.find((l) => l.kind === k);
      if (!layer) continue;
      const z = chars[k === 'boyfriend' ? 'bf' : k]?.zIndex;
      items.push({ z: typeof z === 'number' ? z : CHAR_Z[k], i: 1000 + CHAR_Z[k], layer });
    }
    items.sort((a, b) => a.z - b.z || a.i - b.i);
    p.layers = items.map((x) => x.layer);
    s.target = '1.0';
    // carpeta de imágenes al exportar: la que comparten los props (ej: philly/erect)
    const dirs = items
      .map((x) => x.layer.image)
      .filter((im) => im.includes('/'))
      .map((im) => im.slice(0, im.lastIndexOf('/')));
    if (dirs.length) s.imageFolder = dirs.sort((a, b) => b.length - a.length)[0];
  }
  return { project: restoreExtraMetadata(p, data), warnings: w };
}

/* ------------------------------ LUA ------------------------------ */

function evalNum(expr: string, vars: Map<string, number>): number | null {
  const clean = expr.replace(/\s+/g, '');
  if (!clean) return null;
  const tokens = clean.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[A-Za-z_][\w.]*|[-+*/()%]/gi);
  if (!tokens || tokens.join('').length !== clean.length) return null;
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];
  const primary = (): number => {
    const t = next();
    if (t === undefined) throw new Error('fin');
    if (t === '(') {
      const v = add();
      next();
      return v;
    }
    if (t === '-') return -primary();
    if (t === '+') return primary();
    if (/^[\d.]/.test(t)) return parseFloat(t);
    if (t === 'math.pi') return Math.PI;
    if (vars.has(t)) return vars.get(t) as number;
    throw new Error('var');
  };
  const mul = (): number => {
    let v = primary();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = next();
      const r = primary();
      v = op === '*' ? v * r : op === '/' ? v / r : v % r;
    }
    return v;
  };
  const add = (): number => {
    let v = mul();
    while (peek() === '+' || peek() === '-') {
      const op = next();
      const r = mul();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  try {
    const v = add();
    return i === tokens.length && isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

type Arg = string | number | boolean | null | { color: string } | { order: string } | number[] | undefined;

function splitArgs(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  let quote: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) {
      cur += ch;
      if (ch === '\\') {
        cur += s[++i] ?? '';
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === '(' || ch === '{' || ch === '[') depth++;
    if (ch === ')' || ch === '}' || ch === ']') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function evalArg(raw: string | undefined, vars: Map<string, number>): Arg {
  if (raw === undefined) return undefined;
  const s = raw.trim();
  const str = s.match(/^(['"])([\s\S]*)\1$/);
  if (str) return str[2].replace(/\\(['"\\])/g, '$1');
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'nil') return null;
  const col = s.match(/^getColorFromHex\(\s*['"]([^'"]+)['"]\s*\)$/);
  if (col) return { color: normHex(col[1]) };
  const ord = s.match(/^getObjectOrder\(\s*['"]([^'"]+)['"]\s*\)/);
  if (ord) return { order: ord[1] };
  const tbl = s.match(/^\{([^{}]*)\}$/);
  if (tbl) return tbl[1].split(',').map((x) => evalNum(x, vars)).filter((n): n is number => n !== null);
  const hex = s.match(/^0x([0-9a-f]{6,8})$/i);
  if (hex) return { color: normHex(hex[1]) };
  return evalNum(s, vars);
}

function extractCalls(line: string): { fn: string; args: string[] }[] {
  const out: { fn: string; args: string[] }[] = [];
  const re = /([A-Za-z_][\w.]*)\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const start = m.index + m[0].length;
    let depth = 1;
    let quote: string | null = null;
    let i = start;
    for (; i < line.length && depth > 0; i++) {
      const ch = line[i];
      if (quote) {
        if (ch === '\\') i++;
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '(') depth++;
      else if (ch === ')') depth--;
    }
    if (depth === 0) {
      out.push({ fn: m[1], args: splitArgs(line.slice(start, i - 1)) });
      re.lastIndex = start;
    }
  }
  return out;
}

interface Pending {
  layer: Layer;
  front: boolean | null;
  before: CharKey | null;
  order: number;
}

export function parseStageLua(text: string, base: Project): ImportResult {
  const p = structuredClone(base);
  const w: string[] = [];
  const vars = new Map<string, number>();
  const sprites = new Map<string, Pending>();
  let addCounter = 0;
  const src = stripLua(text);
  type Frame = { q: Quality | null; m: PlayMode | null; every: number | null };
  const stack: Frame[] = [];
  let curFn = '';
  const curQ = (): Quality => {
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i].q) return stack[i].q as Quality;
    return 'both';
  };
  const curM = (): PlayMode => {
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i].m) return stack[i].m as PlayMode;
    return 'both';
  };
  const curEvery = (): number => {
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i].every) return stack[i].every as number;
    return 1;
  };
  const get = (tag: Arg) => (typeof tag === 'string' ? sprites.get(tag) : undefined);
  const groupToChar = (g: string): CharKey | null => {
    const k = g.replace('Group', '');
    return k === 'gf' || k === 'dad' || k === 'boyfriend' ? k : null;
  };

  for (const rawLine of src.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const fnm = line.match(/^(?:local\s+)?function\s+([\w.:]+)/);
    let opened = false;
    if (fnm) {
      curFn = fnm[1];
      stack.push({ q: null, m: null, every: null });
      opened = true;
    }
    const oneLiner = /^if\b.*\bthen\b.*\bend\s*$/.test(line);
    if (!fnm && /^if\b/.test(line) && !oneLiner) {
      const fr: Frame = { q: null, m: null, every: null };
      if (/^if\s+not\s+lowQuality\s+then/.test(line)) fr.q = 'high';
      else if (/^if\s+lowQuality\s+then/.test(line)) fr.q = 'low';
      else if (/^if\s+not\s+isStoryMode\s+then/.test(line)) fr.m = 'freeplay';
      else if (/^if\s+isStoryMode\s+then/.test(line)) fr.m = 'story';
      const ev = line.match(/curBeat\s*%\s*(\d+)\s*==\s*0/);
      if (ev) fr.every = parseInt(ev[1], 10);
      stack.push(fr);
      opened = true;
    } else if (!fnm && /^(for|while)\b.*\bdo\s*$/.test(line)) {
      stack.push({ q: null, m: null, every: null });
      opened = true;
    } else if (/^else\s*$/.test(line) && stack.length) {
      const top = stack[stack.length - 1];
      if (top.q) top.q = top.q === 'high' ? 'low' : 'high';
      if (top.m) top.m = top.m === 'story' ? 'freeplay' : 'story';
      top.every = null;
    }
    const vm = !fnm && line.match(/^(?:local\s+)?([A-Za-z_]\w*)\s*=\s*([^=].*)$/);
    if (vm) {
      const v = evalNum(vm[2], vars);
      if (v !== null) vars.set(vm[1], v);
    }
    let oneEvery: number | null = null;
    if (oneLiner) {
      const ev = line.match(/curBeat\s*%\s*(\d+)\s*==\s*0/);
      if (ev) oneEvery = parseInt(ev[1], 10);
    }

    for (const call of extractCalls(line)) {
      const a = call.args.map((x) => evalArg(x, vars));
      const sp = get(a[0]);
      switch (call.fn) {
        case 'makeLuaSprite':
        case 'makeAnimatedLuaSprite': {
          if (typeof a[0] !== 'string') break;
          const animated = call.fn === 'makeAnimatedLuaSprite';
          const image = typeof a[1] === 'string' ? a[1] : '';
          const layer = newLayer(animated ? 'animated' : image ? 'sprite' : 'square', {
            name: sanitizeTag(a[0]),
            image,
            x: typeof a[2] === 'number' ? a[2] : 0,
            y: typeof a[3] === 'number' ? a[3] : 0,
            quality: curQ(),
            mode: curM(),
            width: 256,
            height: 256,
          });
          sprites.set(a[0], { layer, front: null, before: null, order: 0 });
          break;
        }
        case 'makeGraphic':
          if (sp) {
            sp.layer.kind = 'square';
            sp.layer.width = typeof a[1] === 'number' ? a[1] : 256;
            sp.layer.height = typeof a[2] === 'number' ? a[2] : 256;
            sp.layer.color = typeof a[3] === 'string' ? normHex(a[3]) : 'FFFFFF';
          }
          break;
        case 'addAnimationByPrefix':
          if (sp && typeof a[1] === 'string' && typeof a[2] === 'string') {
            sp.layer.kind = 'animated';
            sp.layer.animations.push({ id: uid(), anim: a[1], prefix: a[2], fps: typeof a[3] === 'number' ? a[3] : 24, loop: a[4] !== false, indices: '', offsetX: 0, offsetY: 0 });
          }
          break;
        case 'addAnimationByIndices':
        case 'addAnimationByIndicesLoop':
          if (sp && typeof a[1] === 'string' && typeof a[2] === 'string') {
            const idx = Array.isArray(a[3]) ? a[3].join(',') : typeof a[3] === 'string' ? a[3].replace(/\s+/g, '') : '';
            sp.layer.kind = 'animated';
            sp.layer.animations.push({ id: uid(), anim: a[1], prefix: a[2], fps: typeof a[4] === 'number' ? a[4] : 24, loop: call.fn === 'addAnimationByIndicesLoop' || a[5] === true, indices: idx, offsetX: 0, offsetY: 0 });
          }
          break;
        case 'addOffset':
          if (sp && typeof a[1] === 'string') {
            const an = sp.layer.animations.find((x) => x.anim === a[1]);
            if (an) {
              an.offsetX = typeof a[2] === 'number' ? a[2] : 0;
              an.offsetY = typeof a[3] === 'number' ? a[3] : 0;
            }
          }
          break;
        case 'playAnim':
        case 'objectPlayAnimation':
          if (sp && typeof a[1] === 'string') {
            if (/onBeatHit/i.test(curFn)) {
              const every = oneEvery ?? curEvery();
              if (!sp.layer.behaviors.some((b) => b.type === 'beatAnim' && b.anim === a[1]))
                sp.layer.behaviors.push(newBehavior('beatAnim', { anim: a[1], every }));
            } else if (!sp.layer.firstAnimation) sp.layer.firstAnimation = a[1];
          }
          break;
        case 'setScrollFactor':
        case 'setLuaSpriteScrollFactor':
          if (sp) {
            if (typeof a[1] === 'number') sp.layer.scrollX = a[1];
            if (typeof a[2] === 'number') sp.layer.scrollY = a[2];
          }
          break;
        case 'scaleObject':
        case 'scaleLuaSprite':
          if (sp) {
            if (typeof a[1] === 'number') sp.layer.scaleX = a[1];
            sp.layer.scaleY = typeof a[2] === 'number' ? a[2] : sp.layer.scaleX;
          }
          break;
        case 'setGraphicSize':
          if (sp) w.push(`setGraphicSize en "${a[0]}": ajusta la escala a mano.`);
          break;
        case 'setBlendMode':
          if (sp && typeof a[1] === 'string') sp.layer.blend = a[1].toLowerCase() as BlendName;
          break;
        case 'setObjectCamera':
          if (sp && typeof a[1] === 'string') {
            const c = a[1].toLowerCase();
            sp.layer.camera = (c.includes('hud') ? 'hud' : c.includes('other') ? 'other' : 'game') as CamTarget;
          }
          break;
        case 'addLuaSprite':
          if (sp) {
            sp.front = a[1] === true;
            sp.order = addCounter++;
          }
          break;
        case 'setObjectOrder': {
          if (sp && a[1] && typeof a[1] === 'object' && 'order' in a[1]) {
            const ck = groupToChar(a[1].order);
            if (ck) sp.before = ck;
          }
          break;
        }
        case 'setProperty': {
          if (typeof a[0] !== 'string') break;
          const dot = a[0].indexOf('.');
          if (dot < 0) break;
          const target = sprites.get(a[0].slice(0, dot));
          if (!target) break;
          const prop = a[0].slice(dot + 1);
          const v = a[1];
          const L = target.layer;
          if (typeof v === 'number') {
            if (prop === 'x') L.x = v;
            else if (prop === 'y') L.y = v;
            else if (prop === 'alpha') L.alpha = v;
            else if (prop === 'angle') L.angle = v;
            else if (prop === 'scale.x') L.scaleX = v;
            else if (prop === 'scale.y') L.scaleY = v;
            else if (prop === 'scrollFactor.x') L.scrollX = v;
            else if (prop === 'scrollFactor.y') L.scrollY = v;
          } else if (typeof v === 'boolean') {
            if (prop === 'flipX') L.flipX = v;
            else if (prop === 'flipY') L.flipY = v;
            else if (prop === 'antialiasing') L.antialiasing = v;
            else if (prop === 'visible') L.visible = v;
          } else if (v && typeof v === 'object' && 'color' in v && prop === 'color') {
            L.color = v.color;
          }
          break;
        }
      }
    }
    if (!opened && /^end\b|[\s;)]end\s*$/.test(line) && !oneLiner && stack.length) {
      const fr = stack.pop();
      if (fr && stack.length === 0) curFn = '';
    } else if (opened && /\bend\s*$/.test(line) && !oneLiner && fnm) {
      stack.pop();
      curFn = '';
    }
  }

  const all = Array.from(sprites.values());
  const notAdded = all.filter((x) => x.front === null);
  if (notAdded.length) w.push(`Sprites sin addLuaSprite (omitidos): ${notAdded.map((x) => x.layer.name).join(', ')}`);
  const added = all.filter((x) => x.front !== null).sort((x, y) => x.order - y.order);
  const back = added.filter((x) => !x.front && !x.before && x.layer.camera === 'game').map((x) => x.layer);
  const front = added.filter((x) => (x.front && !x.before) || x.layer.camera !== 'game').map((x) => x.layer);
  const chars = p.layers.filter((l) => isCharKind(l.kind));
  const layers: Layer[] = [...back];
  for (const c of chars) {
    layers.push(...added.filter((x) => x.before === c.kind && x.layer.camera === 'game').map((x) => x.layer));
    layers.push(c);
  }
  layers.push(...front);
  const taken = new Set<string>();
  layers.forEach((l) => {
    if (isCharKind(l.kind)) return;
    while (taken.has(l.name)) l.name += '_';
    taken.add(l.name);
  });
  // un .lua sin sprites (solo shaders, eventos…) no borra las capas que ya hay
  if (added.length) p.layers = layers;
  if (p.settings.target === '1.0' && added.length) p.settings.target = '0.7';
  if (!added.length) w.push('El .lua no crea sprites: se mantienen las capas actuales');
  return { project: p, warnings: w, spriteCount: added.length };
}

/** Quita comentarios y cadenas largas [[...]] (bloques runHaxeCode) del Lua */
function stripLua(text: string): string {
  return text
    .replace(/--\[(=*)\[[\s\S]*?\]\1\]/g, '')
    .replace(/\[(=*)\[[\s\S]*?\]\1\]/g, "''")
    .replace(/--[^\n]*/g, '');
}

/* ------------------- shaders Erect (adjustColor / dropShadow) ------------------- */

/** Reconoce el shader por su .frag (si está disponible) o por su nombre */
export function detectShaderKind(name: string, frags: Record<string, string> = {}): ShaderKind | null {
  const code = frags[name] ?? frags[name.toLowerCase()];
  if (code) {
    if (/uniform\s+vec4\s+uFrameBounds\b/.test(code) && /\bdropColor\b/.test(code)) return 'dropShadow';
    if (/uniform\s+float\s+hue\b/.test(code) && /uniform\s+float\s+saturation\b/.test(code)) return 'adjustColor';
    // el mismo shader publicado con otros uniformes: brightness/contrast sueltos (AdjustColor)
    // o el contorno con angle/distance/strength leyendo la textura (DropShadow / altMask)
    if (/uniform\s+float\s+(brightness|contrast)\b/i.test(code)) return 'adjustColor';
    if (/\b(uFrameBounds|uDropColor)\b/i.test(code) || /uniform\s+float\s+(angle|distance|strength)\b/i.test(code)) return 'dropShadow';
  }
  const n = name.toLowerCase().replace(/[^a-z]/g, '');
  if (n.includes('dropshadow') || n.includes('rimlight') || n.includes('altmask') || n.includes('shadow')) return 'dropShadow';
  if (n.includes('adjustcolor') || n.includes('adjustcolour') || n.includes('coloradjust') || n.includes('hsbc') || n === 'hsb' || n.includes('adjust'))
    return 'adjustColor';
  return null;
}

type ShBlock =
  | { type: 'plain' }
  | { type: 'skip' }
  | { type: 'loop'; v: string; tags: string[] }
  | { type: 'filter'; v: string; value: string; neg: boolean }
  | { type: 'mask'; inElse: boolean };

interface ShAcc {
  kind: ShaderKind | null;
  customFragName?: string | null;
  values: Partial<ShaderFx>;
  autoMask: boolean;
}

export interface ShaderImport {
  project: Project;
  count: number;
  warnings: string[];
}

/**
 * Lee los shaders de un .lua: el que genera esta app y scripts hechos a mano como el de
 * Tankman Erect (for … in ipairs({'boyfriend','dad','gf'}), if object == 'dad', máscara
 * con checkFileExists, math.rad(), dropColor {r, g, b}…). Solo LEE: no cambia la exportación.
 */
export function applyShadersFromLua(text: string, base: Project, frags: Record<string, string> = {}): ShaderImport {
  const p = structuredClone(base);
  const w: string[] = [];
  const src = stripLua(text);
  const stack: ShBlock[] = [];
  const acc = new Map<string, ShAcc>();
  const vars = new Map<string, number>();
  const strVars = new Map<string, string>();
  const unknown = new Set<string>();

  const skipping = () => stack.some((b) => b.type === 'skip' || (b.type === 'mask' && b.inElse));
  const inMask = () => stack.some((b) => b.type === 'mask' && !b.inElse);
  const isLoopVar = (v: string) => stack.some((b) => b.type === 'loop' && b.v === v);
  const strLit = (raw: string | undefined) => {
    const s = (raw ?? '').trim();
    const m = s.match(/^(['"])(.*)\1$/);
    if (m) return m[2];
    // el export de esta app escribe las capas como  P .. 'nombre'  (llevan el prefijo del
    // evento "Change Stage"); el tag que importa es la cadena final, el nombre de la capa
    const cat = s.match(/\.\.\s*(['"])([^'"]*)\1\s*$/);
    if (cat) return cat[2];
    return strVars.get(s) ?? null;
  };

  const resolveTags = (raw: string | undefined): string[] => {
    const s = (raw ?? '').trim();
    const lit = strLit(s);
    if (lit !== null) return [lit];
    for (let i = stack.length - 1; i >= 0; i--) {
      const b = stack[i];
      if (b.type === 'loop' && b.v === s)
        return b.tags.filter((t) => stack.every((f) => f.type !== 'filter' || f.v !== s || (f.neg ? t !== f.value : t === f.value)));
    }
    return [];
  };

  const parseCond = (c: string): ShBlock => {
    const s = c.trim().replace(/^\((.*)\)$/, '$1').trim();
    if (/checkFileExists\s*\(/.test(s)) return { type: 'mask', inElse: false };
    const eq = s.match(/^([A-Za-z_]\w*)\s*(==|~=)\s*(['"])([^'"]*)\3$/);
    const eqRev = s.match(/^(['"])([^'"]*)\1\s*(==|~=)\s*([A-Za-z_]\w*)$/);
    if (eq && isLoopVar(eq[1])) return { type: 'filter', v: eq[1], value: eq[4], neg: eq[2] === '~=' };
    if (eqRev && isLoopVar(eqRev[4])) return { type: 'filter', v: eqRev[4], value: eqRev[2], neg: eqRev[3] === '~=' };
    // condiciones de un personaje concreto (_G[object..'Name'] == 'gf-tankmen', dadName == …)
    if (/_G\s*\[/.test(s) || (eq && /Name$/.test(eq[1]))) return { type: 'skip' };
    return { type: 'plain' };
  };

  const accFor = (tag: string) => {
    let a = acc.get(tag);
    if (!a) {
      a = { kind: null, values: {}, autoMask: false };
      acc.set(tag, a);
    }
    return a;
  };

  const numArg = (raw: string | undefined): { v: number; deg: boolean } | null => {
    if (raw === undefined) return null;
    const s = raw.trim();
    const rad = s.match(/^math\.rad\(\s*([\s\S]+?)\s*\)$/);
    if (rad) {
      const v = evalNum(rad[1], vars);
      return v === null ? null : { v, deg: true };
    }
    const v = evalNum(s, vars);
    return v === null ? null : { v, deg: false };
  };

  const statement = (line: string) => {
    for (const call of extractCalls(line)) {
      if (!/^(setSpriteShader|removeSpriteShader|setShaderFloat|setShaderInt|setShaderFloatArray|setShaderBool|setShaderSampler2D)$/.test(call.fn)) continue;
      const tags = resolveTags(call.args[0]);
      if (!tags.length) continue;
      const prop = strLit(call.args[1]) ?? '';
      for (const tag of tags) {
        const a = accFor(tag);
        switch (call.fn) {
          case 'setSpriteShader': {
            const k = detectShaderKind(prop, frags);
            if (k) {
              a.kind = k;
            } else if (prop && prop.toLowerCase() !== 'rain') {
              const rawFrag = frags[prop] ?? frags[prop.toLowerCase()];
              if (rawFrag) a.customFragName = prop;
              else unknown.add(prop);
            }
            break;
          }
          case 'removeSpriteShader':
            a.kind = null;
            a.customFragName = null;
            break;
          case 'setShaderFloat':
          case 'setShaderInt': {
            const n = numArg(call.args[2]);
            if (!n) break;
            if (['hue', 'saturation', 'brightness', 'contrast', 'dist', 'str', 'thr', 'thr2'].includes(prop)) (a.values as Record<string, number>)[prop] = n.v;
            else if (prop === 'ang') a.values.ang = Math.round((n.deg ? n.v : (n.v * 180) / Math.PI) * 100) / 100;
            else if (prop === 'AA_STAGES') a.values.aaStages = Math.max(0, Math.min(8, Math.round(n.v)));
            break;
          }
          case 'setShaderFloatArray': {
            if (prop !== 'dropColor') break;
            const arr = evalArg(call.args[2], vars);
            if (Array.isArray(arr) && arr.length >= 3)
              a.values.dropColor = arr
                .slice(0, 3)
                .map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0'))
                .join('')
                .toUpperCase();
            break;
          }
          case 'setShaderBool': {
            if (prop !== 'useMask') break;
            const b = (call.args[2] ?? '').trim() === 'true';
            if (inMask()) {
              if (b) a.autoMask = true;
            } else a.values.useMask = b;
            break;
          }
          case 'setShaderSampler2D': {
            if (prop !== 'altMask') break;
            const lit = (call.args[2] ?? '').trim().match(/^(['"])(.*)\1$/);
            if (lit) {
              a.values.maskPath = lit[2];
              a.values.useMask = true;
            } else a.autoMask = true; // ruta calculada = máscara automática del personaje
            break;
          }
        }
      }
    }
  };

  for (const raw of src.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const sv = line.match(/^(?:local\s+)?([A-Za-z_]\w*)\s*=\s*(['"])([^'"]*)\2\s*;?$/);
    if (sv) {
      strVars.set(sv[1], sv[3]);
      continue;
    }
    const nv = line.match(/^(?:local\s+)?([A-Za-z_]\w*)\s*=\s*([^=].*)$/);
    if (nv && !/^(function|if|for|while|elseif)\b/.test(line)) {
      const v = evalNum(nv[2], vars);
      if (v !== null) vars.set(nv[1], v);
    }
    const one = line.match(/^if\s+(.+?)\s+then\s+(.+?)\s+end\s*;?$/);
    if (one) {
      stack.push(parseCond(one[1]));
      if (!skipping()) statement(one[2]);
      stack.pop();
      continue;
    }
    const loop = line.match(/^for\s+[A-Za-z_]\w*\s*,\s*([A-Za-z_]\w*)\s+in\s+i?pairs\(\s*\{([^}]*)\}\s*\)\s*do$/);
    if (loop) {
      const tags = loop[2]
        .split(',')
        .map((x) => x.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
      stack.push({ type: 'loop', v: loop[1], tags });
      continue;
    }
    if (/^(local\s+)?function\b/.test(line)) {
      if (!/\bend\s*$/.test(line)) stack.push({ type: 'plain' });
      continue;
    }
    if (/^if\b.*\bthen\s*$/.test(line)) {
      stack.push(parseCond(line.replace(/^if\s+/, '').replace(/\s+then\s*$/, '')));
      continue;
    }
    if (/^elseif\b/.test(line)) {
      const c = parseCond(line.replace(/^elseif\s+/, '').replace(/\s+then\s*$/, ''));
      if (stack.length) stack[stack.length - 1] = c.type === 'filter' ? c : { type: 'skip' };
      continue;
    }
    if (/^else\s*$/.test(line)) {
      const top = stack[stack.length - 1];
      if (top) {
        if (top.type === 'mask') top.inElse = true;
        else if (top.type === 'filter') top.neg = !top.neg;
        else if (top.type === 'skip') stack[stack.length - 1] = { type: 'plain' };
      }
      continue;
    }
    if (/^(for|while)\b.*\bdo\s*$/.test(line)) {
      stack.push({ type: 'plain' });
      continue;
    }
    if (/^end\b/.test(line)) {
      stack.pop();
      continue;
    }
    if (skipping()) continue;
    statement(line);
  }

  let count = 0;
  for (const [rawTag, a] of acc) {
    if (!a.kind && !a.customFragName) continue;
    const tag = rawTag === 'bf' ? 'boyfriend' : rawTag === 'girlfriend' ? 'gf' : rawTag;
    const target: CharKey | 'layer' = tag === 'boyfriend' || tag === 'dad' || tag === 'gf' ? tag : 'layer';
    const customCode = a.customFragName ? frags[a.customFragName] ?? frags[a.customFragName.toLowerCase()] : undefined;

    if (a.kind) {
      const fx: ShaderFx = { ...defaultShader(a.kind, target), ...a.values, kind: a.kind, enabled: true };
      if (a.autoMask) {
        fx.useMask = true;
        if (!a.values.maskPath) fx.maskPath = '';
      }
      if (target !== 'layer') {
        p.characters[target].shader = fx;
        count++;
      } else {
        const layer = p.layers.find((l) => !isCharKind(l.kind) && (l.name === tag || l.name === sanitizeTag(tag)));
        if (layer) {
          layer.shader = fx;
          count++;
        } else w.push(`Shader de "${tag}": no hay ninguna capa con ese nombre`);
      }
    }

    if (customCode) {
      if (target !== 'layer') {
        p.characters[target].customFrag = customCode;
        count++;
      } else {
        const layer = p.layers.find((l) => !isCharKind(l.kind) && (l.name === tag || l.name === sanitizeTag(tag)));
        if (layer) {
          const existing = layer.behaviors.find((b) => b.type === 'frag');
          if (existing) {
            existing.enabled = true;
            existing.fragCode = customCode;
          } else {
            layer.behaviors.push(newBehavior('frag', { fragCode: customCode }));
          }
          count++;
        } else w.push(`Shader .frag de "${tag}": no hay ninguna capa con ese nombre`);
      }
    }
  }
  if (unknown.size) w.push(`Shaders no reconocidos (solo se importan adjustColor y dropShadow): ${[...unknown].join(', ')}`);
  return { project: p, count, warnings: w };
}

/** Rutas de máscaras manuales usadas por los shaders (para traer sus imágenes del ZIP) */
export function shaderMaskPaths(p: Project): string[] {
  const out = new Set<string>();
  for (const l of p.layers) if (l.shader && l.shader.useMask && l.shader.maskPath) out.add(l.shader.maskPath);
  for (const k of CHAR_KEYS) {
    const sh = p.characters[k].shader;
    if (sh && sh.useMask && sh.maskPath) out.add(sh.maskPath);
  }
  return [...out];
}

/* ------------------------------ ZIP ------------------------------ */

export interface ZipScan {
  zip: JSZip;
  /** `hxc` es el script compilado que publican los mods externos cuando no sueltan el .lua */
  stages: { name: string; json: string; lua: string | null; hxc: string | null; root: string }[];
  /** shaders/*.frag del mod (nombre sin extensión → código) */
  frags: Record<string, string>;
}

/**
 * Los mods externos publican el script COMPILADO (.hxc) en vez del .lua, así que no hay
 * código que leer… pero las cadenas quedan intactas, y ahí siguen estando los valores que
 * V-Slice y P-Slice le dan al AdjustColorShader y a quién se lo aplican:
 *   colorShader = new AdjustColorShader(); colorShader.hue = -26; … saturation/contrast/brightness
 *   getNamedProp('train').shader = colorShader;      → esa capa
 *   character.shader = shader;                       → los tres personajes
 * Solo se usa cuando el ZIP no trae .lua, así que el camino de siempre queda intacto.
 */
export function applyShadersFromHxc(text: string, base: Project): ShaderImport {
  const p = structuredClone(base);
  const w: string[] = [];
  const vars = new Map<string, Partial<ShaderFx>>();
  for (const m of text.matchAll(/([A-Za-z_]\w*)\s*\.\s*(hue|saturation|contrast|brightness)\s*=\s*(-?[\d.]+)/g)) {
    const cur = vars.get(m[1]) ?? {};
    cur[m[2] as 'hue' | 'saturation' | 'contrast' | 'brightness'] = parseFloat(m[3]);
    vars.set(m[1], cur);
  }
  // solo valen las variables que de verdad son un AdjustColorShader
  const adjust = new Set(Array.from(text.matchAll(/([A-Za-z_]\w*)\s*=\s*new\s+AdjustColorShader/g)).map((m) => m[1]));
  const usable = Array.from(vars.entries()).filter(([k, v]) => adjust.has(k) && v.hue !== undefined);
  if (!usable.length) return { project: p, count: 0, warnings: w };
  let count = 0;
  const names = usable.map(([k]) => k).join('|');
  const toChars = new RegExp(`character\\s*\\.\\s*shader\\s*=\\s*(?:${names})\\b`).test(text);
  const mk = (target: CharKey | 'layer', v: Partial<ShaderFx>) => ({ ...defaultShader('adjustColor', target), ...v });
  if (toChars)
    for (const k of CHAR_KEYS) {
      p.characters[k].shader = mk(k, usable[0][1]);
      count++;
    }
  for (const m of text.matchAll(/getNamedProp\(\s*'([^']+)'\s*\)\s*\.\s*shader\s*=\s*([A-Za-z_]\w*)/g)) {
    const l = p.layers.find((x) => x.name.toLowerCase() === m[1].toLowerCase());
    if (!l) continue;
    l.shader = mk('layer', usable.find(([k]) => k === m[2])?.[1] ?? usable[0][1]);
    count++;
  }
  if (count) {
    const f = usable[0][1];
    w.push(
      `Del script compilado: AdjustColor hue ${f.hue}, saturación ${f.saturation ?? 0}, contraste ${f.contrast ?? 0}, brillo ${f.brightness ?? 0}` +
        (toChars ? ' aplicado a los personajes' : '') +
        '.',
    );
  }
  return { project: p, count, warnings: w };
}

export async function scanZip(file: Blob): Promise<ZipScan> {
  const zip = await JSZip.loadAsync(file);
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  const out: ZipScan['stages'] = [];
  for (const n of names) {
    const m = n.match(/^(.*?)stages\/([^/]+)\.json$/i);
    if (!m || /images\/$/i.test(m[1])) continue;
    const luaPath = names.find((x) => x.toLowerCase() === (m[1] + 'stages/' + m[2] + '.lua').toLowerCase());
    const hxcPath =
      names.find((x) => x.toLowerCase() === (m[1].replace(/data\/$/, 'scripts/') + 'stages/' + m[2] + '.hxc').toLowerCase()) ??
      names.find((x) => /\.hxc$/i.test(x) && baseName(x).toLowerCase() === m[2].toLowerCase());
    out.push({
      name: m[2],
      root: m[1],
      json: await zip.files[n].async('string'),
      lua: luaPath ? await zip.files[luaPath].async('string') : null,
      hxc: hxcPath ? await zip.files[hxcPath].async('string') : null,
    });
  }
  for (const n of names) {
    const m = n.match(/^(.*?)stages\/([^/]+)\.lua$/i);
    if (!m || /images\/$/i.test(m[1]) || out.some((s) => s.name.toLowerCase() === m[2].toLowerCase())) continue;
    out.push({ name: m[2], root: m[1], json: '{}', lua: await zip.files[n].async('string'), hxc: null });
  }
  const frags: Record<string, string> = {};
  for (const n of names) {
    const m = n.match(/(?:^|\/)shaders\/([^/]+)\.frag$/i);
    if (!m) continue;
    try {
      const code = await zip.files[n].async('string');
      frags[m[1]] = code;
      frags[m[1].toLowerCase()] = code;
    } catch {
      /* noop */
    }
  }
  return { zip, stages: out, frags };
}

export async function importFromZip(scan: ZipScan, stageName: string): Promise<{ warnings: string[]; shaders: number }> {
  const st = scan.stages.find((s) => s.name === stageName);
  if (!st) throw new Error('Escenario no encontrado');
  let res = parseStageJson(st.json, emptyProject());
  const warnings = [...res.warnings];
  const hasObjects = res.project.layers.some((l) => !isCharKind(l.kind) && l.kind !== 'extra');
  if (st.lua && !hasObjects) {
    const r2 = parseStageLua(st.lua, res.project);
    res = r2;
    warnings.push(...r2.warnings);
  }
  let p = res.project;
  // shaders Erect: se leen del .lua siempre (también en escenarios 1.0 con objetos en el JSON)
  let shaderCount = 0;
  if (st.lua) {
    const sh = applyShadersFromLua(st.lua, p, scan.frags);
    p = sh.project;
    shaderCount = sh.count;
    warnings.push(...sh.warnings);
  }
  // mecánicas que el escenario programa en su .lua y que el JSON no cuenta (tren, ventanas,
  // lo que gira o se desplaza…): se añaden SOLO a las capas que se quedaron sin ningún
  // comportamiento, así que no pisan nada de lo que ya se haya traducido
  if (st.lua) {
    const det = applyLuaBehaviors(p, st.lua);
    if (det.count) warnings.push('Mecánicas reconocidas en el .lua: ' + det.detail.join(' · '));
    warnings.push(...det.warnings);
  }
  // mods externos: cuando no sueltan el .lua, los valores de shader siguen en las cadenas del .hxc
  if (!st.lua && st.hxc) {
    const hx = applyShadersFromHxc(st.hxc, p);
    p = hx.project;
    shaderCount += hx.count;
    warnings.push(...hx.warnings);
  }
  // qué .frag trae el mod y cuáles tienen equivalente en Psych (solo existen AdjustColor y DropShadow)
  const fragNames = Object.keys(scan.frags).filter((k) => k === k.toLowerCase());
  if (fragNames.length) {
    const yes = fragNames.filter((f) => detectShaderKind(f, scan.frags));
    const no = fragNames.filter((f) => !detectShaderKind(f, scan.frags));
    if (yes.length) warnings.push(`Shaders del mod traducibles: ${yes.join(', ')}.`);
    if (no.length) warnings.push(`Shaders del mod sin equivalente en Psych (solo existen AdjustColor y DropShadow): ${no.join(', ')}.`);
  }
  p = restoreExtraMetadata(p, JSON.parse(st.json) as Record<string, unknown>);
  p.settings.name = st.name;
  const files = Object.keys(scan.zip.files);
  const lower = new Map(files.map((f) => [f.toLowerCase(), f]));
  const scriptMeta = (JSON.parse(st.json) as { _psychStageStudio?: { characterScripts?: CharacterScriptMetadata[] } })._psychStageStudio?.characterScripts;
  for (const script of Array.isArray(scriptMeta) ? scriptMeta : []) {
    if (!script || typeof script.slot !== 'string' || typeof script.file !== 'string' || !/^scripts\/[A-Za-z0-9_\-]+\.lua$/.test(script.file)) continue;
    const target = characterSetup(p, script.slot);
    if (!target) continue;
    const key = lower.get((st.root + script.file).toLowerCase());
    if (key) {
      const code = extractCharacterCode(await scan.zip.files[key].async('string'));
      if (code !== null) target.customCode = code;
    } else warnings.push('Falta el Lua externo del personaje: ' + script.file);
    const frag = scan.frags[characterFragName(p, script.slot)] ?? scan.frags[characterFragName(p, script.slot).toLowerCase()];
    if (typeof frag === 'string') target.customFrag = frag;
  }
  const layerPaths = p.layers.filter((l) => !isCharKind(l.kind) && l.kind !== 'square' && l.image).map((l) => l.image);
  const paths = Array.from(new Set([...layerPaths, ...shaderMaskPaths(p)]));
  await resetAll();
  for (const path of paths) {
    const pngKey = lower.get((st.root + 'images/' + path + '.png').toLowerCase()) ?? files.find((f) => f.toLowerCase().endsWith('images/' + path.toLowerCase() + '.png'));
    if (!pngKey) {
      warnings.push('Imagen no encontrada en el ZIP: ' + path);
      continue;
    }
    const xmlKey = lower.get(pngKey.toLowerCase().replace(/\.png$/, '.xml')) ?? lower.get(pngKey.toLowerCase().replace(/\.png$/, '.txt'));
    const png = await scan.zip.files[pngKey].async('blob');
    const xml = xmlKey ? await scan.zip.files[xmlKey].async('string') : null;
    await addAsset(new Blob([png], { type: 'image/png' }), baseName(path) + '.png', xml, { path });
  }
  const importedCharacters = new Map<string, string>();
  for (const extra of p.extraChars) {
    if (!extra.custom) continue;
    const ids: (string | null)[] = [];
    for (const path of extra.custom.image.split(',').map((part) => part.trim()).filter(Boolean)) {
      const cached = importedCharacters.get(path.toLowerCase());
      if (cached) { ids.push(cached); continue; }
      const pngKey = lower.get((st.root + 'images/' + path + '.png').toLowerCase());
      if (!pngKey) { warnings.push(`Falta una imagen de "${extra.name}": ${path}`); ids.push(null); continue; }
      const atlasKey = lower.get(pngKey.toLowerCase().replace(/\.png$/, '.xml')) ?? lower.get(pngKey.toLowerCase().replace(/\.png$/, '.txt'));
      const png = await scan.zip.files[pngKey].async('blob');
      const atlas = atlasKey ? await scan.zip.files[atlasKey].async('string') : null;
      const asset = await addAsset(new Blob([png], { type: 'image/png' }), baseName(path) + '.png', atlas, { path, role: 'character' });
      importedCharacters.set(path.toLowerCase(), asset.id);
      ids.push(asset.id);
    }
    extra.custom.assetId = ids[0] ?? null;
    extra.custom.extraAssetIds = ids.slice(1).filter((id): id is string => !!id);
  }
  if (p.extraChars.some((extra) => extra.custom?.assetId)) {
    const lib = [...useEditor.getState().charLib];
    for (const extra of p.extraChars) {
      const c = extra.custom;
      if (c?.assetId && !lib.some((entry) => entry.char.assetId === c.assetId)) lib.push({ id: 'user:' + uid(), name: c.fileName, source: 'user', char: c, thumb: makeCharThumb(c), addedAt: Date.now() });
    }
    useEditor.setState({ charLib: lib });
    await saveCharLib(lib);
  }
  if (layerPaths.length) {
    const dir = layerPaths[0].includes('/') ? layerPaths[0].slice(0, layerPaths[0].lastIndexOf('/')) : '';
    p.settings.imageFolder = dir;
  }
  useEditor.getState().setProject(normalizeProject(p), true);
  return { warnings, shaders: shaderCount };
}

export function applyImported(project: Project) {
  useEditor.getState().setProject(normalizeProject(project), false);
  useEditor.getState().setOrigin();
}

/**
 * Figuras animadas de LegDay.
 *
 * Cada ejercicio se dibuja como una figura minimalista vista de perfil (SVG, sin archivos):
 * - cuerpo en color de texto, la pierna y el brazo del lado de atrás más tenues,
 * - el equipo (banco, máquina, polea) en gris claro y el peso en gris,
 * - la zona que trabaja, en el color de acento (rosa LegDay).
 *
 * La figura pasa por sus posiciones clave con una pausa en cada una, en loop.
 * Todo sale de este archivo: no hay que subir nada a Supabase para verlas.
 */

export type P = [number, number];
type Pose = Record<string, P>;

/** Medidas del cuerpo (lienzo de 220 × 220, piso en y = 201). */
const L = { torso: 50, neck: 17, upper: 29, fore: 27, thigh: 41, shin: 40, foot: 17 };
const FLOOR = 201;

const rad = (d: number) => (d * Math.PI) / 180;
/** Vector de largo `len` en la dirección `deg`: 0 = hacia abajo, 90 = hacia adelante (derecha), 180 = hacia arriba. */
const dir = (deg: number, len: number): P => [Math.sin(rad(deg)) * len, Math.cos(rad(deg)) * len];
const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
const lerp = (a: P, b: P, f: number): P => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

/** Cinemática inversa de dos segmentos: devuelve la articulación del medio (rodilla o codo) y el extremo. */
function ik(root: P, target: P, l1: number, l2: number, bend: number): [P, P] {
  let dx = target[0] - root[0], dy = target[1] - root[1];
  let d = Math.hypot(dx, dy) || 0.001;
  const max = l1 + l2 - 0.4, min = Math.abs(l1 - l2) + 0.4;
  const clamp = Math.min(max, Math.max(min, d));
  const end: P = [root[0] + (dx / d) * clamp, root[1] + (dy / d) * clamp];
  dx = end[0] - root[0]; dy = end[1] - root[1]; d = clamp;
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / d, uy = dy / d;
  return [[root[0] + ux * a + bend * uy * h, root[1] + uy * a - bend * ux * h], end];
}

/**
 * Posición del cuerpo de perfil, mirando hacia la derecha.
 * p: cadera · lean: inclinación del torso (0 = erguido, + hacia adelante)
 * a / a2: tobillo de la pierna de adelante / de atrás (o th/sh: ángulos de muslo y pierna)
 * w / w2: muñeca absoluta, o wr / wr2: muñeca relativa al hombro
 * kb, eb: hacia qué lado dobla la rodilla o el codo (1 o -1)
 */
type Spec = {
  p: P; lean: number; head?: number;
  a?: P; th?: number; sh?: number; t?: number; kb?: number;
  a2?: P; th2?: number; sh2?: number; t2?: number; kb2?: number;
  w?: P; wr?: P; eb?: number;
  w2?: P; wr2?: P; eb2?: number;
};

function leg(pose: Pose, p: P, s: Spec, far: boolean) {
  const [a, th, sh, t, kb] = far ? [s.a2, s.th2, s.sh2, s.t2, s.kb2] : [s.a, s.th, s.sh, s.t, s.kb];
  const sfx = far ? '2' : '';
  let k: P, an: P;
  if (th !== undefined && sh !== undefined) { k = add(p, dir(th, L.thigh)); an = add(k, dir(sh, L.shin)); }
  else if (a) [k, an] = ik(p, a, L.thigh, L.shin, kb ?? 1);
  else return;
  pose['k' + sfx] = k; pose['a' + sfx] = an; pose['t' + sfx] = add(an, dir(t ?? 90, L.foot));
}

function arm(pose: Pose, n: P, s: Spec, far: boolean) {
  const [w, wr, eb] = far ? [s.w2, s.wr2, s.eb2] : [s.w, s.wr, s.eb];
  const target = w ?? (wr ? add(n, wr) : undefined);
  if (!target) return;
  const [e, wrist] = ik(n, target, L.upper, L.fore, eb ?? -1);
  pose[far ? 'e2' : 'e'] = e; pose[far ? 'w2' : 'w'] = wrist;
}

function pose(s: Spec): Pose {
  const n = add(s.p, dir(180 - s.lean, L.torso));
  const out: Pose = { p: s.p, n, h: add(n, dir(180 - s.lean - (s.head ?? 0), L.neck)) };
  leg(out, s.p, s, false); leg(out, s.p, s, true);
  arm(out, n, s, false); arm(out, n, s, true);
  return out;
}

/* ---------- Tipos de dibujo ---------- */

type Limb = { j: string[]; w: number; far?: boolean };
type Mark = { seg: [string, string]; f?: [number, number]; w?: number } | { dot: string; r?: number; off?: P };
type Prop =
  | { k: 'rect'; x: number; y: number; w: number; h: number; r?: number }
  | { k: 'line'; pts: P[]; w: number }
  | { k: 'plate'; at: string; r: number; off?: P }
  | { k: 'db'; at: string; off?: P; v?: boolean }
  | { k: 'cable'; from: P; at: string }
  | { k: 'pad'; at: string; r?: number; off?: P }
  | { k: 'seg'; at: string; d1: P; d2: P; w: number };

export type Figura = {
  label: string;
  /** Palabras que, si aparecen en el nombre del ejercicio, eligen esta figura sola. */
  match: string[];
  frames: Pose[];
  /** Posición que se muestra quieta en la miniatura (la más característica). */
  peak?: number;
  marks: Mark[];
  props?: Prop[];
  limbs?: Limb[];
  dur?: number;
};

const SIDE: Limb[] = [
  { j: ['p', 'k2', 'a2', 't2'], w: 8, far: true },
  { j: ['n', 'e2', 'w2'], w: 6, far: true },
  { j: ['n', 'p'], w: 10 },
  { j: ['p', 'k', 'a', 't'], w: 8 },
  { j: ['n', 'e', 'w'], w: 6 },
];

// Zonas resaltadas
const GLUTEO: Mark = { dot: 'p', r: 7 };
const MUSLO: Mark = { seg: ['p', 'k'], f: [0.12, 0.88] };
const ESPALDA: Mark = { seg: ['n', 'p'], f: [0.08, 0.6] };
const LUMBAR: Mark = { seg: ['n', 'p'], f: [0.55, 0.92] };
const CORE: Mark = { seg: ['n', 'p'], f: [0.35, 0.9] };
const PECHO: Mark = { seg: ['n', 'p'], f: [0.05, 0.4] };
const HOMBRO: Mark = { dot: 'n', r: 7 };
const BRAZO: Mark = { seg: ['n', 'e'], f: [0.15, 0.9], w: 6 };

const STAND: Pick<Spec, 'p' | 'lean' | 'a'> = { p: [100, 118], lean: 0, a: [100, 198] };

/* ---------- Biblioteca de figuras ---------- */

export const FIGURAS: Record<string, Figura> = {
  'hip-thrust': {
    label: 'Hip thrust',
    match: ['hip thrust', 'empuje de cadera'],
    frames: [
      pose({ p: [104, 178], lean: -50, head: -30, a: [152, 198], w: [108, 168], eb: 1 }),
      pose({ p: [114, 146], lean: -84, head: -60, a: [152, 198], w: [116, 136], eb: 1 }),
    ],
    peak: 1,
    marks: [GLUTEO],
    props: [{ k: 'rect', x: 18, y: 142, w: 50, h: 10, r: 3 }, { k: 'rect', x: 26, y: 152, w: 6, h: 49 }, { k: 'rect', x: 54, y: 152, w: 6, h: 49 },
      { k: 'plate', at: 'p', r: 15, off: [0, -14] }],
  },
  'puente-gluteos': {
    label: 'Puente de glúteos',
    match: ['puente'],
    frames: [
      pose({ p: [100, 189], lean: -87, head: -5, a: [146, 198], w: [106, 197], eb: 1 }),
      pose({ p: [108, 160], lean: -66, head: -24, a: [146, 198], w: [106, 197], eb: 1 }),
    ],
    peak: 1,
    marks: [GLUTEO],
  },
  'peso-muerto-rumano': {
    label: 'Peso muerto rumano',
    match: ['rumano', 'rdl', 'piernas rigidas', 'stiff'],
    frames: [
      pose({ ...STAND, wr: [2, 55] }),
      pose({ p: [84, 120], lean: 72, head: -10, a: [100, 198], wr: [0, 55] }),
    ],
    peak: 1,
    marks: [MUSLO, GLUTEO],
    props: [{ k: 'plate', at: 'w', r: 14 }],
  },
  'peso-muerto': {
    label: 'Peso muerto',
    match: ['peso muerto', 'deadlift'],
    frames: [
      pose({ p: [80, 150], lean: 58, head: -20, a: [104, 198], wr: [0, 55] }),
      pose({ ...STAND, a: [104, 198], wr: [2, 55] }),
    ],
    peak: 0,
    marks: [MUSLO, GLUTEO, LUMBAR],
    props: [{ k: 'plate', at: 'w', r: 20 }],
  },
  'sentadilla-bulgara': {
    label: 'Sentadilla búlgara',
    match: ['bulgara'],
    frames: [
      pose({ p: [98, 122], lean: 6, a: [134, 198], a2: [56, 158], t2: -100, kb2: 1, wr: [2, 55] }),
      pose({ p: [96, 152], lean: 14, a: [134, 198], a2: [56, 158], t2: -100, kb2: 1, wr: [2, 55] }),
    ],
    peak: 1,
    marks: [MUSLO, GLUTEO],
    props: [{ k: 'rect', x: 14, y: 162, w: 52, h: 10, r: 3 }, { k: 'rect', x: 22, y: 172, w: 6, h: 29 }, { k: 'rect', x: 52, y: 172, w: 6, h: 29 },
      { k: 'db', at: 'w' }],
  },
  'sentadilla-goblet': {
    label: 'Sentadilla goblet',
    match: ['goblet', 'copa', 'sumo'],
    frames: [
      pose({ ...STAND, a: [104, 198], wr: [16, 18], eb: -1 }),
      pose({ p: [76, 160], lean: 32, a: [104, 198], wr: [16, 18], eb: -1 }),
    ],
    peak: 1,
    marks: [MUSLO, GLUTEO],
    props: [{ k: 'db', at: 'w', v: true }],
  },
  sentadilla: {
    label: 'Sentadilla con barra',
    match: ['sentadilla', 'squat'],
    frames: [
      pose({ ...STAND, a: [104, 198], wr: [-14, 6], eb: -1 }),
      pose({ p: [76, 160], lean: 40, a: [104, 198], wr: [-14, 6], eb: -1 }),
    ],
    peak: 1,
    marks: [MUSLO, GLUTEO],
    props: [{ k: 'plate', at: 'n', r: 15, off: [-4, -2] }],
  },
  estocada: {
    label: 'Estocada',
    match: ['estocada', 'zancada', 'lunge'],
    frames: [
      pose({ p: [96, 124], lean: 2, a: [134, 198], a2: [60, 188], t2: 62, kb2: 1, wr: [2, 55] }),
      pose({ p: [96, 156], lean: 4, a: [134, 198], a2: [52, 190], t2: 62, kb2: 1, wr: [2, 55] }),
    ],
    peak: 1,
    marks: [MUSLO, GLUTEO],
    props: [{ k: 'db', at: 'w' }],
  },
  'step-up': {
    label: 'Subida al cajón',
    match: ['step', 'cajon', 'subida'],
    frames: [
      pose({ p: [100, 128], lean: 18, a: [134, 158], a2: [78, 198], kb2: 1, wr: [4, 55] }),
      pose({ p: [128, 80], lean: 4, a: [134, 158], a2: [112, 146], t2: 60, kb2: -1, wr: [2, 55] }),
    ],
    peak: 1,
    marks: [MUSLO, GLUTEO],
    props: [{ k: 'rect', x: 116, y: 160, w: 64, h: 41, r: 3 }],
  },
  'prensa-45': {
    label: 'Prensa 45°',
    match: ['prensa'],
    frames: [
      pose({ p: [86, 168], lean: -58, head: 8, a: [126, 126], t: 220, kb: 1, w: [96, 172], eb: 1 }),
      pose({ p: [86, 168], lean: -58, head: 8, a: [140, 112], t: 220, kb: 1, w: [96, 172], eb: 1 }),
    ],
    peak: 0,
    marks: [MUSLO],
    props: [
      { k: 'line', pts: [[30, 140], [82, 176], [104, 176]], w: 9 },
      { k: 'line', pts: [[118, 186], [204, 100]], w: 4 },
      { k: 'rect', x: 74, y: 180, w: 8, h: 21 },
      { k: 'seg', at: 'a', d1: [-12, -12], d2: [16, 16], w: 7 },
    ],
  },
  'sillon-cuadriceps': {
    label: 'Sillón de cuádriceps',
    match: ['sillon', 'extension de pierna', 'extensiones de cuadriceps', 'cuadriceps en maquina'],
    frames: [
      pose({ p: [86, 146], lean: -6, th: 90, sh: 4, t: 70, w: [92, 154], eb: 1 }),
      pose({ p: [86, 146], lean: -6, th: 90, sh: 84, t: 170, w: [92, 154], eb: 1 }),
    ],
    peak: 1,
    marks: [MUSLO],
    props: [
      { k: 'rect', x: 62, y: 150, w: 66, h: 9, r: 3 }, { k: 'rect', x: 58, y: 92, w: 9, h: 67, r: 3 }, { k: 'rect', x: 88, y: 159, w: 8, h: 42 },
      { k: 'pad', at: 'a', r: 7, off: [3, -2] },
    ],
  },
  'curl-femoral': {
    label: 'Curl femoral',
    match: ['curl femoral', 'femoral', 'isquio'],
    frames: [
      pose({ p: [118, 140], lean: -90, head: 10, th: 90, sh: 90, t: 0, w: [22, 150], eb: 1 }),
      pose({ p: [118, 140], lean: -90, head: 10, th: 90, sh: 175, t: 80, w: [22, 150], eb: 1 }),
    ],
    peak: 1,
    marks: [MUSLO],
    props: [
      { k: 'rect', x: 36, y: 148, w: 128, h: 9, r: 3 }, { k: 'rect', x: 50, y: 157, w: 7, h: 44 }, { k: 'rect', x: 144, y: 157, w: 7, h: 44 },
      { k: 'pad', at: 'a', r: 7, off: [4, -4] },
    ],
  },
  'abduccion-maquina': {
    label: 'Abducción en máquina (de frente)',
    match: ['abduccion', 'abductor'],
    limbs: [
      { j: ['sl', 'sr'], w: 9 },
      { j: ['nk', 'pc'], w: 10 },
      { j: ['pl', 'pr'], w: 9 },
      { j: ['sl', 'el', 'wl'], w: 6 },
      { j: ['sr', 'er', 'wr'], w: 6 },
      { j: ['pl', 'kl', 'al'], w: 8 },
      { j: ['pr', 'kr', 'ar'], w: 8 },
    ],
    frames: [
      { h: [110, 50], nk: [110, 70], sl: [92, 74], sr: [128, 74], el: [86, 100], er: [134, 100], wl: [84, 124], wr: [136, 124],
        pc: [110, 122], pl: [100, 124], pr: [120, 124], kl: [96, 146], kr: [124, 146], al: [96, 194], ar: [124, 194] },
      { h: [110, 50], nk: [110, 70], sl: [92, 74], sr: [128, 74], el: [86, 100], er: [134, 100], wl: [84, 124], wr: [136, 124],
        pc: [110, 122], pl: [100, 124], pr: [120, 124], kl: [70, 142], kr: [150, 142], al: [76, 194], ar: [144, 194] },
    ],
    peak: 1,
    marks: [{ dot: 'pl', r: 6, off: [-5, -2] }, { dot: 'pr', r: 6, off: [5, -2] }],
    props: [
      { k: 'rect', x: 88, y: 64, w: 44, h: 62, r: 4 }, { k: 'rect', x: 80, y: 128, w: 60, h: 9, r: 3 }, { k: 'rect', x: 106, y: 137, w: 8, h: 64 },
      { k: 'pad', at: 'kl', r: 7, off: [-8, 0] }, { k: 'pad', at: 'kr', r: 7, off: [8, 0] },
    ],
  },
  'patada-gluteo': {
    label: 'Patada de glúteo en polea',
    match: ['patada', 'kickback'],
    frames: [
      pose({ p: [104, 120], lean: 32, a: [108, 190], t: 90, a2: [100, 198], w: [160, 104], eb: 1, w2: [160, 104], eb2: 1 }),
      pose({ p: [104, 120], lean: 38, a: [40, 150], kb: 1, t: 30, a2: [100, 198], w: [160, 104], eb: 1, w2: [160, 104], eb2: 1 }),
    ],
    peak: 1,
    marks: [GLUTEO],
    props: [{ k: 'rect', x: 166, y: 18, w: 9, h: 183, r: 2 }, { k: 'cable', from: [166, 192], at: 'a' }, { k: 'pad', at: 'a', r: 5 }],
  },
  'jalon-pecho': {
    label: 'Jalón al pecho',
    match: ['jalon', 'polea alta', 'dominada', 'pulldown'],
    frames: [
      pose({ p: [88, 160], lean: -10, th: 90, sh: 2, w: [92, 40], eb: -1 }),
      pose({ p: [88, 160], lean: -16, th: 90, sh: 2, w: [96, 112], eb: -1 }),
    ],
    peak: 1,
    marks: [ESPALDA, BRAZO],
    props: [
      { k: 'rect', x: 64, y: 164, w: 60, h: 9, r: 3 }, { k: 'rect', x: 88, y: 173, w: 8, h: 28 }, { k: 'rect', x: 118, y: 141, w: 18, h: 8, r: 4 },
      { k: 'line', pts: [[94, 8], [190, 8], [190, 201]], w: 5 },
      { k: 'cable', from: [94, 10], at: 'w' }, { k: 'seg', at: 'w', d1: [-14, 0], d2: [14, 0], w: 5 },
    ],
  },
  remo: {
    label: 'Remo con mancuerna',
    match: ['remo', 'row'],
    frames: [
      pose({ p: [84, 122], lean: 70, head: -10, a: [100, 198], a2: [70, 198], wr: [0, 55], w2: [152, 148], eb2: 1 }),
      pose({ p: [84, 122], lean: 70, head: -10, a: [100, 198], a2: [70, 198], wr: [-18, 26], eb: -1, w2: [152, 148], eb2: 1 }),
    ],
    peak: 1,
    marks: [ESPALDA, BRAZO],
    props: [{ k: 'rect', x: 136, y: 150, w: 62, h: 9, r: 3 }, { k: 'rect', x: 146, y: 159, w: 6, h: 42 }, { k: 'rect', x: 184, y: 159, w: 6, h: 42 }, { k: 'db', at: 'w' }],
  },
  'press-hombros': {
    label: 'Press de hombros',
    match: ['press militar', 'press de hombro', 'hombros', 'arnold'],
    frames: [
      pose({ ...STAND, wr: [14, -4], eb: -1 }),
      pose({ ...STAND, wr: [4, -48], eb: -1 }),
    ],
    peak: 1,
    marks: [HOMBRO, BRAZO],
    props: [{ k: 'db', at: 'w' }],
  },
  'curl-biceps': {
    label: 'Curl de bíceps',
    match: ['curl', 'biceps'],
    frames: [
      pose({ ...STAND, wr: [4, 55] }),
      pose({ ...STAND, wr: [10, 4], eb: -1 }),
    ],
    peak: 1,
    marks: [BRAZO],
    props: [{ k: 'db', at: 'w' }],
  },
  flexiones: {
    label: 'Flexiones de brazos',
    match: ['flexion', 'lagartija', 'push'],
    frames: [
      pose({ p: [104, 156], lean: 72, head: 0, a: [24, 190], t: 0, kb: 1, w: [154, 196], eb: -1 }),
      pose({ p: [104, 176], lean: 82, head: 0, a: [22, 192], t: 0, kb: 1, w: [154, 196], eb: -1 }),
    ],
    peak: 1,
    marks: [PECHO, BRAZO],
  },
  plancha: {
    label: 'Plancha',
    match: ['plancha', 'plank'],
    frames: [
      pose({ p: [104, 168], lean: -78, head: 0, a: [182, 190], t: 10, kb: -1, w: [30, 196], eb: 1 }),
      pose({ p: [104, 165], lean: -79, head: 0, a: [182, 190], t: 10, kb: -1, w: [30, 196], eb: 1 }),
    ],
    marks: [CORE],
    dur: 4,
  },
  abdominales: {
    label: 'Abdominales (crunch)',
    match: ['crunch', 'abdominal', 'encogimiento'],
    frames: [
      pose({ p: [104, 190], lean: -86, head: -6, a: [148, 198], wr: [-12, -14], eb: 1 }),
      pose({ p: [104, 190], lean: -52, head: 14, a: [148, 198], wr: [-12, -14], eb: 1 }),
    ],
    peak: 1,
    marks: [CORE],
  },
};

export const FIGURA_KEYS = Object.keys(FIGURAS);

/** Valor guardado en la base cuando la entrenadora elige "sin figura". */
export const SIN_FIGURA = 'ninguna';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Elige la figura según el nombre del ejercicio. El orden de FIGURAS define la prioridad (lo más específico primero). */
export function guessFigura(name: string): string | null {
  const n = norm(name || '');
  if (!n.trim()) return null;
  for (const key of FIGURA_KEYS) if (FIGURAS[key].match.some((m) => n.includes(norm(m)))) return key;
  return null;
}

/** Figura que corresponde a un ejercicio: la elegida, o la sugerida por el nombre si no eligió ninguna. */
export function resolveFigura(anim: string | null | undefined, name: string): string | null {
  if (anim === SIN_FIGURA) return null;
  if (anim && FIGURAS[anim]) return anim;
  return guessFigura(name);
}

/* ---------- Dibujo SVG ---------- */

const r1 = (v: number) => Math.round(v * 10) / 10;
const pts = (ps: P[]) => ps.map((q) => `${r1(q[0])},${r1(q[1])}`).join(' ');

function timeline(n: number) {
  // Para cada posición: pausa (30 %) y movimiento hacia la siguiente (70 %). Al final vuelve a la primera.
  const step = 1 / n, hold = step * 0.3;
  const times: number[] = [], idx: number[] = [], splines: string[] = [];
  for (let i = 0; i < n; i++) {
    times.push(i * step, i * step + hold);
    idx.push(i, i);
    splines.push('0 0 1 1', '0.45 0 0.55 1');
  }
  times.push(1); idx.push(0);
  return { keyTimes: times.map((t) => r1(t * 1000) / 1000).join(';'), idx, keySplines: splines.join(';') };
}

type Anim = { dur: number; tl: ReturnType<typeof timeline> } | null;

function animate(attr: string, values: string[], anim: Anim) {
  if (!anim || values.every((v) => v === values[0])) return '';
  const vals = anim.tl.idx.map((i) => values[i]).join(';');
  return `<animate attributeName="${attr}" dur="${anim.dur}s" repeatCount="indefinite" calcMode="spline" keyTimes="${anim.tl.keyTimes}" keySplines="${anim.tl.keySplines}" values="${vals}"/>`;
}
function translate(values: P[], anim: Anim) {
  const v = values.map((q) => `${r1(q[0])} ${r1(q[1])}`);
  if (!anim || v.every((x) => x === v[0])) return '';
  const vals = anim.tl.idx.map((i) => v[i]).join(';');
  return `<animateTransform attributeName="transform" type="translate" dur="${anim.dur}s" repeatCount="indefinite" calcMode="spline" keyTimes="${anim.tl.keyTimes}" keySplines="${anim.tl.keySplines}" values="${vals}"/>`;
}

function shape(p: Prop): string {
  switch (p.k) {
    case 'plate': return `<circle r="${p.r}" class="fw"/><circle r="${Math.max(2.5, p.r / 5)}" class="fh"/>`;
    case 'db': return p.v
      ? '<rect x="-3" y="-9" width="6" height="18" rx="2" class="fw"/><rect x="-7" y="-12" width="14" height="5" rx="2" class="fw"/><rect x="-7" y="7" width="14" height="5" rx="2" class="fw"/>'
      : '<rect x="-9" y="-3" width="18" height="6" rx="2" class="fw"/><rect x="-12" y="-7" width="5" height="14" rx="2" class="fw"/><rect x="7" y="-7" width="5" height="14" rx="2" class="fw"/>';
    case 'pad': return `<circle r="${p.r ?? 6}" class="fw"/>`;
    case 'seg': return `<line x1="${p.d1[0]}" y1="${p.d1[1]}" x2="${p.d2[0]}" y2="${p.d2[1]}" class="sw" stroke-width="${p.w}"/>`;
    default: return '';
  }
}

/**
 * Devuelve el SVG de la figura como texto (se usa igual en la web, en el servidor y en la vista previa).
 * animated = false dibuja quieta la posición más característica.
 */
export function figuraSvg(key: string, opts: { animated?: boolean; title?: string } = {}): string | null {
  const F = FIGURAS[key];
  if (!F) return null;
  const n = F.frames.length;
  const peak = F.peak ?? 0;
  const anim: Anim = opts.animated ? { dur: F.dur ?? 3.2, tl: timeline(n) } : null;
  const frames = anim ? F.frames : [F.frames[peak]];
  const at = (j: string, i: number): P => frames[i][j] ?? F.frames[0][j];
  const allAt = (j: string, off: P = [0, 0]) => frames.map((_, i) => add(at(j, i), off));
  const out: string[] = [];

  out.push(`<line x1="6" y1="${FLOOR + 1}" x2="214" y2="${FLOOR + 1}" class="fl"/>`);
  // Equipo fijo
  for (const p of F.props ?? []) {
    if (p.k === 'rect') out.push(`<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${p.r ?? 1}" class="fe"/>`);
    if (p.k === 'line') out.push(`<polyline points="${pts(p.pts)}" class="se" stroke-width="${p.w}"/>`);
    if (p.k === 'cable') {
      const vals = allAt(p.at).map((q) => pts([p.from, q]));
      out.push(`<polyline points="${vals[0]}" class="sc">${animate('points', vals, anim)}</polyline>`);
    }
  }
  const limbs = F.limbs ?? SIDE;
  const usable = limbs.filter((l) => l.j.every((j) => F.frames[0][j]));
  const drawLimb = (l: Limb, cls: string, w: number, f?: [number, number]) => {
    const vals = frames.map((_, i) => {
      let ps = l.j.map((j) => at(j, i));
      if (f) ps = [lerp(ps[0], ps[1], f[0]), lerp(ps[0], ps[1], f[1])];
      return pts(ps);
    });
    out.push(`<polyline points="${vals[0]}" class="${cls}" stroke-width="${w}">${animate('points', vals, anim)}</polyline>`);
  };
  const props = F.props ?? [];
  const moving = (p: Prop) => p.k === 'plate' || p.k === 'db' || p.k === 'pad' || p.k === 'seg';
  const drawMoving = (p: Prop) => {
    if (!moving(p) || !('at' in p)) return;
    const vals = allAt(p.at, ('off' in p && p.off) || [0, 0]);
    out.push(`<g transform="translate(${r1(vals[0][0])} ${r1(vals[0][1])})">${translate(vals, anim)}${shape(p)}</g>`);
  };

  usable.filter((l) => l.far).forEach((l) => drawLimb(l, 'sb sf', l.w));
  // El peso que sostiene la mano de atrás o que va contra el cuerpo se dibuja antes del cuerpo
  props.filter((p) => p.k === 'seg' || p.k === 'pad').forEach(drawMoving);
  usable.filter((l) => !l.far).forEach((l) => drawLimb(l, 'sb', l.w));
  // Zonas que trabajan
  for (const m of F.marks) {
    if ('seg' in m) {
      const limb: Limb = { j: m.seg, w: m.w ?? 10 };
      drawLimb(limb, 'sm', m.w ?? (m.seg.includes('n') && m.seg.includes('p') ? 10 : 8), m.f);
    } else {
      const vals = allAt(m.dot, m.off ?? [0, 0]);
      out.push(`<g transform="translate(${r1(vals[0][0])} ${r1(vals[0][1])})">${translate(vals, anim)}<circle r="${m.r ?? 7}" class="fm"/></g>`);
    }
  }
  const head = allAt('h');
  out.push(`<g transform="translate(${r1(head[0][0])} ${r1(head[0][1])})">${translate(head, anim)}<circle r="11" class="fb"/></g>`);
  props.filter((p) => p.k === 'plate' || p.k === 'db').forEach(drawMoving);

  const label = opts.title ?? F.label;
  const esc = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  return `<svg class="fig" viewBox="0 0 220 220" role="img" aria-label="Figura: ${esc}" xmlns="http://www.w3.org/2000/svg">${out.join('')}</svg>`;
}

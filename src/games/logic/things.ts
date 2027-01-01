import { choosePicture, paintPicture, type Picture, type PictureId } from './thingsPictures';

/**
 * Rules of the search game ("Kleine Dinge / Little things"): many small things, from tiny to huge, lie side by side
 * and together make one big picture. A round is three pictures, and each is searched in its own way: with the eyes,
 * with a light, with the hands.
 */

/** Every picture has the same area; its shape follows the screen, so that nothing is left empty. */
const AREA = 160 * 112;
export const thingsWorld = (aspect: number) => {
  const a = Math.max(0.5, Math.min(2.8, Number.isFinite(aspect) && aspect > 0 ? aspect : 10 / 7));
  return { w: Math.sqrt(AREA * a), h: Math.sqrt(AREA / a) };
};

export const THING_KINDS = [
  'apple',
  'banana',
  'strawberry',
  'carrot',
  'cupcake',
  'donut',
  'icecream',
  'duck',
  'fish',
  'ladybug',
  'butterfly',
  'leaf',
  'flower',
  'mushroom',
  'sun',
  'moon',
  'key',
  'crown',
  'boat',
  'car',
  'rocket',
  'balloon',
  'umbrella',
  'star',
  'heart',
  'cup',
  'clock',
  'button',
  'pencil',
  'anchor',
  'sock',
  'cactus',
  'ghost',
  'cheese',
  'die',
  'bell',
  'snail',
  'gift',
  'bulb',
  'cherry',
] as const;
export type ThingKind = (typeof THING_KINDS)[number];
export const TONE_IDS = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'violet', 'pink', 'brown', 'slate'] as const;
export type ToneId = (typeof TONE_IDS)[number];
/** What a thing really covers, as [x, y, radius] circles for a thing of radius 1. */
const BODIES: Record<ThingKind, readonly [number, number, number][]> = {
  apple: [[-0.02, 0.07, 0.81]],
  banana: [
    [0.63, -0.31, 0.28],
    [0.31, 0.08, 0.27],
    [-0.07, 0.31, 0.28],
    [-0.5, 0.27, 0.27],
  ],
  strawberry: [[0, 0.01, 0.67]],
  carrot: [
    [0, -0.72, 0.41],
    [0, -0.2, 0.43],
    [0, 0.39, 0.4],
  ],
  cupcake: [[0, 0.03, 0.78]],
  donut: [[0, 0, 0.77]],
  icecream: [
    [-0.32, -0.18, 0.34],
    [0, -0.62, 0.34],
    [0.32, -0.17, 0.34],
    [0, 0.39, 0.38],
  ],
  duck: [
    [0.37, -0.33, 0.45],
    [0.22, 0.34, 0.41],
    [-0.35, 0.25, 0.44],
  ],
  fish: [
    [-0.48, 0, 0.55],
    [0.3, 0, 0.53],
  ],
  ladybug: [
    [0, -0.5, 0.37],
    [-0.35, 0.08, 0.4],
    [0.35, 0.09, 0.41],
    [-0.01, 0.55, 0.42],
  ],
  butterfly: [
    [-0.46, -0.3, 0.44],
    [0.44, -0.3, 0.46],
    [-0.32, 0.3, 0.4],
    [0.35, 0.31, 0.39],
  ],
  leaf: [
    [0.29, -0.27, 0.55],
    [-0.26, 0.27, 0.55],
  ],
  flower: [[0, 0, 0.75]],
  mushroom: [
    [0, -0.38, 0.37],
    [0.43, -0.1, 0.37],
    [-0.43, -0.09, 0.37],
    [0, 0.46, 0.37],
  ],
  sun: [[0, 0, 0.88]],
  moon: [
    [-0.04, -0.46, 0.42],
    [-0.4, 0, 0.41],
    [-0.04, 0.46, 0.42],
  ],
  key: [
    [0.49, 0.13, 0.45],
    [-0.44, 0, 0.42],
  ],
  crown: [
    [0, -0.2, 0.35],
    [0.58, 0.15, 0.45],
    [0, 0.33, 0.36],
    [-0.57, 0.16, 0.45],
  ],
  boat: [
    [0.03, -0.24, 0.44],
    [0.36, 0.38, 0.43],
    [-0.35, 0.39, 0.43],
  ],
  car: [
    [-0.04, -0.24, 0.49],
    [0.45, 0.24, 0.45],
    [-0.45, 0.24, 0.46],
  ],
  rocket: [
    [0, -0.34, 0.44],
    [0.28, 0.37, 0.46],
    [-0.27, 0.39, 0.47],
  ],
  balloon: [[0, -0.14, 0.72]],
  umbrella: [
    [0.34, -0.26, 0.48],
    [-0.34, -0.26, 0.48],
    [-0.09, 0.58, 0.44],
  ],
  star: [[0, 0, 0.75]],
  heart: [[0, -0.07, 0.76]],
  cup: [[0, 0.04, 0.74]],
  clock: [[0, 0.06, 0.79]],
  button: [[0, 0, 0.76]],
  pencil: [
    [0.38, -0.28, 0.34],
    [-0.06, 0.05, 0.32],
    [-0.5, 0.38, 0.31],
  ],
  anchor: [
    [0, -0.64, 0.29],
    [0, -0.14, 0.49],
    [0.31, 0.57, 0.34],
    [-0.22, 0.56, 0.38],
  ],
  sock: [
    [-0.01, -0.55, 0.38],
    [-0.01, -0.06, 0.38],
    [-0.07, 0.47, 0.35],
    [0.47, 0.46, 0.35],
  ],
  cactus: [
    [-0.01, -0.53, 0.33],
    [0.41, -0.12, 0.41],
    [-0.38, -0.01, 0.4],
    [0.02, 0.54, 0.42],
  ],
  ghost: [[0, 0.01, 0.77]],
  cheese: [
    [0.4, 0.08, 0.64],
    [-0.36, 0.3, 0.55],
  ],
  die: [[0, 0, 0.76]],
  bell: [
    [0, -0.45, 0.45],
    [-0.36, 0.15, 0.44],
    [0, 0.53, 0.31],
    [0.36, 0.16, 0.44],
  ],
  snail: [[0.06, 0.11, 0.82]],
  gift: [
    [0.35, -0.37, 0.45],
    [-0.35, -0.37, 0.45],
    [0.32, 0.4, 0.43],
    [-0.32, 0.4, 0.43],
  ],
  bulb: [
    [0, -0.4, 0.56],
    [0, 0.37, 0.48],
  ],
  cherry: [
    [0.33, -0.54, 0.54],
    [0.39, 0.49, 0.41],
    [-0.37, 0.39, 0.47],
  ],
};

/** `pile`: just look. `dark`: only what the light touches can be seen. `dig`: big things lie on top of it. */
export type ThingsMode = 'pile' | 'dark' | 'dig';
export const THINGS_MODES: readonly ThingsMode[] = ['pile', 'dark', 'dig'];

/** The things of the picture lie side by side; only `loose` ones, always last in the list, lie on top of others. */
export interface CollageItem {
  id: number;
  kind: ThingKind;
  x: number;
  y: number;
  /** Visual radius in world units */
  r: number;
  /** Rotation in radians */
  rot: number;
  tone: ToneId;
  loose?: boolean;
  found: boolean;
}

export interface SearchTarget {
  kind: ThingKind;
  tone: ToneId;
  total: number;
  found: number;
}

export interface ThingsGame {
  stage: number;
  mode: ThingsMode;
  picture: PictureId;
  /** pictures of this round so far */
  seen: PictureId[];
  w: number;
  h: number;
  items: CollageItem[];
  targets: SearchTarget[];
  score: number;
  combo: number;
  bestCombo: number;
  totalFound: number;
  stageFound: number;
  stageGoal: number;
  hintsUsed: number;
  hintItemId: number | null;
  stageComplete: boolean;
}

/** A round is three pictures: the same length for everybody, so results can be compared. */
export const THINGS_PICTURES = THINGS_MODES.length;
export const MISS_COST = 30;
export const THINGS_HINT_COST = 80;
/** things asked for at a time; the next ones slide in */
const VISIBLE_SLOTS = 4;
/** Up to this much extra for a find at once, melting away over this many seconds. */
const QUICK_BONUS = 100;
const QUICK_SECONDS = 15;
export const quickBonus = (seconds: number) => Math.round((QUICK_BONUS * Math.max(0, 1 - seconds / QUICK_SECONDS)) / 5) * 5;

export type ThingsTapResult =
  | { kind: 'miss'; game: ThingsGame; x: number; y: number }
  | { kind: 'found'; game: ThingsGame; item: CollageItem; points: number; stageComplete: boolean; stageBonus: number };

interface ThingsSpec {
  /** how often the first thing has to be found */
  first: number;
  /** how big the things looked for are: some tiny, some so big that one overlooks them */
  sizes: readonly number[];
}
const SPECS: Record<ThingsMode, ThingsSpec> = {
  pile: { first: 3, sizes: [8.5, 5, 3.4, 4.2, 6.5, 3.4, 10, 3.8] },
  dark: { first: 1, sizes: [5, 7, 3.8, 9, 4.2, 5.5] },
  dig: { first: 3, sizes: [4.4, 5, 3.8, 7.5, 4.4, 3.6, 4] },
};

/** how much of a thing has to show for it to count as seen */
export const SEEN = 0.28;

/** Where the body of a thing lies in the picture. */
export function bodyOf(it: Pick<CollageItem, 'kind' | 'x' | 'y' | 'r' | 'rot'>): [number, number, number][] {
  const c = Math.cos(it.rot) * it.r;
  const s = Math.sin(it.rot) * it.r;
  return BODIES[it.kind].map(([x, y, r]) => [it.x + x * c - y * s, it.y + x * s + y * c, r * it.r]);
}

/** Share of a thing (0..1) that no other one covers. */
export function visibleShare(items: readonly CollageItem[], index: number): number {
  const it = items[index];
  const above = items.filter((o, i) => i > index && o.loose && !o.found && Math.hypot(o.x - it.x, o.y - it.y) < o.r + it.r);
  if (!above.length) return 1;
  const lids = above.flatMap(bodyOf);
  let free = 0;
  let all = 0;
  for (const [cx, cy, r] of bodyOf(it))
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * Math.PI * 2;
      const d = k === 8 ? 0 : r * 0.7;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      all++;
      if (lids.every(([lx, ly, lr]) => Math.hypot(lx - x, ly - y) > lr)) free++;
    }
  return free / all;
}

function shuffle<T>(arr: readonly T[], rand: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const GROUPS = 6;
const GROUPS_DIG = 5;
/** the picture is laid out on a fine grid that knows how much room is left everywhere */
const CELL = 0.8;
const REACH = 20;
/** air between two things */
const GAP = 0.4;
/** from the giants down to the crumbs that make the outline sharp: smallest, biggest, how many at most */
const SIZES: readonly [number, number, number][] = [
  [13, 17, 2],
  [8.5, 11, 6],
  [5.6, 7.4, 22],
  [4, 5, 60],
  [2.9, 3.6, 140],
  [2.1, 2.6, 400],
  [1.7, 2.1, 400],
];
/** round and closed enough to hide something */
const LIDS: readonly ThingKind[] = ['apple', 'button', 'clock', 'balloon', 'heart', 'die', 'flower', 'donut', 'cupcake'];

/** Lays out the big picture from little things, side by side, and hides the ones to look for among them. */
function fillPicture(mode: ThingsMode, pic: Picture, w: number, h: number, rand: () => number) {
  const spec = SPECS[mode];
  const edge = 3;
  // the picture may be stretched a little to fill the screen
  const fit = Math.min((w - 2 * edge) / pic.w, (h - 2 * edge) / pic.h);
  const sx = Math.min((w - 2 * edge) / pic.w, fit * 1.18);
  const sy = Math.min((h - 2 * edge) / pic.h, fit * 1.18);
  const left = (w - pic.w * sx) / 2;
  const top = (h - pic.h * sy) / 2;

  const cols = Math.ceil(w / CELL);
  const rows = Math.ceil(h / CELL);
  const tones = paintPicture(pic, { cols, rows, cell: CELL }, { left, top, sx, sy });
  /** how far it is from here to the next thing or to another colour */
  const room = new Float32Array(cols * rows).fill(REACH);
  const spotAt = (i: number) => ({ x: ((i % cols) + 0.5) * CELL, y: (Math.floor(i / cols) + 0.5) * CELL });
  // every spot takes over the nearest border from its neighbours, once from the top and once from the bottom
  const border = new Int32Array(cols * rows).fill(-1);
  const learn = (i: number, steps: readonly number[]) => {
    const { x, y } = spotAt(i);
    for (const step of steps) {
      const from = i + step;
      if (from < 0 || from >= tones.length) continue;
      const near = tones[from] === tones[i] ? border[from] : from;
      if (near < 0) continue;
      const d = Math.hypot(spotAt(near).x - x, spotAt(near).y - y) - CELL / 2;
      if (d < room[i]) {
        room[i] = d;
        border[i] = near;
      }
    }
  };
  for (let i = 0; i < tones.length; i++) learn(i, [-1, -cols, -cols - 1, -cols + 1]);
  for (let i = tones.length - 1; i >= 0; i--) learn(i, [1, cols, cols + 1, cols - 1]);
  tones.forEach((tone, i) => {
    if (!tone) room[i] = -1;
  });
  /** the biggest body still to come; farther away nobody needs to know about a new thing */
  let reach = REACH;
  const block = (x: number, y: number, r: number) => {
    const far = r + reach;
    const c1 = Math.min(cols - 1, Math.floor((x + far) / CELL));
    const r1 = Math.min(rows - 1, Math.floor((y + far) / CELL));
    for (let row = Math.max(0, Math.floor((y - far) / CELL)); row <= r1; row++)
      for (let col = Math.max(0, Math.floor((x - far) / CELL)); col <= c1; col++) {
        const dx = (col + 0.5) * CELL - x;
        const dy = (row + 0.5) * CELL - y;
        const d = Math.sqrt(dx * dx + dy * dy) - r;
        const i = row * cols + col;
        if (d < room[i]) room[i] = d;
      }
  };
  const cellAt = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : Math.floor(y / CELL) * cols + Math.floor(x / CELL));

  const items: CollageItem[] = [];
  const put = (it: Omit<CollageItem, 'id' | 'found'>) => {
    const item = { ...it, id: items.length + 1, found: false };
    items.push(item);
    for (const [x, y, r] of bodyOf(item)) block(x, y, r);
    return item;
  };
  for (const f of pic.fixed) put({ kind: f.kind, tone: f.tone, x: left + f.x * sx, y: top + f.y * sy, r: f.r * fit, rot: f.rot ?? 0 });

  const fits = (it: Pick<CollageItem, 'kind' | 'x' | 'y' | 'r' | 'rot'>) =>
    bodyOf(it).every(([x, y, r]) => {
      const i = cellAt(x, y);
      return i >= 0 && room[i] >= r + GAP;
    });
  const spots = shuffle(
    tones.flatMap((tone, i) => (tone ? [i] : [])),
    rand,
  );
  // several of the same thing need a colour with enough room for all of them
  const area = new Map<ToneId, number>();
  for (const i of spots) area.set(tones[i] as ToneId, (area.get(tones[i] as ToneId) ?? 0) + 1);
  const wide = new Set([...area].filter(([, n]) => n >= Math.max(...area.values()) * 0.5).map(([tone]) => tone));
  const turn = () => (rand() - 0.5) * 1.5;

  const kinds = shuffle(
    THING_KINDS.filter((k) => !pic.fixed.some((f) => f.kind === k)),
    rand,
  );
  const groups = mode === 'dig' ? GROUPS_DIG : GROUPS;
  const fillers = kinds.slice(groups);

  // the things to look for come first: in all sizes and far from each other
  const chosen: CollageItem[] = [];
  const targets: SearchTarget[] = [];
  for (const kind of kinds.slice(0, groups)) {
    const total = targets.length ? 1 : spec.first;
    let tone: ToneId | undefined;
    for (let n = 0; n < total; n++) {
      let item: CollageItem | undefined;
      for (let r = spec.sizes[chosen.length], apart = 30; !item; r = Math.max(apart > 5 ? 3.2 : 0, r * 0.94), apart *= 0.9)
        for (const i of spots) {
          // several of the same thing have the same colour, as shown above the picture
          if (tone ? tones[i] !== tone : total > 1 && !wide.has(tones[i] as ToneId)) continue;
          const it = { kind, ...spotAt(i), r, rot: turn() };
          if (chosen.some((c) => Math.hypot(c.x - it.x, c.y - it.y) < apart) || !fits(it)) continue;
          tone = tones[i] as ToneId;
          item = put({ ...it, tone });
          break;
        }
      chosen.push(item);
    }
    targets.push({ kind, tone: tone as ToneId, total, found: 0 });
  }

  for (const [min, max, most] of SIZES) {
    let left = most;
    reach = max + 1;
    for (const i of spots) {
      if (left <= 0) break;
      if (room[i] < min * 0.3) continue;
      for (let k = 0; k < (max < 4 ? 12 : 5); k++) {
        const it = { kind: fillers[Math.floor(rand() * fillers.length)], ...spotAt(i), r: min + rand() * (max - min), rot: turn() };
        if (!fits(it)) continue;
        // the same thing should not lie next to itself
        if (items.some((o) => o.kind === it.kind && Math.hypot(o.x - it.x, o.y - it.y) < max * 2 + o.r)) continue;
        put({ ...it, tone: tones[i] as ToneId });
        left--;
        break;
      }
    }
  }

  // in the third picture big things lie on top: every second one looked for is under one of them, others hide nothing
  if (mode === 'dig') {
    const hidden = chosen.filter((c, i) => i % 2 === 0 && c.r <= 5);
    const open = chosen.filter((c) => !hidden.includes(c));
    const lids: CollageItem[] = [];
    const lay = (x: number, y: number, r: number, tone: ToneId) => {
      const names = LIDS.filter((k) => fillers.includes(k));
      lids.push({
        id: items.length + lids.length + 1,
        kind: names[lids.length % names.length],
        x,
        y,
        r,
        rot: turn() / 2,
        tone,
        loose: true,
        found: false,
      });
    };
    for (const c of hidden) lay(c.x, c.y, Math.max(9.5, c.r * 2.1), c.tone);
    for (const i of spots) {
      if (lids.length >= 11) break;
      const { x, y } = spotAt(i);
      const r = 8 + rand() * 3;
      if (lids.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + r)) continue;
      if (open.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + r)) continue;
      lay(x, y, r, tones[i] as ToneId);
    }
    items.push(...lids);
  }
  return { items, targets };
}

function openPicture(stage: number, w: number, h: number, before: readonly PictureId[], rand: () => number) {
  const mode = THINGS_MODES[(stage - 1) % THINGS_MODES.length];
  const pic = choosePicture(w / h, before, rand);
  const { items, targets } = fillPicture(mode, pic, w, h, rand);
  return {
    stage,
    mode,
    picture: pic.id,
    seen: [...before, pic.id],
    items,
    targets,
    stageFound: 0,
    stageGoal: targets.reduce((sum, tg) => sum + tg.total, 0),
    hintItemId: null,
    stageComplete: false,
  };
}

export function newThingsGame(aspect = 10 / 7, rand = Math.random, stage = 1): ThingsGame {
  const { w, h } = thingsWorld(aspect);
  return { w, h, score: 0, combo: 0, bestCombo: 0, totalFound: 0, hintsUsed: 0, ...openPicture(stage, w, h, [], rand) };
}

/** The next picture of the round; score and combo go on. */
export function advanceThingsStage(prev: ThingsGame, rand = Math.random): ThingsGame {
  return { ...prev, ...openPicture(prev.stage + 1, prev.w, prev.h, prev.seen, rand) };
}

/** What is being looked for right now. */
export function visibleTargets(g: ThingsGame): SearchTarget[] {
  return g.targets.filter((tg) => tg.found < tg.total).slice(0, VISIBLE_SLOTS);
}

/** A tap at world coordinates, `seconds` after the last find (or the start of the picture). */
export function tapThing(prev: ThingsGame, x: number, y: number, seconds = Infinity): ThingsTapResult {
  if (prev.stageComplete) return { kind: 'miss', game: prev, x, y };
  const active = new Set(visibleTargets(prev).map((tg) => tg.kind));
  let chosen: CollageItem | null = null;
  let best = Infinity;
  prev.items.forEach((item, i) => {
    if (item.found || !active.has(item.kind)) return;
    // big things can be touched all over, tiny ones generously around them
    const d = Math.min(Math.hypot(item.x - x, item.y - y) - 5.6, ...bodyOf(item).map(([bx, by, r]) => Math.hypot(bx - x, by - y) - r - 1));
    if (d < best && d <= 0 && visibleShare(prev.items, i) >= SEEN) {
      best = d;
      chosen = item;
    }
  });
  const hit = chosen as CollageItem | null;
  if (!hit) return { kind: 'miss', game: { ...prev, combo: 0, score: Math.max(0, prev.score - MISS_COST) }, x, y };

  const combo = prev.combo + 1;
  const points = 100 + Math.min(8, combo - 1) * 25 + quickBonus(seconds);
  const stageFound = prev.stageFound + 1;
  const stageComplete = stageFound >= prev.stageGoal;
  const stageBonus = stageComplete ? 250 * prev.stage : 0;
  return {
    kind: 'found',
    item: hit,
    points,
    stageComplete,
    stageBonus,
    game: {
      ...prev,
      items: prev.items.map((it) => (it.id === hit.id ? { ...it, found: true } : it)),
      targets: prev.targets.map((tg) => (tg.kind === hit.kind ? { ...tg, found: tg.found + 1 } : tg)),
      score: prev.score + points + stageBonus,
      combo,
      bestCombo: Math.max(prev.bestCombo, combo),
      totalFound: prev.totalFound + 1,
      stageFound,
      hintItemId: prev.hintItemId === hit.id ? null : prev.hintItemId,
      stageComplete,
    },
  };
}

/** Shows one of the things looked for. */
export function requestHint(prev: ThingsGame): { game: ThingsGame; item: CollageItem | null } {
  const wanted = prev.stageComplete ? undefined : visibleTargets(prev)[0];
  const item = wanted && prev.items.find((it) => !it.found && it.kind === wanted.kind);
  if (!item) return { game: prev, item: null };
  return {
    item,
    game: {
      ...prev,
      combo: 0,
      score: Math.max(0, prev.score - THINGS_HINT_COST),
      hintsUsed: prev.hintsUsed + 1,
      hintItemId: item.id,
    },
  };
}

/** how far around the finger things give way */
export const HAND = 4;

/** The same with a tap: everything around the spot is nudged outwards. */
export function nudge(prev: ThingsGame, x: number, y: number): ThingsGame {
  let g = prev;
  for (let i = 0; i < 12; i++) {
    const a = (i / 6) * Math.PI * 2;
    g = rummage(g, x, y, Math.cos(a) * 1.4, Math.sin(a) * 1.4);
  }
  return g;
}

/**
 * A finger moves by (dx, dy) and shoves aside the big things lying on top; the picture beneath stays as it is.
 * Nothing leaves the screen.
 */
export function rummage(prev: ThingsGame, x: number, y: number, dx: number, dy: number): ThingsGame {
  if (prev.mode !== 'dig' || prev.stageComplete) return prev;
  const step = Math.min(6, Math.hypot(dx, dy));
  if (step < 0.01) return prev;
  const items = prev.items.map((it) => {
    if (!it.loose) return it;
    const ox = it.x - x;
    const oy = it.y - y;
    const d = Math.hypot(ox, oy);
    const reach = it.r + HAND;
    if (d >= reach) return it;
    const push = step * Math.sqrt(1 - d / reach);
    // away from the finger, and a little along with it
    const len = Math.hypot(dx, dy);
    const nx = (d > 0.01 ? ox / d : -dy / len) + (dx / len) * 0.45;
    const ny = (d > 0.01 ? oy / d : dx / len) + (dy / len) * 0.45;
    return {
      ...it,
      x: Math.max(it.r * 0.6, Math.min(prev.w - it.r * 0.6, it.x + nx * push)),
      y: Math.max(it.r * 0.6, Math.min(prev.h - it.r * 0.6, it.y + ny * push)),
      rot: it.rot + ((ox * dy - oy * dx) / (reach * len)) * push * 0.05,
    };
  });
  return { ...prev, items };
}

/**
 * Rules of the search game ("Kleine Dinge / Little things"): a picture full of small things lying on top of each
 * other. A round is three pictures, and each is searched in its own way: with the eyes, with a light, with the hands.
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
/** colour variants of every thing, 0 is the usual one */
export const THING_VARIANTS = 3;

/** `pile`: just look. `dark`: only what the light touches can be seen. `dig`: half of it lies underneath. */
export type ThingsMode = 'pile' | 'dark' | 'dig';
export const THINGS_MODES: readonly ThingsMode[] = ['pile', 'dark', 'dig'];

/** The order of the items is the order they lie in: later ones cover earlier ones. */
export interface CollageItem {
  id: number;
  kind: ThingKind;
  x: number;
  y: number;
  /** Visual radius in world units */
  r: number;
  /** Rotation in radians */
  rot: number;
  variant: number;
  found: boolean;
}

export interface SearchTarget {
  kind: ThingKind;
  variant: number;
  total: number;
  found: number;
}

export interface ThingsGame {
  stage: number;
  mode: ThingsMode;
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
  /** distance between neighbours: smaller means fuller */
  spacing: number;
  minR: number;
  maxR: number;
  groups: number;
  /** how often the first thing has to be found */
  first: number;
}
const SPECS: Record<ThingsMode, ThingsSpec> = {
  pile: { spacing: 8.3, minR: 4.3, maxR: 6.6, groups: 6, first: 3 },
  dark: { spacing: 9, minR: 4.6, maxR: 6.6, groups: 6, first: 1 },
  dig: { spacing: 7.3, minR: 4.6, maxR: 7, groups: 5, first: 3 },
};

/** how much of a thing has to show for it to count as seen */
export const SEEN = 0.28;
const CLEAR = 0.62;
const BODY = 0.78;

/** Share of a thing (0..1) that no other one covers. */
export function visibleShare(items: readonly CollageItem[], index: number): number {
  const it = items[index];
  const above: CollageItem[] = [];
  for (let i = index + 1; i < items.length; i++) {
    const o = items[i];
    if (!o.found && Math.hypot(o.x - it.x, o.y - it.y) < (o.r + it.r) * BODY) above.push(o);
  }
  if (!above.length) return 1;
  let free = 0;
  let all = 0;
  for (const ring of [0, 0.4, 0.75]) {
    const n = ring === 0 ? 1 : ring === 0.4 ? 6 : 10;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const x = it.x + Math.cos(a) * it.r * ring;
      const y = it.y + Math.sin(a) * it.r * ring;
      all++;
      if (above.every((o) => Math.hypot(o.x - x, o.y - y) > o.r * BODY)) free++;
    }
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

/** Fills the whole picture and hides the things to look for: never two close together, never one of them twice too many. */
function fillPicture(mode: ThingsMode, w: number, h: number, rand: () => number): { items: CollageItem[]; targets: SearchTarget[] } {
  const spec = SPECS[mode];
  const kinds = shuffle(THING_KINDS, rand);
  const wanted = kinds.slice(0, spec.groups);
  const fillers = kinds.slice(spec.groups);

  // a loose grid covers everything evenly without looking like one
  const cols = Math.round(w / spec.spacing);
  const rows = Math.round(h / spec.spacing);
  const spots: { x: number; y: number }[] = [];
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++)
      spots.push({
        x: ((col + 0.5 + (row % 2 ? 0.25 : -0.25) + (rand() - 0.5) * 0.7) / cols) * w,
        y: ((row + 0.5 + (rand() - 0.5) * 0.7) / rows) * h,
      });

  const items: CollageItem[] = [];
  for (const spot of shuffle(spots, rand)) {
    // the same thing should not lie next to itself
    let kind = fillers[Math.floor(rand() * fillers.length)];
    for (let i = 0; i < 5 && items.some((o) => o.kind === kind && Math.hypot(o.x - spot.x, o.y - spot.y) < 24); i++)
      kind = fillers[Math.floor(rand() * fillers.length)];
    items.push({
      id: items.length + 1,
      kind,
      ...spot,
      r: spec.minR + rand() * (spec.maxR - spec.minR),
      rot: (rand() - 0.5) * 1.5,
      variant: rand() < 0.55 ? 0 : 1 + Math.floor(rand() * (THING_VARIANTS - 1)),
      found: false,
    });
  }

  const targets: SearchTarget[] = wanted.map((kind, i) => ({
    kind,
    variant: rand() < 0.5 ? 0 : 1 + Math.floor(rand() * (THING_VARIANTS - 1)),
    total: i === 0 ? spec.first : 1,
    found: 0,
  }));
  const chosen: CollageItem[] = [];
  const edge = spec.maxR;
  for (const tg of targets)
    for (let n = 0; n < tg.total; n++) {
      const free = items.filter((it) => !chosen.includes(it) && it.x > edge && it.x < w - edge && it.y > edge && it.y < h - edge);
      const apart = (it: CollageItem) => Math.min(Infinity, ...chosen.map((c) => Math.hypot(c.x - it.x, c.y - it.y)));
      // far enough from the others, else simply the one that is farthest away
      const far = free.filter((it) => apart(it) > 24);
      const item = far.length ? far[Math.floor(rand() * far.length)] : free.reduce((a, b) => (apart(b) > apart(a) ? b : a));
      item.kind = tg.kind;
      item.variant = tg.variant;
      chosen.push(item);
    }

  // looking is only fair if there is something to see; in the third picture every second one lies underneath
  chosen.forEach((item, i) => {
    items.splice(items.indexOf(item), 1);
    if (mode === 'dig' && i % 2 === 0) {
      items.unshift(item);
      const cover = items
        .filter((o) => o !== item && !chosen.includes(o))
        .sort((a, b) => Math.hypot(a.x - item.x, a.y - item.y) - Math.hypot(b.x - item.x, b.y - item.y));
      // one thing right on top, so that it is really hidden
      if (visibleShare(items, 0) >= SEEN) {
        cover[0].x = item.x + (rand() - 0.5) * 1.5;
        cover[0].y = item.y + (rand() - 0.5) * 1.5;
        cover[0].r = Math.max(cover[0].r, item.r * 1.1);
      }
      return;
    }
    let at = Math.floor(rand() * items.length);
    items.splice(at, 0, item);
    while (visibleShare(items, at) < CLEAR) {
      items.splice(at, 1);
      at = Math.min(items.length, at + 12);
      items.splice(at, 0, item);
    }
  });
  return { items, targets };
}

function openPicture(stage: number, w: number, h: number, rand: () => number) {
  const mode = THINGS_MODES[(stage - 1) % THINGS_MODES.length];
  const { items, targets } = fillPicture(mode, w, h, rand);
  return {
    stage,
    mode,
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
  return { w, h, score: 0, combo: 0, bestCombo: 0, totalFound: 0, hintsUsed: 0, ...openPicture(stage, w, h, rand) };
}

/** The next picture of the round; score and combo go on. */
export function advanceThingsStage(prev: ThingsGame, rand = Math.random): ThingsGame {
  return { ...prev, ...openPicture(prev.stage + 1, prev.w, prev.h, rand) };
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
    const d = Math.hypot(item.x - x, item.y - y);
    if (d < best && d <= Math.max(item.r * 1.15, 5.6) && visibleShare(prev.items, i) >= SEEN) {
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

/** size of the hand that rummages */
export const HAND = 13;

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
 * A finger moves by (dx, dy) and shoves aside what lies there. What is on top gives way at once, what is
 * underneath hardly moves – so digging uncovers it. Nothing leaves the picture.
 */
export function rummage(prev: ThingsGame, x: number, y: number, dx: number, dy: number): ThingsGame {
  if (prev.mode !== 'dig' || prev.stageComplete) return prev;
  const step = Math.min(6, Math.hypot(dx, dy));
  if (step < 0.01) return prev;
  const n = prev.items.length;
  const items = prev.items.map((it, i) => {
    if (it.found) return it;
    const ox = it.x - x;
    const oy = it.y - y;
    const d = Math.hypot(ox, oy);
    if (d >= HAND) return it;
    const depth = i / n;
    const push = step * 0.95 * Math.sqrt(1 - d / HAND) * (0.04 + 0.96 * depth * depth);
    // away from the finger, and a little along with it
    const len = Math.hypot(dx, dy);
    const nx = (d > 0.01 ? ox / d : -dy / len) + (dx / len) * 0.45;
    const ny = (d > 0.01 ? oy / d : dx / len) + (dy / len) * 0.45;
    return {
      ...it,
      x: Math.max(it.r * 0.6, Math.min(prev.w - it.r * 0.6, it.x + nx * push)),
      y: Math.max(it.r * 0.6, Math.min(prev.h - it.r * 0.6, it.y + ny * push)),
      rot: it.rot + ((ox * dy - oy * dx) / (HAND * len)) * push * 0.05,
    };
  });
  return { ...prev, items };
}

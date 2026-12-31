/**
 * Pure, deterministic hidden-object collage puzzle engine ("Kleine Dinge / Little Things").
 * Packs colorful illustrated items inside iconic silhouettes (Heart, Cat, Rocket, Butterfly, Tree, Whale, Owl, House, Crown, Star)
 * with progressive density, multi-item search lists, combo scoring, hints, and endless "Forever" stage progression.
 */

export const THINGS_W = 160;
export const THINGS_H = 112;

export type SilhouetteId = 'heart' | 'cat' | 'rocket' | 'butterfly' | 'tree' | 'whale' | 'owl' | 'house' | 'crown' | 'star';

export const SILHOUETTE_ORDER: readonly SilhouetteId[] = [
  'heart',
  'cat',
  'rocket',
  'butterfly',
  'tree',
  'whale',
  'owl',
  'house',
  'crown',
  'star',
];

export type ThingKind =
  | 'apple'
  | 'banana'
  | 'strawberry'
  | 'carrot'
  | 'cupcake'
  | 'donut'
  | 'icecream'
  | 'duck'
  | 'fish'
  | 'ladybug'
  | 'butterfly'
  | 'leaf'
  | 'flower'
  | 'mushroom'
  | 'sun'
  | 'moon'
  | 'key'
  | 'crown'
  | 'boat'
  | 'car'
  | 'rocket'
  | 'balloon'
  | 'umbrella'
  | 'star'
  | 'heart'
  | 'cup'
  | 'clock'
  | 'button'
  | 'pencil'
  | 'anchor';

export const THING_KINDS: readonly ThingKind[] = [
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
];

export interface CollageItem {
  id: number;
  kind: ThingKind;
  x: number;
  y: number;
  /** Visual radius in world units */
  r: number;
  /** Rotation in radians */
  rot: number;
  /** Optional color variant index (0..2) */
  variant: number;
  found: boolean;
}

export interface SearchTarget {
  kind: ThingKind;
  total: number;
  found: number;
}

export interface ThingsStageSpec {
  stage: number;
  silhouette: SilhouetteId;
  /** Target number of packed objects in the silhouette */
  itemCount: number;
  /** Distinct target groups to find in this stage */
  targetGroups: number;
  /** Maximum multiplicity per target group (1 on Stage 1, up to 3 on later stages) */
  maxPerGroup: number;
  minR: number;
  maxR: number;
}

export interface ThingsGame {
  stage: number;
  silhouette: SilhouetteId;
  items: CollageItem[];
  targets: SearchTarget[];
  /** Number of visible target rows at a time (remaining slide in as you find them) */
  visibleSlots: number;
  score: number;
  combo: number;
  bestCombo: number;
  totalFound: number;
  stageFound: number;
  stageGoal: number;
  hintsUsed: number;
  hintItemId: number | null;
  stageComplete: boolean;
  /** place in the order of shapes the round began with, so that not every round opens with the heart */
  first: number;
}

/** A round is three pictures: the same length for everybody, so results can be compared. */
export const THINGS_PICTURES = 3;
export const THINGS_SHAPES = 10;
export const MISS_COST = 30;
export const THINGS_HINT_COST = 80;
/** Up to this much extra for a find at once, melting away over this many seconds. */
const QUICK_BONUS = 100;
const QUICK_SECONDS = 10;
export const quickBonus = (seconds: number) => Math.round((QUICK_BONUS * Math.max(0, 1 - seconds / QUICK_SECONDS)) / 5) * 5;

export type ThingsTapResult =
  | { kind: 'miss'; game: ThingsGame; x: number; y: number }
  | {
      kind: 'found';
      game: ThingsGame;
      item: CollageItem;
      points: number;
      stageComplete: boolean;
      stageBonus: number;
    };

/** Every picture is a little denser than the one before. */
export function thingsStageSpec(stage: number, first = 0): ThingsStageSpec {
  const s = Math.max(1, Math.floor(stage));
  const silhouette = SILHOUETTE_ORDER[(first + s - 1) % SILHOUETTE_ORDER.length];
  return {
    stage: s,
    silhouette,
    itemCount: Math.min(115, 42 + (s - 1) * 10),
    targetGroups: Math.min(10, 5 + Math.floor((s - 1) * 0.85)),
    maxPerGroup: s === 1 ? 1 : s <= 3 ? 2 : 3,
    minR: Math.max(3.1, 4.3 - (s - 1) * 0.16),
    maxR: Math.max(5.4, 7.6 - (s - 1) * 0.25),
  };
}

function pointInPolygon(px: number, py: number, pts: readonly [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const STAR_POLY: [number, number][] = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 === 0 ? 0.96 : 0.42;
  const a = (i * Math.PI) / 5 - Math.PI / 2;
  return [Math.cos(a) * r, Math.sin(a) * r];
});

const CROWN_POLY: [number, number][] = [
  [-0.86, 0.72],
  [-0.95, -0.52],
  [-0.44, 0.08],
  [0, -0.82],
  [0.44, 0.08],
  [0.95, -0.52],
  [0.86, 0.72],
];

const HOUSE_POLY: [number, number][] = [
  [-0.95, -0.04],
  [0, -0.92],
  [0.95, -0.04],
  [0.72, -0.04],
  [0.72, 0.84],
  [-0.72, 0.84],
  [-0.72, -0.04],
];

const CAT_LEFT_EAR: [number, number][] = [
  [-0.68, -0.18],
  [-0.74, -0.92],
  [-0.18, -0.54],
];

const CAT_RIGHT_EAR: [number, number][] = [
  [0.68, -0.18],
  [0.74, -0.92],
  [0.18, -0.54],
];

/**
 * Tests whether normalized coordinates `(nx, ny)` in `[-1..1] × [-1..1]` lie inside the silhouette.
 * Used both for tight object packing and for rendering the subtle silhouette backdrop.
 */
export function insideSilhouette(shape: SilhouetteId, nx: number, ny: number): boolean {
  switch (shape) {
    case 'heart': {
      const x = nx * 1.18;
      const y = -ny * 1.18 + 0.14;
      const a = x * x + y * y - 1;
      return a * a * a - x * x * y * y * y <= 0;
    }
    case 'star':
      return pointInPolygon(nx, ny, STAR_POLY);
    case 'crown':
      return pointInPolygon(nx, ny, CROWN_POLY);
    case 'house':
      return pointInPolygon(nx, ny, HOUSE_POLY);
    case 'cat': {
      // Round cat face + two pointed ears
      const face = (nx / 0.78) ** 2 + ((ny - 0.1) / 0.72) ** 2 <= 1;
      return face || pointInPolygon(nx, ny, CAT_LEFT_EAR) || pointInPolygon(nx, ny, CAT_RIGHT_EAR);
    }
    case 'rocket': {
      // Fuselage + nose cone + left/right fins
      const body = (nx / 0.42) ** 2 + ((ny + 0.02) / 0.88) ** 2 <= 1 && ny <= 0.62;
      const leftFin = ny >= 0.12 && ny <= 0.78 && nx <= -0.22 && nx >= -0.85 && ny >= -nx * 0.9 - 0.05;
      const rightFin = ny >= 0.12 && ny <= 0.78 && nx >= 0.22 && nx <= 0.85 && ny >= nx * 0.9 - 0.05;
      return body || leftFin || rightFin;
    }
    case 'butterfly': {
      const ax = Math.abs(nx);
      const upper = ((ax - 0.48) / 0.5) ** 2 + ((ny + 0.3) / 0.48) ** 2 <= 1;
      const lower = ((ax - 0.36) / 0.4) ** 2 + ((ny - 0.34) / 0.42) ** 2 <= 1;
      const body = (nx / 0.14) ** 2 + (ny / 0.72) ** 2 <= 1;
      return upper || lower || body;
    }
    case 'tree': {
      const top = (nx / 0.54) ** 2 + ((ny + 0.44) / 0.44) ** 2 <= 1;
      const left = ((nx + 0.38) / 0.46) ** 2 + ((ny + 0.05) / 0.42) ** 2 <= 1;
      const right = ((nx - 0.38) / 0.46) ** 2 + ((ny + 0.05) / 0.42) ** 2 <= 1;
      const trunk = Math.abs(nx) <= 0.2 && ny >= 0.18 && ny <= 0.88;
      return top || left || right || trunk;
    }
    case 'whale': {
      // Plump body + swept tail fin on the right
      const body = ((nx + 0.16) / 0.76) ** 2 + ((ny - 0.08) / 0.56) ** 2 <= 1;
      const tailStem = nx >= 0.35 && nx <= 0.82 && Math.abs(ny - (0.12 - (nx - 0.35) * 0.55)) <= 0.18;
      const tailTop = ((nx - 0.76) / 0.24) ** 2 + ((ny + 0.38) / 0.28) ** 2 <= 1;
      const tailBot = ((nx - 0.82) / 0.2) ** 2 + ((ny + 0.04) / 0.22) ** 2 <= 1;
      return body || tailStem || tailTop || tailBot;
    }
    case 'owl': {
      const body = (nx / 0.68) ** 2 + ((ny - 0.14) / 0.72) ** 2 <= 1;
      const head = (nx / 0.58) ** 2 + ((ny + 0.38) / 0.42) ** 2 <= 1;
      const tuftL = ((nx + 0.42) / 0.22) ** 2 + ((ny + 0.72) / 0.22) ** 2 <= 1;
      const tuftR = ((nx - 0.42) / 0.22) ** 2 + ((ny + 0.72) / 0.22) ** 2 <= 1;
      return body || head || tuftL || tuftR;
    }
  }
}

/** Converts world playfield coordinates into normalized silhouette space `[-1..1]`. */
export function worldToSilhouette(x: number, y: number): [number, number] {
  const cx = THINGS_W / 2;
  const cy = THINGS_H / 2;
  const half = Math.min(THINGS_W * 0.45, THINGS_H * 0.45);
  return [(x - cx) / half, (y - cy) / half];
}

function shuffle<T>(arr: readonly T[], rand: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Generates a tightly packed, non-overlapping collage strictly inside the stage's silhouette.
 * Guarantees every requested search target is placed cleanly and never hidden underneath another object.
 */
export function generateCollage(spec: ThingsStageSpec, rand = Math.random): { items: CollageItem[]; targets: SearchTarget[] } {
  const cx = THINGS_W / 2;
  const cy = THINGS_H / 2;
  const half = Math.min(THINGS_W * 0.46, THINGS_H * 0.47);

  // 1. Pack non-overlapping circles inside the silhouette (largest anchor items first, then cozy smaller fillers)
  const slots: { x: number; y: number; r: number }[] = [];
  const tryPlace = (r: number, attempts: number, strictEdge = true): boolean => {
    for (let a = 0; a < attempts; a++) {
      const nx = (rand() * 2 - 1) * 0.96;
      const ny = (rand() * 2 - 1) * 0.96;
      if (!insideSilhouette(spec.silhouette, nx, ny)) continue;

      const x = cx + nx * half;
      const y = cy + ny * half;

      if (strictEdge) {
        const edgeR = (r * 0.42) / half;
        if (
          !insideSilhouette(spec.silhouette, nx - edgeR, ny) ||
          !insideSilhouette(spec.silhouette, nx + edgeR, ny) ||
          !insideSilhouette(spec.silhouette, nx, ny - edgeR) ||
          !insideSilhouette(spec.silhouette, nx, ny + edgeR)
        ) {
          continue;
        }
      }

      let collides = false;
      for (const s of slots) {
        const minDist = s.r + r + 0.4;
        if ((s.x - x) ** 2 + (s.y - y) ** 2 < minDist * minDist) {
          collides = true;
          break;
        }
      }
      if (!collides) {
        slots.push({ x, y, r });
        return true;
      }
    }
    return false;
  };

  for (let i = 0; i < spec.itemCount; i++) {
    const t = i / Math.max(1, spec.itemCount - 1);
    const targetR = spec.maxR - t * (spec.maxR - spec.minR);
    if (!tryPlace(targetR, 65, true)) {
      if (!tryPlace(Math.max(spec.minR * 0.88, targetR * 0.78), 55, true)) {
        tryPlace(spec.minR * 0.82, 45, false);
      }
    }
  }

  // Fallback guarantee on narrow silhouettes (e.g. Rocket or Star points): tuck extra small treasures into open gaps
  let guard = 0;
  while (slots.length < 24 && guard < 40) {
    guard++;
    tryPlace(spec.minR * 0.78, 120, false);
  }

  // 2. Pick distinct target kinds and their exact counts
  const kindsPool = shuffle(THING_KINDS, rand);
  const groupCount = Math.min(spec.targetGroups, Math.max(3, Math.floor(slots.length / 3)), kindsPool.length - 4);
  const targetKinds = kindsPool.slice(0, groupCount);
  const fillerKinds = kindsPool.slice(groupCount);

  const targets: SearchTarget[] = targetKinds.map((kind, idx) => {
    const count = spec.maxPerGroup > 1 && idx < Math.ceil(groupCount * 0.5) ? 1 + Math.floor(rand() * spec.maxPerGroup) : 1;
    return { kind, total: count, found: 0 };
  });

  // Cap total targets if needed so fillers always outnumber targets comfortably
  let totalTargetCount = targets.reduce((sum, tg) => sum + tg.total, 0);
  while (totalTargetCount > Math.floor(slots.length * 0.45)) {
    const multi = targets.find((tg) => tg.total > 1);
    if (!multi) break;
    multi.total -= 1;
    totalTargetCount -= 1;
  }

  // 3. Assign kinds to shuffled slots (targets distributed evenly across the silhouette)
  const shuffledSlots = shuffle(slots, rand);
  const assignedKinds: ThingKind[] = [];
  for (const tg of targets) {
    for (let k = 0; k < tg.total; k++) assignedKinds.push(tg.kind);
  }
  let fi = 0;
  while (assignedKinds.length < shuffledSlots.length) {
    assignedKinds.push(fillerKinds[fi % fillerKinds.length]);
    fi++;
  }

  const items: CollageItem[] = shuffledSlots.map((slot, idx) => ({
    id: idx + 1,
    kind: assignedKinds[idx],
    x: slot.x,
    y: slot.y,
    r: slot.r,
    rot: (rand() - 0.5) * 0.95,
    variant: idx % 3,
    found: false,
  }));

  return { items, targets };
}

export function newThingsGame(stage = 1, rand = Math.random, first = 0): ThingsGame {
  const spec = thingsStageSpec(stage, first);
  const { items, targets } = generateCollage(spec, rand);
  const stageGoal = targets.reduce((sum, tg) => sum + tg.total, 0);
  return {
    stage: spec.stage,
    silhouette: spec.silhouette,
    items,
    targets,
    visibleSlots: 4,
    score: 0,
    combo: 0,
    bestCombo: 0,
    totalFound: 0,
    stageFound: 0,
    stageGoal,
    hintsUsed: 0,
    hintItemId: null,
    stageComplete: false,
    first,
  };
}

/** Advances seamlessly to the next silhouette while preserving cumulative score & combo. */
export function advanceThingsStage(prev: ThingsGame, rand = Math.random): ThingsGame {
  const nextStage = prev.stage + 1;
  const spec = thingsStageSpec(nextStage, prev.first);
  const { items, targets } = generateCollage(spec, rand);
  const stageGoal = targets.reduce((sum, tg) => sum + tg.total, 0);
  return {
    ...prev,
    stage: spec.stage,
    silhouette: spec.silhouette,
    items,
    targets,
    stageFound: 0,
    stageGoal,
    hintItemId: null,
    stageComplete: false,
  };
}

/** Returns the active target entries currently displayed in the search bar (first N incomplete targets). */
export function visibleTargets(g: ThingsGame): SearchTarget[] {
  return g.targets.filter((tg) => tg.found < tg.total).slice(0, g.visibleSlots);
}

/** Finds the closest unfound item under world coordinates `(x, y)` with a friendly touch radius. */
export function findThingAt(g: ThingsGame, x: number, y: number): CollageItem | null {
  let best: CollageItem | null = null;
  let bestDist = Infinity;
  for (const item of g.items) {
    if (item.found) continue;
    const hitR = Math.max(item.r * 1.18, 5.2);
    const d = Math.hypot(item.x - x, item.y - y);
    if (d <= hitR && d < bestDist) {
      bestDist = d;
      best = item;
    }
  }
  return best;
}

/** A tap at world coordinates, `seconds` after the last find (or the start of the picture). */
export function tapThing(prev: ThingsGame, x: number, y: number, seconds = Infinity): ThingsTapResult {
  if (prev.stageComplete) return { kind: 'miss', game: prev, x, y };

  const activeKinds = new Set(visibleTargets(prev).map((tg) => tg.kind));

  // Prefer an exact/close active target if two objects sit near the tap point
  let chosen: CollageItem | null = null;
  let bestTargetDist = Infinity;
  for (const item of prev.items) {
    if (item.found || !activeKinds.has(item.kind)) continue;
    const hitR = Math.max(item.r * 1.24, 5.8);
    const d = Math.hypot(item.x - x, item.y - y);
    if (d <= hitR && d < bestTargetDist) {
      bestTargetDist = d;
      chosen = item;
    }
  }

  if (!chosen) {
    return {
      kind: 'miss',
      game: { ...prev, combo: 0, score: Math.max(0, prev.score - MISS_COST) },
      x,
      y,
    };
  }

  const nextCombo = prev.combo + 1;
  const bestCombo = Math.max(prev.bestCombo, nextCombo);
  const points = 100 + Math.min(8, nextCombo - 1) * 25 + quickBonus(seconds);

  const items = prev.items.map((it) => (it.id === chosen.id ? { ...it, found: true } : it));
  const targets = prev.targets.map((tg) => (tg.kind === chosen.kind ? { ...tg, found: tg.found + 1 } : tg));
  const stageFound = prev.stageFound + 1;
  const stageComplete = stageFound >= prev.stageGoal;
  const stageBonus = stageComplete ? 250 * prev.stage : 0;

  return {
    kind: 'found',
    item: chosen,
    points,
    stageComplete,
    stageBonus,
    game: {
      ...prev,
      items,
      targets,
      score: prev.score + points + stageBonus,
      combo: nextCombo,
      bestCombo,
      totalFound: prev.totalFound + 1,
      stageFound,
      hintItemId: prev.hintItemId === chosen.id ? null : prev.hintItemId,
      stageComplete,
    },
  };
}

/** Highlights one currently sought, unfound item to help the player without frustration. */
export function requestHint(prev: ThingsGame): { game: ThingsGame; item: CollageItem | null } {
  if (prev.stageComplete) return { game: prev, item: null };
  const active = visibleTargets(prev);
  if (active.length === 0) return { game: prev, item: null };
  const targetKind = active[0].kind;
  const candidate = prev.items.find((it) => !it.found && it.kind === targetKind) ?? null;
  if (!candidate) return { game: prev, item: null };
  return {
    item: candidate,
    game: {
      ...prev,
      combo: 0,
      score: Math.max(0, prev.score - THINGS_HINT_COST),
      hintsUsed: prev.hintsUsed + 1,
      hintItemId: candidate.id,
    },
  };
}

/* Gem row (a match-three principle): swap two neighbours; three or more equal in a row or column vanish. */

export const SIZE = 8;
export const KINDS = 6;
export const GEM_MOVES_PER_LEVEL = 12;

/**
 * What a level asks for: a number of gems of one kind, marked places to clear, or power gems to set off.
 * All of them have to be done within the moves of the level.
 */
export type GemGoal =
  { kind: 'collect'; gem: number; left: number } | { kind: 'marks'; cells: number[]; left: number } | { kind: 'blast'; left: number };

export function gemGoal(level: number, rnd = Math.random): GemGoal {
  const round = Math.floor((level - 1) / 3);
  const kind = (level - 1) % 3;
  if (kind === 0) return { kind: 'collect', gem: Math.floor(rnd() * KINDS), left: 5 + round * 3 };
  if (kind === 2) return { kind: 'blast', left: 1 + Math.floor(round / 2) };
  // marks lie in the middle rows first; the corners are for those who get further
  const rim = Math.max(0, 2 - Math.floor(round / 2));
  const free: number[] = [];
  for (let y = rim; y < SIZE - rim; y++) for (let x = rim; x < SIZE - rim; x++) free.push(y * SIZE + x);
  const cells: number[] = [];
  for (let n = Math.min(free.length, 3 + round); n > 0; n--) cells.push(...free.splice(Math.floor(rnd() * free.length), 1));
  return { kind: 'marks', cells, left: cells.length };
}

/** What is left of the goal after one step of the cascade. */
export function towardsGoal(goal: GemGoal, kinds: readonly number[], cleared: ReadonlySet<number>, blasts: number): GemGoal {
  if (goal.kind === 'blast') return { ...goal, left: Math.max(0, goal.left - blasts) };
  if (goal.kind === 'marks') {
    const cells = goal.cells.filter((c) => !cleared.has(c));
    return { ...goal, cells, left: cells.length };
  }
  const got = [...cleared].filter((c) => kinds[c] === goal.gem).length;
  return { ...goal, left: Math.max(0, goal.left - got) };
}

/** Special power-up types spawned by 4+/L/T matches or cascading orbs. */
export type GemSpecial = 'row' | 'col' | 'laser' | 'orb';

/** a gem: picture, stable id (for fall glides) and optional power-up role */
export interface Gem {
  id: number;
  kind: number;
  special?: GemSpecial;
}

let nextId = 1;
const gem = (kind: number, special?: GemSpecial): Gem => ({ id: nextId++, kind, ...(special ? { special } : {}) });

export interface MatchRun {
  axis: 'h' | 'v';
  /** row index for 'h', col index for 'v' */
  line: number;
  from: number;
  to: number;
  kind: number;
}

/** Returns contiguous 3+ horizontal and vertical match runs for visual effects. */
export function findMatchRuns(kinds: number[], size = SIZE): MatchRun[] {
  const runs: MatchRun[] = [];
  for (let y = 0; y < size; y++) {
    let x = 0;
    while (x <= size - 3) {
      const k = kinds[y * size + x];
      if (k >= 0 && kinds[y * size + x + 1] === k && kinds[y * size + x + 2] === k) {
        let to = x + 2;
        while (to + 1 < size && kinds[y * size + to + 1] === k) to++;
        runs.push({ axis: 'h', line: y, from: x, to, kind: k });
        x = to + 1;
      } else {
        x++;
      }
    }
  }
  for (let x = 0; x < size; x++) {
    let y = 0;
    while (y <= size - 3) {
      const k = kinds[y * size + x];
      if (k >= 0 && kinds[(y + 1) * size + x] === k && kinds[(y + 2) * size + x] === k) {
        let to = y + 2;
        while (to + 1 < size && kinds[(to + 1) * size + x] === k) to++;
        runs.push({ axis: 'v', line: x, from: y, to, kind: k });
        y = to + 1;
      } else {
        y++;
      }
    }
  }
  return runs;
}

/** all cells that are part of a row or column of three or more */
export function findMatches(kinds: number[], size = SIZE): Set<number> {
  const out = new Set<number>();
  for (const r of findMatchRuns(kinds, size)) {
    for (let pos = r.from; pos <= r.to; pos++) {
      out.add(r.axis === 'h' ? r.line * size + pos : pos * size + r.line);
    }
  }
  return out;
}

export const adjacent = (a: number, b: number, size = SIZE) =>
  (Math.abs(a - b) === 1 && Math.floor(a / size) === Math.floor(b / size)) || Math.abs(a - b) === size;

export function swapped<T>(arr: T[], a: number, b: number): T[] {
  const out = [...arr];
  [out[a], out[b]] = [out[b], out[a]];
  return out;
}

/** a swap that would make a match or fire a multicolor orb */
export function findMove(kinds: number[], size = SIZE, board?: readonly Gem[]): [number, number] | null {
  for (let i = 0; i < size * size; i++)
    for (const j of [i + 1, i + size]) {
      if (j >= size * size || !adjacent(i, j, size)) continue;
      if (board && (board[i]?.special === 'orb' || board[j]?.special === 'orb')) return [i, j];
      if (findMatches(swapped(kinds, i, j), size).size) return [i, j];
    }
  return null;
}

/** a fresh board without matches and with at least one possible move */
export function newBoard(rnd = Math.random, size = SIZE): Gem[] {
  for (;;) {
    const kinds: number[] = [];
    for (let i = 0; i < size * size; i++) {
      let k: number;
      do k = Math.floor(rnd() * KINDS);
      while (
        (i % size >= 2 && kinds[i - 1] === k && kinds[i - 2] === k) ||
        (i >= 2 * size && kinds[i - size] === k && kinds[i - 2 * size] === k)
      );
      kinds.push(k);
    }
    if (findMove(kinds, size)) return kinds.map((k) => gem(k));
  }
}

export interface GemRayFx {
  type: 'line-h' | 'line-v' | 'laser' | 'orb';
  fromIdx: number;
  toIndices: number[];
  colorKind: number;
}

function runIndices(r: MatchRun, size = SIZE): number[] {
  const out: number[] = [];
  for (let pos = r.from; pos <= r.to; pos++) out.push(r.axis === 'h' ? r.line * size + pos : pos * size + r.line);
  return out;
}

/**
 * Resolves a match step (or direct orb swap) including special power-up creation,
 * adjacent multicolor-orb detonation, chain-reaction row/col/laser sweeps and laser rays.
 */
export function resolveGemStep(
  board: Gem[],
  runs: MatchRun[],
  opts?: { pivots?: number[]; directOrb?: { orbIdx: number; targetKind: number; pairIdx?: number }; rnd?: () => number; size?: number },
): {
  removed: Set<number>;
  spawned: Map<number, Gem>;
  rays: GemRayFx[];
  hadSpecial: boolean;
} {
  const size = opts?.size ?? SIZE;
  const rnd = opts?.rnd ?? Math.random;
  const pivots = new Set(opts?.pivots ?? []);
  const removed = new Set<number>();
  const spawned = new Map<number, Gem>();
  const rays: GemRayFx[] = [];
  const queue: { idx: number; targetKind?: number }[] = [];
  const triggered = new Set<number>();

  const enqueue = (idx: number, targetKind?: number) => {
    if (triggered.has(idx)) return;
    const g = board[idx];
    if (!g?.special) return;
    triggered.add(idx);
    queue.push({ idx, targetKind });
  };

  if (opts?.directOrb) {
    removed.add(opts.directOrb.orbIdx);
    if (opts.directOrb.pairIdx !== undefined) removed.add(opts.directOrb.pairIdx);
    enqueue(opts.directOrb.orbIdx, opts.directOrb.targetKind);
  }

  // Collect matched cells and decide which special gem spawns from 4+ / T / L runs
  const matchedByCell = new Map<number, MatchRun[]>();
  for (const r of runs) {
    for (const idx of runIndices(r, size)) {
      removed.add(idx);
      const list = matchedByCell.get(idx) ?? [];
      list.push(r);
      matchedByCell.set(idx, list);
    }
  }

  // Detect T / L intersections -> spawn Wild Laser gem at junction
  const claimed = new Set<number>();
  for (const [idx, list] of matchedByCell) {
    const hasH = list.some((r) => r.axis === 'h');
    const hasV = list.some((r) => r.axis === 'v');
    if (hasH && hasV && !board[idx].special) {
      spawned.set(idx, gem(list[0].kind, 'laser'));
      claimed.add(idx);
    }
  }

  // Detect 5+ runs (Multicolor Orb) and 4-runs (Row / Column line blast)
  for (const r of runs) {
    const len = r.to - r.from + 1;
    if (len < 4) continue;
    const cells = runIndices(r, size);
    if (cells.some((c) => claimed.has(c))) continue;
    const target = cells.find((c) => pivots.has(c)) ?? cells[Math.floor(cells.length / 2)];
    if (board[target]?.special) continue;
    const sp: GemSpecial = len >= 5 ? 'orb' : r.axis === 'h' ? 'row' : 'col';
    spawned.set(target, gem(r.kind, sp));
    for (const c of cells) claimed.add(c);
  }

  // Multicolor orbs sitting adjacent to a completed match also detonate automatically
  const baseMatched = [...removed];
  for (const mIdx of baseMatched) {
    const mx = mIdx % size;
    const my = Math.floor(mIdx / size);
    const matchedKind = board[mIdx].kind;
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      const nx = mx + dx;
      const ny = my + dy;
      if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
      const nIdx = ny * size + nx;
      if (board[nIdx]?.special === 'orb') {
        removed.add(nIdx);
        enqueue(nIdx, matchedKind);
      }
    }
  }

  // Enqueue any special gems directly inside matched cells
  for (const mIdx of baseMatched) {
    if (board[mIdx]?.special) enqueue(mIdx, board[mIdx].kind);
  }

  // Resolve power-up explosions and cascade triggers
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const g = board[cur.idx];
    if (!g?.special) continue;
    const cx = cur.idx % size;
    const cy = Math.floor(cur.idx / size);

    const blast = (bIdx: number, kindHint?: number) => {
      if (spawned.has(bIdx)) spawned.delete(bIdx);
      const firstHit = !removed.has(bIdx);
      removed.add(bIdx);
      if (board[bIdx]?.special && !triggered.has(bIdx)) {
        enqueue(bIdx, kindHint ?? board[bIdx].kind);
      }
      return firstHit;
    };

    if (g.special === 'row') {
      const toIndices: number[] = [];
      for (let x = 0; x < size; x++) {
        const ti = cy * size + x;
        toIndices.push(ti);
        blast(ti, g.kind);
      }
      rays.push({ type: 'line-h', fromIdx: cur.idx, toIndices, colorKind: g.kind });
    } else if (g.special === 'col') {
      const toIndices: number[] = [];
      for (let y = 0; y < size; y++) {
        const ti = y * size + cx;
        toIndices.push(ti);
        blast(ti, g.kind);
      }
      rays.push({ type: 'line-v', fromIdx: cur.idx, toIndices, colorKind: g.kind });
    } else if (g.special === 'laser') {
      const toIndices: number[] = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx >= 0 && nx < size && ny >= 0 && ny < size) blast(ny * size + nx, g.kind);
        }
      }
      const candidates: number[] = [];
      for (let i = 0; i < board.length; i++) {
        if (!removed.has(i) && i !== cur.idx) candidates.push(i);
      }
      for (let k = 0; k < 5 && candidates.length > 0; k++) {
        const pick = Math.floor(rnd() * candidates.length);
        const ti = candidates.splice(pick, 1)[0];
        toIndices.push(ti);
        blast(ti, g.kind);
      }
      rays.push({ type: 'laser', fromIdx: cur.idx, toIndices, colorKind: g.kind });
    } else if (g.special === 'orb') {
      const targetKind = cur.targetKind ?? g.kind;
      const toIndices: number[] = [];
      // Clear 3x3 around the orb + every gem matching targetKind across the board
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx >= 0 && nx < size && ny >= 0 && ny < size) blast(ny * size + nx, targetKind);
        }
      }
      for (let i = 0; i < board.length; i++) {
        if (board[i].kind === targetKind && i !== cur.idx) {
          toIndices.push(i);
          blast(i, targetKind);
        }
      }
      rays.push({ type: 'orb', fromIdx: cur.idx, toIndices, colorKind: targetKind });
    }
  }

  // Keep cells where a new special gem spawned (only if not destroyed by a chain blast)
  for (const idx of spawned.keys()) removed.delete(idx);

  return { removed, spawned, rays, hadSpecial: triggered.size > 0 };
}

/**
 * Removes the matched cells, transforms spawned special gems in place, lets gems above fall down,
 * and fills gaps from the top.
 */
export function collapse(
  board: Gem[],
  removed: Set<number>,
  rnd = Math.random,
  size = SIZE,
  spawned?: Map<number, Gem>,
): { board: Gem[]; fresh: Set<number>; drops: Map<number, number> } {
  const working = spawned && spawned.size > 0 ? board.map((g, i) => spawned.get(i) ?? g) : board;
  const out: (Gem | null)[] = [...working];
  const fresh = new Set<number>();
  const drops = new Map<number, number>();
  for (let x = 0; x < size; x++) {
    const column: { gem: Gem; oldY: number }[] = [];
    for (let y = size - 1; y >= 0; y--) {
      const i = y * size + x;
      if (!removed.has(i)) column.push({ gem: working[i], oldY: y });
    }
    const missing = size - column.length;
    for (let y = size - 1, c = 0; y >= 0; y--, c++) {
      const survivor = column[c];
      if (survivor) {
        out[y * size + x] = survivor.gem;
        const delta = y - survivor.oldY;
        if (delta > 0) drops.set(survivor.gem.id, delta);
      } else {
        const g = gem(Math.floor(rnd() * KINDS));
        fresh.add(g.id);
        out[y * size + x] = g;
        if (missing > 0) drops.set(g.id, missing);
      }
    }
  }
  return { board: out as Gem[], fresh, drops };
}

export const kindsOf = (board: readonly Gem[]) => board.map((g) => g.kind);

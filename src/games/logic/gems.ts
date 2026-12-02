/* Gem row (a match-three principle): swap two neighbours; three or more equal in a row or column vanish. */

export const SIZE = 8;
export const KINDS = 6;
export const GEM_MOVES_PER_LEVEL = 12;

/** Cumulative target score needed to advance past `level` (snappy Level 1 for fast highscores). */
export function gemLevelTarget(level: number): number {
  let target = 0;
  for (let i = 1; i <= level; i++) {
    target += 250 + (i - 1) * 140;
  }
  return target;
}

/** a gem: picture and a stable id (so it can glide when gems fall) */
export interface Gem {
  id: number;
  kind: number;
}

let nextId = 1;
const gem = (kind: number): Gem => ({ id: nextId++, kind });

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

/** a swap that would make a match, if there is one (also used as a hint) */
export function findMove(kinds: number[], size = SIZE): [number, number] | null {
  for (let i = 0; i < size * size; i++)
    for (const j of [i + 1, i + size]) {
      if (j >= size * size || !adjacent(i, j, size)) continue;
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
    if (findMove(kinds, size)) return kinds.map(gem);
  }
}

/**
 * Removes the matched cells, lets the gems above fall down and fills the gaps from the top.
 * `fresh` = ids of the new gems; `drops` = number of rows each falling gem travels down.
 */
export function collapse(
  board: Gem[],
  removed: Set<number>,
  rnd = Math.random,
  size = SIZE,
): { board: Gem[]; fresh: Set<number>; drops: Map<number, number> } {
  const out: (Gem | null)[] = [...board];
  const fresh = new Set<number>();
  const drops = new Map<number, number>();
  for (let x = 0; x < size; x++) {
    const column: { gem: Gem; oldY: number }[] = [];
    for (let y = size - 1; y >= 0; y--) {
      const i = y * size + x;
      if (!removed.has(i)) column.push({ gem: board[i], oldY: y });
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

export const kindsOf = (board: Gem[]) => board.map((g) => g.kind);

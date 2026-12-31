/* Minefield: open fields, avoid mines. The mines are laid after the first tap, never around it. */

export interface Field {
  mine: boolean;
  /** mines around */
  n: number;
  open: boolean;
  flag: boolean;
}

export interface Level {
  id: 'easy' | 'medium' | 'hard';
  w: number;
  h: number;
  mines: number;
}

export const LEVELS: Level[] = [
  { id: 'easy', w: 9, h: 9, mines: 10 },
  { id: 'medium', w: 14, h: 10, mines: 24 },
  { id: 'hard', w: 18, h: 12, mines: 42 },
];

export function neighbours(i: number, w: number, h: number): number[] {
  const x = i % w;
  const y = Math.floor(i / w);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) out.push(ny * w + nx);
    }
  return out;
}

export const emptyField = (w: number, h: number): Field[] =>
  Array.from({ length: w * h }, () => ({ mine: false, n: 0, open: false, flag: false }));

/** Lays the mines – none on the first tapped field and its neighbours, so the game starts with an opening. */
export function layMines(w: number, h: number, count: number, safe: number, rnd = Math.random): Field[] {
  const keepFree = new Set([safe, ...neighbours(safe, w, h)]);
  const candidates = Array.from({ length: w * h }, (_, i) => i).filter((i) => !keepFree.has(i));
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  return withMines(w, h, new Set(candidates.slice(0, count)));
}

/** Lays the mines at the given places. */
function withMines(w: number, h: number, mines: ReadonlySet<number>): Field[] {
  return Array.from({ length: w * h }, (_, i) => ({
    mine: mines.has(i),
    n: neighbours(i, w, h).filter((j) => mines.has(j)).length,
    open: false,
    flag: false,
  }));
}

/**
 * Plays the field by pure logic, starting at `start`. Returns the fields that stay unknown: none means
 * that nobody ever has to guess.
 */
export function unsolved(fields: Field[], w: number, h: number, start: number): { unknown: number[]; edge: Set<number> } {
  const around = fields.map((_, i) => neighbours(i, w, h));
  const state = new Int8Array(fields.length); // 0 unknown, 1 open, 2 surely a mine
  let left = fields.filter((f) => f.mine).length;
  let closed = fields.length;
  const openUp = (first: number) => {
    const todo = [first];
    while (todo.length) {
      const i = todo.pop()!;
      if (state[i]) continue;
      state[i] = 1;
      closed--;
      if (fields[i].n === 0) todo.push(...around[i]);
    }
  };
  const mark = (i: number) => {
    if (state[i]) return;
    state[i] = 2;
    closed--;
    left--;
  };
  openUp(start);
  for (let moved = true; moved && closed > 0;) {
    moved = false;
    /** what each open number still says: so many mines among these fields */
    const says = new Map<number, { cells: number[]; mines: number }>();
    for (let i = 0; i < fields.length; i++) {
      if (state[i] !== 1 || !fields[i].n) continue;
      const cells = around[i].filter((j) => !state[j]);
      if (!cells.length) continue;
      const mines = fields[i].n - around[i].filter((j) => state[j] === 2).length;
      if (mines === 0) cells.forEach(openUp);
      else if (mines === cells.length) cells.forEach(mark);
      else {
        says.set(i, { cells, mines });
        continue;
      }
      moved = true;
    }
    if (moved) continue;
    // two numbers side by side: what one has more than the other must lie in the fields only it can see
    for (const [i, a] of says) {
      const x = i % w;
      const y = Math.floor(i / w);
      for (let ny = Math.max(0, y - 2); ny <= Math.min(h - 1, y + 2) && !moved; ny++)
        for (let nx = Math.max(0, x - 2); nx <= Math.min(w - 1, x + 2) && !moved; nx++) {
          const b = says.get(ny * w + nx);
          if (!b || b === a) continue;
          const onlyA = a.cells.filter((c) => !b.cells.includes(c));
          if (!onlyA.length || a.mines - b.mines !== onlyA.length) {
            // everything b counts lies inside a and is all there is: the rest of a is free
            if (onlyA.length && a.mines === b.mines && b.cells.every((c) => a.cells.includes(c))) {
              onlyA.forEach(openUp);
              moved = true;
            }
            continue;
          }
          const onlyB = b.cells.filter((c) => !a.cells.includes(c));
          onlyA.forEach(mark);
          onlyB.forEach(openUp);
          moved = true;
        }
      if (moved) break;
    }
    if (!moved && closed > 0 && (left === 0 || left === closed)) {
      for (let i = 0; i < fields.length; i++) if (!state[i]) (left === 0 ? openUp : mark)(i);
    }
  }
  const unknown: number[] = [];
  const edge = new Set<number>();
  for (let i = 0; i < fields.length; i++) {
    if (state[i]) continue;
    unknown.push(i);
    if (around[i].some((j) => state[j] === 1)) edge.add(i);
  }
  return { unknown, edge };
}

/**
 * Lays the mines so that logic alone is enough. Where a corner would come down to luck, one of its mines
 * moves elsewhere, until nothing is left to guess.
 */
export function laySolvable(w: number, h: number, count: number, safe: number, rnd = Math.random): Field[] {
  const keepFree = new Set([safe, ...neighbours(safe, w, h)]);
  const pick = (list: number[]) => list[Math.floor(rnd() * list.length)];
  let fields = layMines(w, h, count, safe, rnd);
  for (let round = 0; round < 40; round++) {
    for (let fix = 0; fix < 25; fix++) {
      const { unknown, edge } = unsolved(fields, w, h, safe);
      if (!unknown.length) return fields;
      const from = pick(unknown.filter((i) => fields[i].mine && (edge.has(i) || !edge.size)));
      const free = fields.flatMap((f, i) => (f.mine || keepFree.has(i) ? [] : [i]));
      const calm = free.filter((i) => !edge.has(i));
      const to = pick(calm.length ? calm : free);
      if (from === undefined || to === undefined) break;
      const mines = new Set(fields.flatMap((f, i) => (f.mine ? [i] : [])));
      mines.delete(from);
      mines.add(to);
      fields = withMines(w, h, mines);
    }
    fields = layMines(w, h, count, safe, rnd);
  }
  return fields;
}

/**
 * Tap on an open number: once as many flags stand around it as it says, the other neighbours open.
 * `null` when the flags do not add up yet.
 */
export function openAround(fields: Field[], w: number, h: number, i: number): Field[] | null {
  const f = fields[i];
  if (!f.open || f.mine || !f.n) return null;
  const around = neighbours(i, w, h);
  const closed = around.filter((j) => !fields[j].open && !fields[j].flag);
  if (!closed.length || around.filter((j) => fields[j].flag).length !== f.n) return null;
  return closed.reduce((cur, j) => open(cur, w, h, j), fields);
}

/** How many steps the wave needs from `from` to every field that has just opened. */
export function waveFrom(before: Field[], after: Field[], w: number, from: number): Map<number, number> {
  const steps = new Map<number, number>();
  after.forEach((f, i) => {
    if (!f.open || before[i].open) return;
    steps.set(i, Math.hypot((i % w) - (from % w), Math.floor(i / w) - Math.floor(from / w)));
  });
  return steps;
}

/** Opens a field; empty fields (n = 0) open their neighbours as well. */
export function open(fields: Field[], w: number, h: number, start: number): Field[] {
  const next = fields.map((f) => ({ ...f }));
  const todo = [start];
  while (todo.length) {
    const i = todo.pop()!;
    const f = next[i];
    if (f.open || f.flag) continue;
    f.open = true;
    if (!f.mine && f.n === 0) todo.push(...neighbours(i, w, h).filter((j) => !next[j].open));
  }
  return next;
}

export const isWon = (fields: Field[]) => fields.every((f) => f.mine || f.open);
export const isLost = (fields: Field[]) => fields.some((f) => f.mine && f.open);

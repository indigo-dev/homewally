/*
 * Where every dashboard widget sits. Widgets the family placed by hand keep their cell per matrix
 * (a 6×3 tablet and a 2-column phone are arranged separately). All others fill the first
 * free place that fits, top to bottom and left to right, like CSS `grid-auto-flow: row dense`.
 */

export interface Box {
  w: number;
  h: number;
}

export interface Cell {
  x: number;
  y: number;
}

class Grid {
  private taken: boolean[][] = [];
  constructor(
    private cols: number,
    private rows = 0,
  ) {}
  fits(x: number, y: number, b: Box): boolean {
    if (x < 0 || y < 0 || x + b.w > this.cols) return false;
    if (this.rows && (y % this.rows) + b.h > this.rows) return false;
    for (let r = y; r < y + b.h; r++) for (let c = x; c < x + b.w; c++) if (this.taken[r]?.[c]) return false;
    return true;
  }
  take(x: number, y: number, b: Box) {
    for (let r = y; r < y + b.h; r++) {
      this.taken[r] ??= [];
      for (let c = x; c < x + b.w; c++) this.taken[r][c] = true;
    }
  }
  first(b: Box): Cell {
    for (let y = 0; ; y++) for (let x = 0; x + b.w <= this.cols; x++) if (this.fits(x, y, b)) return { x, y };
  }
}

/**
 * The cell of every box: boxes with a `pos` keep it (in list order, as long as it is free and inside
 * the grid), the others go to the first free place. Widths are clamped to the columns.
 */
export function arrange(items: (Box & { pos?: Cell })[], cols: number, rows = 0): Cell[] {
  if (rows && items.some((b) => b.h > rows)) throw new RangeError('Widget taller than a dashboard screen');
  const grid = new Grid(cols, rows);
  const boxes = items.map((b) => ({ w: Math.min(b.w, cols), h: b.h }));
  const out: (Cell | null)[] = items.map((it, i) => {
    const p = it.pos;
    if (!p || !grid.fits(p.x, p.y, boxes[i])) return null;
    grid.take(p.x, p.y, boxes[i]);
    return p;
  });
  return out.map((c, i) => {
    if (c) return c;
    const at = grid.first(boxes[i]);
    grid.take(at.x, at.y, boxes[i]);
    return at;
  });
}

/** Positions use continuous row numbers in storage. Render only occupied
 * screens, even if an old layout has a large gap or a whole screen was deleted. */
export function packScreens(items: (Box & { pos?: Cell })[], cols: number, rows: number) {
  const cells = arrange(items, cols, rows);
  const groups = new Map<number, { index: number; cell: Cell }[]>();
  cells.forEach(({ x, y }, index) => {
    const screen = rows ? Math.floor(y / rows) : 0;
    const entries = groups.get(screen) ?? [];
    entries.push({ index, cell: { x, y: rows ? y % rows : y } });
    groups.set(screen, entries);
  });
  if (!groups.size) groups.set(0, []);
  return [...groups].sort(([a], [b]) => a - b).map(([number, entries]) => ({ offset: number * rows, entries }));
}

/** number of rows the boxes use */
export const rowsOf = (boxes: Box[], cells: Cell[]) => Math.max(0, ...boxes.map((b, i) => cells[i].y + b.h));

/** free cells in the first `rows` rows */
export function freeCells(boxes: Box[], cells: Cell[], cols: number, rows: number): Cell[] {
  const grid = new Grid(cols);
  boxes.forEach((b, i) => grid.take(cells[i].x, cells[i].y, { w: Math.min(b.w, cols), h: b.h }));
  const out: Cell[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (grid.fits(x, y, { w: 1, h: 1 })) out.push({ x, y });
  return out;
}

/** can box `idx` move to `cell` without covering another box? */
export function fitsAt(boxes: Box[], cells: Cell[], idx: number, cell: Cell, cols: number): boolean {
  const grid = new Grid(cols);
  boxes.forEach((b, i) => i !== idx && grid.take(cells[i].x, cells[i].y, { w: Math.min(b.w, cols), h: b.h }));
  return grid.fits(cell.x, cell.y, { w: Math.min(boxes[idx].w, cols), h: boxes[idx].h });
}

const overlap = (a: Cell, aBox: Box, b: Cell, bBox: Box) =>
  a.x < b.x + bBox.w && b.x < a.x + aBox.w && a.y < b.y + bBox.h && b.y < a.y + aBox.h;

/**
 * All cells after box `idx` was dragged to `cell`, or null if there is no room (only with a fixed
 * number of `rows`). A free place is simply taken. Widgets that fit into the place left behind trade
 * with it. Otherwise the box goes past the ones in its way and everything below moves down.
 */
export function moveBox(items: Box[], cells: Cell[], idx: number, cell: Cell, cols: number, rows = 0): Cell[] | null {
  const boxes = items.map((b) => ({ w: Math.min(b.w, cols), h: b.h }));
  const box = boxes[idx];
  const from = cells[idx];
  if (cell.x < 0 || cell.y < 0 || cell.x + box.w > cols || (rows && cell.y + box.h > rows)) return null;
  const others = boxes.map((_, i) => i).filter((i) => i !== idx);
  const blocking = (at: Cell) => others.filter((i) => overlap(at, box, cells[i], boxes[i]));
  const inTheWay = blocking(cell);
  if (!inTheWay.length) return cells.map((c, i) => (i === idx ? cell : c));

  const inside = (i: number) =>
    cells[i].x >= cell.x && cells[i].y >= cell.y && cells[i].x + boxes[i].w <= cell.x + box.w && cells[i].y + boxes[i].h <= cell.y + box.h;
  if (!overlap(from, box, cell, box) && inTheWay.every(inside))
    return cells.map((c, i) => {
      if (i === idx) return cell;
      return inTheWay.includes(i) ? { x: c.x + from.x - cell.x, y: c.y + from.y - cell.y } : c;
    });

  // Past the widgets in the way: below them when moving down, otherwise above them.
  const down = cell.y > from.y;
  const at = { x: cell.x, y: cell.y };
  for (;;) {
    const crossed = blocking(at).filter((i) => cells[i].y < at.y || (down && at.y === cell.y));
    if (!crossed.length) break;
    at.y = down ? Math.max(...crossed.map((i) => cells[i].y + boxes[i].h)) : Math.min(...crossed.map((i) => cells[i].y));
  }
  const next = [...cells];
  next[idx] = at;
  const placed = [idx];
  for (const i of others.sort((a, b) => cells[a].y - cells[b].y || cells[a].x - cells[b].x)) {
    const c = { ...cells[i] };
    while (placed.some((p) => overlap(c, boxes[i], next[p], boxes[p]))) c.y++;
    next[i] = c;
    placed.push(i);
  }
  // Rows that only the dragged widget had used close up again.
  const used = (list: Cell[], y: number) => list.some((c, i) => c.y <= y && y < c.y + boxes[i].h);
  for (let y = from.y + box.h - 1; y >= from.y; y--) {
    if (used(next, y)) continue;
    next.forEach((c, i) => {
      if (c.y > y) next[i] = { x: c.x, y: c.y - 1 };
    });
  }
  return rows && rowsOf(boxes, next) > rows ? null : next;
}

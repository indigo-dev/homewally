/** The dashboard measures the usable area inside the app frame, in CSS pixels. */
export const GAP = 12;

export interface GridGeometry {
  cols: number;
  cellW: number;
  rowH: number;
  /** Zero leaves the phone grid vertically scrollable. */
  rows: number;
}

export function gridGeometry(width: number, height: number): GridGeometry {
  const cols = width < 560 ? 2 : width >= 840 && width > height ? 6 : 4;
  const cellW = (width - GAP * (cols - 1)) / cols;
  // A phone or a very short split window cannot fit two usable rows.
  if (cols === 2 || height < 360) return { cols, cellW, rows: 0, rowH: Math.round(Math.max(130, cellW * 0.95)) };

  // Leave room for the screen controls even when absent. Adding a widget or
  // entering edit mode must never change how many rows a screen can hold.
  const capacity = Math.floor((height - 48 + GAP) / (148 + GAP));
  const preferred = cols === 6 ? 3 : height > width ? 5 : 4;
  // On large displays add rows instead of stretching a row far beyond its width.
  const extra = Math.floor((height + GAP) / (Math.max(200, cellW * 0.95) + GAP));
  const rows = Math.min(capacity, Math.max(preferred, extra));
  return { cols, cellW, rows, rowH: (height - GAP * (rows - 1)) / rows };
}

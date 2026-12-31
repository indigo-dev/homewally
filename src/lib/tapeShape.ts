/** Where the rows of the week tape are: all the same height, except for the one that is open. */
export interface TapeShape {
  base: number;
  /** -1 = none of the rows on the tape is open */
  openIdx: number;
  openH: number;
}

export const rowTop = (s: TapeShape, i: number) => i * s.base + (s.openIdx >= 0 && i > s.openIdx ? s.openH - s.base : 0);
export const rowHeight = (s: TapeShape, i: number) => (i === s.openIdx ? s.openH : s.base);

/** The row at this scroll position. */
export function rowAt(s: TapeShape, y: number): number {
  if (s.base <= 0) return 0;
  if (s.openIdx < 0 || y < s.openIdx * s.base) return Math.max(0, Math.floor(y / s.base));
  const below = y - s.openIdx * s.base - s.openH;
  return below < 0 ? s.openIdx : s.openIdx + 1 + Math.floor(below / s.base);
}

/** The opened row stays under the finger as far as it fits, with a week in view above and below it. */
export function openRowOffset(before: number, s: TapeShape, viewH: number): number {
  const room = Math.max(0, viewH - s.openH);
  const above = Math.min(s.base, room);
  return Math.max(above, Math.min(room - s.base, before));
}

/** Geometry of the day line in "Mein Tag": everything in percent of its width. */

export interface LineSpan {
  key: string;
  start: Date;
  end: Date;
}

export interface LineBlock {
  key: string;
  left: number;
  width: number;
  /** real start and length of the event inside the block */
  barLeft: number;
  barWidth: number;
  lane: number;
}

/** Hours since the start of `day`; the day before is negative, the day after beyond 24. */
export const hourOf = (when: Date, day: Date) => (when.getTime() - day.getTime()) / 3_600_000;

/** The waking day, widened to whole hours for whoever starts earlier or ends later. */
export function lineRange(hours: readonly number[]): { from: number; to: number } {
  const real = hours.map((h) => Math.max(0, Math.min(24, h)));
  return { from: Math.floor(Math.min(7, ...real)), to: Math.ceil(Math.max(22, ...real)) };
}

export const onLine = (hour: number, { from, to }: { from: number; to: number }) =>
  Math.max(0, Math.min(100, ((hour - from) / (to - from)) * 100));

/** Puts events on the line. A short one gets at least `min` percent so that its name can be read; overlaps move to the next lane. */
export function lineBlocks(spans: readonly LineSpan[], day: Date, range: { from: number; to: number }, min = 24): LineBlock[] {
  const laneEnds: number[] = [];
  return [...spans]
    .sort((a, b) => a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime())
    .map((span) => {
      const from = onLine(hourOf(span.start, day), range);
      const to = Math.max(from, onLine(hourOf(span.end, day), range));
      const width = Math.max(min, to - from);
      const left = Math.max(0, Math.min(from, 100 - width));
      let lane = laneEnds.findIndex((end) => end <= left + 0.01);
      if (lane < 0) lane = laneEnds.length;
      laneEnds[lane] = left + width;
      const real = Math.max(1.5, to - from);
      return { key: span.key, left, width, barLeft: Math.min(from, 100 - real) - left, barWidth: real, lane };
    });
}

/** Spreads what is done along the line: where it was done, but never on top of each other. */
export function spreadTokens(at: readonly number[], gap: number): number[] {
  const step = at.length > 1 ? Math.min(gap, 100 / (at.length - 1)) : gap;
  const out: number[] = [];
  at.forEach((x, i) => out.push(Math.max(x, i ? out[i - 1] + step : 0)));
  // What was pushed over the end moves the others back.
  for (let i = out.length - 1, end = 100; i >= 0; i--, end = out[i + 1] - step) out[i] = Math.max(0, Math.min(out[i], end));
  return out;
}

import { describe, expect, it } from 'vitest';
import { analyzeCycle, defaultCycleSettings, parseYmd, type CycleDayLog } from './cycle';
import { cycleRings, nextStartRange, patternAt, ringScale, startRanges, symptomsIn, usualBleeding } from './cycleRings';
import { addDays, dayKey } from './dates';

const settings = defaultCycleSettings();
const FIRST = '2026-06-01';

/** Cycles of the given lengths from the first of June; the last start is the current cycle. */
function build(lengths: number[], day: number, extra: (start: string, i: number) => CycleDayLog[] = () => []) {
  const logs: CycleDayLog[] = [];
  let start = FIRST;
  for (let i = 0; i <= lengths.length; i++) {
    for (let d = 0; d < 4; d++) logs.push({ date: dayKey(addDays(parseYmd(start), d)), flow: 'medium' });
    logs.push(...extra(start, i));
    if (i < lengths.length) start = dayKey(addDays(parseYmd(start), lengths[i]));
  }
  const today = addDays(parseYmd(start), day - 1);
  const key = dayKey(today);
  const summary = analyzeCycle(logs, settings, today);
  return { summary, start, key, rings: cycleRings(logs, summary, key), range: nextStartRange(summary, settings, key) };
}
const headacheOn = (day: number) => (start: string) => [
  { date: dayKey(addDays(parseYmd(start), day - 1)), symptoms: ['headache' as const] },
];

describe('cycleRings', () => {
  it('puts the current cycle first and measures the earlier ones from start to start', () => {
    const { rings } = build([28, 30], 9);
    expect(rings.map((r) => [r.length, r.ongoing])).toEqual([
      [9, true],
      [30, false],
      [28, false],
    ]);
    expect(rings[1].periodLength).toBe(4);
    expect(rings[1].logs.get(1)?.flow).toBe('medium');
  });

  it('leaves a bleeding that may still go on out of the average', () => {
    const start = build([28], 1);
    const one = start.rings.map((r) => (r.ongoing ? { ...r, periodLength: 1 } : r));
    expect(usualBleeding(one)).toBe(4);
    expect(usualBleeding(one.slice(0, 1))).toBeNull();
  });

  it('keeps a gap from missing entries out of patterns and scale', () => {
    const { rings, range } = build([28, 95, 29], 5, headacheOn(10));
    expect(rings.map((r) => r.counts)).toEqual([true, true, false, true]);
    expect(patternAt(rings, 10)).toEqual({ of: 2, bleeding: 0, symptoms: [{ id: 'headache', n: 2 }] });
    expect(ringScale(rings, range)).toBeLessThan(40);
  });

  it('never grows beyond sixty days when nobody has entered anything for long', () => {
    const { rings, range } = build([28], 300);
    expect(ringScale(rings, range)).toBe(62);
  });
});

describe('nextStartRange', () => {
  it('spans the own cycles instead of naming one exact day', () => {
    const { range, start } = build([26, 31, 28], 10);
    expect(range).toMatchObject({ min: 26, max: 31, basis: 3, state: 'ahead' });
    expect(range?.from).toBe(dayKey(addDays(parseYmd(start), 26)));
    expect(range?.to).toBe(dayKey(addDays(parseYmd(start), 31)));
  });

  it('widens a span that rests on few cycles or on the setting', () => {
    expect(build([28], 3).range).toMatchObject({ min: 26, max: 30, basis: 1 });
    expect(build([], 3).range).toMatchObject({ min: 26, max: 30, basis: 0 });
  });

  it('knows whether the span is ahead, open or over', () => {
    expect(build([26, 31, 28], 26).range?.state).toBe('ahead');
    expect(build([26, 31, 28], 27).range?.state).toBe('open');
    expect(build([26, 31, 28], 32).range?.state).toBe('open');
    expect(build([26, 31, 28], 33).range?.state).toBe('past');
  });

  it('grows wider with every further cycle and stops once the span is over', () => {
    const { summary, range, start } = build([26, 31, 28], 10);
    const day = (n: number) => dayKey(addDays(parseYmd(start), n));
    expect(startRanges(summary, range)).toEqual([
      { from: day(26), to: day(31) },
      { from: day(52), to: day(62) },
      { from: day(78), to: day(93) },
    ]);
    const over = build([26, 31, 28], 40);
    expect(startRanges(over.summary, over.range)).toEqual([]);
  });

  it('says nothing without a first start', () => {
    const today = new Date(2026, 5, 10);
    expect(nextStartRange(analyzeCycle([], settings, today), settings, '2026-06-10')).toBeNull();
  });
});

describe('patternAt', () => {
  it('counts a complaint once per cycle, also one day beside', () => {
    const { rings } = build([28, 30, 27], 5, headacheOn(24));
    expect(patternAt(rings, 25)).toMatchObject({ of: 3, symptoms: [{ id: 'headache', n: 3 }] });
    expect(patternAt(rings, 27).symptoms).toEqual([]);
  });

  it('compares only with cycles that lasted that long', () => {
    const { rings } = build([26, 31, 28], 5);
    expect(patternAt(rings, 30).of).toBe(1);
    expect(patternAt(rings, 2)).toMatchObject({ of: 3, bleeding: 3 });
  });

  it('puts complaints outside of the bleeding first, then the most frequent', () => {
    const { rings } = build([28, 28], 5, (start, i) => [
      { date: dayKey(addDays(parseYmd(start), 10)), symptoms: i ? ['headache', 'skin'] : ['skin'] },
      ...[0, 1, 2].map((d) => ({ date: dayKey(addDays(parseYmd(start), d)), symptoms: ['cramps' as const] })),
    ]);
    expect(symptomsIn(rings)).toEqual(['skin', 'headache', 'cramps']);
  });
});

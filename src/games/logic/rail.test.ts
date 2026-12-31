import { describe, expect, it } from 'vitest';
import { crossed, goalFor, liveAt, mostTempting, nextInLine, RAIL_LOW, RAIL_TOP, runners } from './rail';

const points = { lena: 1420, max: 1180, papa: 940, mama: undefined };
const times = { papa: 34, lena: 48 };

describe('runners', () => {
  it('puts the best on top and keeps everybody apart, for points and for times', () => {
    const p = runners(points, false);
    expect(p.map((r) => r.id)).toEqual(['lena', 'max', 'papa']);
    expect(p[0].at).toBeCloseTo(RAIL_TOP);
    for (let i = 1; i < p.length; i++) expect(p[i - 1].at - p[i].at).toBeGreaterThanOrEqual(0.12 - 1e-9);
    expect(runners(times, true).map((r) => r.id)).toEqual(['papa', 'lena']);
  });

  it('follows the plain value in a running round', () => {
    const t = runners({ a: 30, b: 60 }, true, { even: true });
    expect(t[0].at).toBeCloseTo(0.6);
    expect(t[1].at).toBeCloseTo(RAIL_LOW);
    // steady: half way to the first mark is half the way down
    expect(1 - liveAt(15, t, true)).toBeCloseTo((1 - t[0].at) / 2);
    expect(runners({ a: 100, b: 50 }, false, { even: true })[1].at).toBeCloseTo(RAIL_TOP / 2);
  });

  it('stays on the rail with a big family and hopeless results', () => {
    const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`p${i}`, i === 0 ? 1000 : 12 - i]));
    const all = runners(many, false);
    expect(all).toHaveLength(12);
    for (const r of all) {
      expect(r.at).toBeGreaterThanOrEqual(RAIL_LOW - 1e-9);
      expect(r.at).toBeLessThanOrEqual(RAIL_TOP + 1e-9);
    }
    expect([...all].sort((a, b) => b.at - a.at)).toEqual(all);
  });
});

describe('liveAt', () => {
  it('climbs with every point and meets each rival exactly at their value', () => {
    const others = runners(points, false);
    expect(liveAt(0, others, false)).toBe(0);
    for (const o of others) expect(liveAt(o.value, others, false)).toBeCloseTo(o.at);
    let last = -1;
    for (let v = 0; v < 2200; v += 50) {
      const at = liveAt(v, others, false);
      expect(at).toBeGreaterThanOrEqual(last);
      expect(at).toBeLessThanOrEqual(1);
      last = at;
    }
  });

  it('starts on top and sinks when less is better', () => {
    const others = runners(times, true);
    expect(liveAt(0, others, true)).toBe(1);
    expect(liveAt(40, others, true)).toBeLessThan(liveAt(20, others, true));
    expect(liveAt(500, others, true)).toBeCloseTo(0.04);
  });

  it('leads at once when nobody else has played', () => {
    expect(liveAt(0, [], false)).toBe(0);
    expect(liveAt(10, [], false)).toBe(RAIL_TOP);
    expect(liveAt(10, [], true)).toBe(RAIL_TOP);
  });
});

describe('crossed', () => {
  it('names everyone passed in one jump, once, and a tie does not count', () => {
    const others = runners(points, false);
    expect(crossed(900, 940, others)).toEqual([]);
    expect(crossed(940, 1200, others)).toEqual(['papa', 'max']);
    expect(crossed(1200, 1200, others)).toEqual([]);
  });
});

describe('goalFor', () => {
  it('says what there is to win', () => {
    expect(goalFor(points, 'max', false)).toEqual({ kind: 'chase', next: 'lena', gap: 241 });
    expect(goalFor(points, 'lena', false)).toEqual({ kind: 'lead', next: 'max' });
    expect(goalFor(points, 'mama', false)).toEqual({ kind: 'missing', next: 'papa' });
    expect(goalFor(times, 'lena', true)).toEqual({ kind: 'chase', next: 'papa', gap: 15 });
    expect(goalFor({ lena: 3 }, 'lena', false)).toEqual({ kind: 'alone' });
    expect(goalFor({}, 'lena', false)).toEqual({ kind: 'first' });
  });

  it('chases somebody on the same value by one', () => {
    expect(goalFor({ a: 5, b: 5 }, 'a', false)).toEqual({ kind: 'chase', next: 'b', gap: 1 });
  });
});

describe('nextInLine and mostTempting', () => {
  it('goes round the table and leaves a single person alone', () => {
    expect(nextInLine(['a', 'b'], 'b')).toBe('a');
    expect(nextInLine(['a', 'b'], 'guest')).toBe('a');
    expect(nextInLine(['a'], 'a')).toBeUndefined();
    expect(nextInLine([], 'a')).toBeUndefined();
  });

  it('opens with the closest chase', () => {
    const games = [
      { values: { a: 100, b: 900 }, lowerIsBetter: false },
      { values: { a: 40, b: 38 }, lowerIsBetter: true },
      { values: { b: 5 }, lowerIsBetter: false },
    ];
    expect(mostTempting(games, 'a', 2)).toBe(1);
    expect(mostTempting(games, 'c', 2)).toBe(0);
    expect(mostTempting([{ values: {}, lowerIsBetter: false }], 'a', 0)).toBe(0);
  });
});

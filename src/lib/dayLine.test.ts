import { describe, expect, it } from 'vitest';
import { lineBlocks, lineRange, onLine, spreadTokens } from './dayLine';

const day = new Date(2026, 11, 28);
const at = (h: number) => new Date(2026, 11, 28, Math.floor(h), (h % 1) * 60);
const ev = (key: string, a: number, b: number) => ({ key, start: at(a), end: at(b) });

describe('day line', () => {
  it('covers the waking day and widens for early and late events', () => {
    expect(lineRange([])).toEqual({ from: 7, to: 22 });
    expect(lineRange([5.5, 23.2])).toEqual({ from: 5, to: 24 });
    // an event running through the night does not stretch the line beyond the day
    expect(lineRange([-6, 30])).toEqual({ from: 0, to: 24 });
  });

  it('keeps every event on the line and gives overlapping ones their own lane', () => {
    const range = lineRange([]);
    const blocks = lineBlocks([ev('late', 21.5, 22), ev('a', 9, 13), ev('b', 10, 11), ev('c', 14, 15)], day, range);
    expect(blocks.map((b) => [b.key, b.lane])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 0],
      ['late', 0],
    ]);
    for (const b of blocks) {
      expect(b.left).toBeGreaterThanOrEqual(0);
      expect(b.left + b.width).toBeLessThanOrEqual(100.01);
      expect(b.barLeft).toBeGreaterThanOrEqual(-0.01);
      expect(b.barLeft + b.barWidth).toBeLessThanOrEqual(b.width + 0.01);
    }
    expect(blocks[0].left).toBeCloseTo(onLine(9, range));
  });

  it('never stacks done things and never pushes them off the line', () => {
    expect(spreadTokens([10, 10, 10], 5)).toEqual([10, 15, 20]);
    expect(spreadTokens([98, 99], 5)).toEqual([95, 100]);
    const many = spreadTokens(
      Array.from({ length: 40 }, () => 50),
      6,
    );
    expect(many[0]).toBeGreaterThanOrEqual(0);
    expect(many.at(-1)).toBeLessThanOrEqual(100.01);
    expect(many.every((x, i) => i === 0 || x > many[i - 1])).toBe(true);
  });
});

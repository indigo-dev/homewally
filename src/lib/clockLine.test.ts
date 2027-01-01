import { describe, expect, it } from 'vitest';
import type { CalEvent } from '../types';
import { clockLine } from './clockLine';

const at = (h: number, m = 0, day = 14) => new Date(2027, 0, day, h, m);
const ev = (key: string, start: Date, end: Date, more: Partial<CalEvent> = {}): CalEvent => ({
  key,
  title: key,
  start,
  end,
  allDay: false,
  calendarName: '',
  memberIds: ['a'],
  ...more,
});

describe('clockLine', () => {
  it('shows 6 to 22 o’clock with the time in it', () => {
    const line = clockLine([ev('a', at(10), at(14))], at(14));
    expect(line.ticks.map((t) => t.hour)).toEqual([6, 10, 14, 18, 22]);
    expect(line.now).toBe(50);
    expect(line.blocks).toEqual([{ key: 'a', left: 25, width: 25, lane: 0, past: true, memberIds: ['a'] }]);
  });

  it('opens up to the whole day when something lies outside', () => {
    expect(clockLine([], at(23)).ticks.at(-1)?.hour).toBe(24);
    expect(clockLine([ev('late', at(21), at(1, 0, 15))], at(12)).blocks[0]).toMatchObject({ left: 87.5, width: 12.5 });
  });

  it('puts overlapping appointments into lanes and reuses free ones', () => {
    const line = clockLine([ev('a', at(8), at(12)), ev('b', at(9), at(10)), ev('c', at(12), at(13))], at(7));
    expect(line.blocks.map((b) => b.lane)).toEqual([0, 1, 0]);
    expect(line.lanes).toBe(2);
  });

  it('never needs more than three lanes', () => {
    const line = clockLine(
      ['a', 'b', 'c', 'd', 'e'].map((k) => ev(k, at(8), at(12))),
      at(7),
    );
    expect(line.lanes).toBe(3);
  });

  it('leaves out tasks, all-day entries and other days', () => {
    const list = [
      ev('todo', at(9), at(10), { sourceModuleId: 'pinboard' }),
      ev('trip', at(0), at(0, 0, 15), { allDay: true }),
      ev('tomorrow', at(9, 0, 15), at(10, 0, 15)),
    ];
    expect(clockLine(list, at(12)).blocks).toEqual([]);
  });

  it('keeps short and late appointments visible inside the line', () => {
    const [b] = clockLine([ev('s', at(21, 55), at(22))], at(12)).blocks;
    expect(b.left + b.width).toBeLessThanOrEqual(100);
    expect(b.width).toBeGreaterThan(2);
  });
});

import { describe, expect, it } from 'vitest';
import type { FlatshareNote, FlatshareRule } from './flatshare';
import { HOUR, announcements, boardNow, clashOf, levelAt, pathOf, pulledSpan, restOf, restSpans } from './flatshareLevel';

// Wednesday
const day = (d: number, h = 0, m = 0) => new Date(2026, 11, 30 + d, h, m).getTime();
const note = (id: string, level: 'quiet' | 'loud', from: number, to: number): FlatshareNote => ({
  id,
  text: id,
  color: 'amber',
  createdAt: 1,
  level,
  from,
  to,
});
const night: FlatshareRule = { id: 'r', title: 'Ruhe', body: '', emoji: '🌙', quiet: { from: '22:30', to: '07:00' } };

describe('level of the flat', () => {
  it('lists running and coming announcements and forgets past ones and plain notes', () => {
    const notes = [
      note('later', 'loud', day(1, 20), day(1, 23)),
      note('past', 'quiet', day(0, 8), day(0, 10)),
      note('running', 'quiet', day(0, 11), day(0, 14)),
      { id: 'plain', text: 'Paket', color: 'amber' as const, createdAt: 1 },
    ];
    expect(announcements(notes, day(0, 12)).map((n) => n.id)).toEqual(['running', 'later']);
    const now = boardNow(notes, [night], day(0, 12));
    expect([now.current?.id, now.next?.id, now.rest]).toEqual(['running', 'later', undefined]);
    // ends exactly now: over
    expect(announcements(notes, day(0, 14)).map((n) => n.id)).toEqual(['later']);
  });

  it('puts a request for quiet before noise when both are running', () => {
    const notes = [note('party', 'loud', day(0, 18), day(0, 23)), note('sleep', 'quiet', day(0, 20), day(0, 22))];
    expect(boardNow(notes, [], day(0, 21)).current?.id).toBe('sleep');
    expect(boardNow(notes, [], day(0, 19)).current?.id).toBe('party');
  });

  it('knows quiet hours past midnight and only before working days', () => {
    expect(boardNow([], [night], day(0, 23)).rest?.to).toBe(day(1, 7));
    expect(boardNow([], [night], day(1, 3)).rest?.from).toBe(day(0, 22, 30));
    expect(boardNow([], [night], day(1, 7)).rest).toBeUndefined();
    const week = { ...night, quiet: { from: '22:30', to: '07:00', weekdays: true } };
    // the nights to Thursday and Friday, then to Monday
    expect(restSpans([week], day(0, 12), day(5, 12)).map((r) => new Date(r.to).getDay())).toEqual([4, 5, 1]);
    const noon = { ...night, quiet: { from: '13:00', to: '15:00' } };
    expect(restSpans([noon], day(0, 0), day(1, 0))).toEqual([{ from: day(0, 13), to: day(0, 15), title: 'Ruhe' }]);
  });

  it('bends up for loud, down for quiet, and lets loud win', () => {
    const loud = { from: day(1, 20), to: day(1, 23), amount: 0.9 };
    const quiet = { from: day(1, 19), to: day(1, 22), amount: -0.85 };
    expect(levelAt(day(1, 12), [loud, quiet], [])).toBe(0);
    expect(levelAt(day(1, 21), [loud], [])).toBeCloseTo(0.9);
    expect(levelAt(day(1, 21), [quiet], [])).toBeCloseTo(-0.85);
    expect(levelAt(day(1, 21), [loud, quiet], [])).toBeCloseTo(0.9);
    const rest = levelAt(day(1, 2), [], restSpans([night], day(0, 12), day(2)));
    expect(rest).toBeLessThan(-0.2);
    expect(rest).toBeGreaterThan(-0.5);
  });

  it('names opposite plans at the same time, and quiet hours a party runs into', () => {
    const party = note('party', 'loud', day(1, 20), day(2, 0));
    const all = announcements([party, note('exam', 'quiet', day(1, 22), day(2, 8)), note('nap', 'quiet', day(1, 18), day(1, 20))], day(0));
    expect(
      clashOf(
        all.find((n) => n.id === 'party')!,
        all,
      )?.id,
    ).toBe('exam');
    expect(
      clashOf(
        all.find((n) => n.id === 'nap')!,
        all,
      ),
    ).toBeUndefined();
    const span = { from: party.from!, to: party.to! };
    expect(restOf({ ...span, level: 'loud' }, [night])?.from).toBe(day(1, 22, 30));
    expect(restOf({ ...span, level: 'quiet' }, [night])).toBeUndefined();
  });

  it('turns a pull into whole hours, never in the past or past the end', () => {
    const now = day(0, 17, 20);
    const end = day(7);
    expect(pulledSpan(day(1, 21), day(1, 21), now, end)).toEqual({ from: day(1, 20), to: day(1, 23) });
    expect(pulledSpan(day(1, 20, 30), day(2, 2), now, end)).toEqual({ from: day(1, 19), to: day(2, 2) });
    expect(pulledSpan(now, now, now, end).from).toBe(day(0, 17));
    const last = pulledSpan(end, end, now, end);
    expect(last.to).toBe(end);
    expect(last.from).toBeLessThan(last.to);
  });

  it('draws the same number of points whatever the values are', () => {
    const count = (y: () => number) => pathOf(0, 10 * HOUR, HOUR, (x) => x, y).split(/[ML]/).length;
    expect(count(() => 0)).toBe(count(() => 5));
  });
});

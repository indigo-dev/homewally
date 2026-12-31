import { afterEach, describe, expect, it } from 'vitest';
import {
  buildLeaderboard,
  currentLeaderboard,
  goalText,
  railBoard,
  scopedRecords,
  formatRecordValue,
  spokenRecordValue,
} from './leaderboard';
import { gamesRecordsStore, GUEST, monthKey, monthRecords, pruneGamesRecordsMember, submitResult, submitWin } from './store';
import { setLanguage } from '../i18n';
import type { Member } from '../types';

const member = (id: string, name: string): Member => ({ id, name, color: '#000', avatar: { type: 'initials' } });

afterEach(() => {
  setLanguage('de');
  gamesRecordsStore.restore({});
});

describe('buildLeaderboard', () => {
  const family = [member('a', 'Anna'), member('b', 'Ben'), member('c', 'Clara')];

  it('returns empty standings when no records exist', () => {
    const lb = buildLeaderboard({}, family);
    expect(lb.boards).toEqual([]);
    expect(lb.ranking).toEqual([]);
    expect(lb.champions).toEqual([]);
  });

  it('ranks higher-is-better and lower-is-better boards and awards crowns correctly', () => {
    const lb = buildLeaderboard(
      {
        gems2: { a: 1200, b: 2500 },
        paddle: { a: 4, b: 1, c: 4 },
        'tiles2:hard': { a: 95, b: 72 },
        'mines:easy': { c: 18, a: 40 },
      },
      family,
    );

    expect(lb.boards.map((b) => b.spec.key)).toEqual(['gems2', 'paddle', 'tiles2:hard', 'mines:easy']);

    // gems2: Ben (2500) > Anna (1200)
    expect(lb.boards[0].leader.playerId).toBe('b');
    expect(lb.boards[0].runnerUp?.playerId).toBe('a');

    // paddle: Anna & Clara tied at 4 wins, Ben is runner-up with 1
    expect(lb.boards[1].leaders.map((l) => l.playerId)).toEqual(['a', 'c']);
    expect(lb.boards[1].runnerUp?.playerId).toBe('b');
    expect(lb.boards[1].entries.map((e) => e.rank)).toEqual([1, 1, 3]);

    // tiles (lower is better): Ben (72s) beats Anna (95s)
    expect(lb.boards[2].leader.playerId).toBe('b');

    // mines:easy (lower is better): Clara (18s) beats Anna (40s)
    expect(lb.boards[3].leader.playerId).toBe('c');

    // Overall crowns: Ben = 2 (gems2, tiles), Clara = 2 (paddle, mines:easy), Anna = 1 (paddle)
    expect(lb.champions.map((c) => c.playerId)).toEqual(['b', 'c']);
    expect(lb.ranking.map((r) => r.rank)).toEqual([1, 1, 3]);
    expect(lb.ranking.map((r) => [r.playerId, r.crowns])).toEqual([
      ['b', 2],
      ['c', 2],
      ['a', 1],
    ]);
  });

  it('includes guest players and ignores unknown or non-finite entries', () => {
    const lb = buildLeaderboard(
      {
        gems2: { [GUEST]: 900, deleted_id: 9999, a: Number.NaN },
        'mines:hard': { deleted_id: 10 },
      },
      family,
    );
    expect(lb.boards).toHaveLength(1);
    expect(lb.boards[0].leader).toMatchObject({ playerId: GUEST, name: 'Gast', value: 900 });
    expect(lb.champions.map((c) => c.playerId)).toEqual([GUEST]);
  });
});

describe('formatRecordValue & spokenRecordValue', () => {
  it('formats and speaks times, points and wins naturally in German and English', () => {
    setLanguage('de');
    expect(formatRecordValue('time', 75)).toBe('1:15');
    expect(formatRecordValue('wins', 3)).toBe('3 Siege');
    expect(spokenRecordValue('time', 42)).toBe('42 Sekunden');
    expect(spokenRecordValue('time', 120)).toBe('2 Minuten');
    expect(spokenRecordValue('time', 61)).toBe('1 Minute 1 Sekunde');
    expect(spokenRecordValue('points', 1500)).toBe('1500 Punkte');
    expect(spokenRecordValue('wins', 1)).toBe('1 Sieg');
    expect(formatRecordValue('strokes', 14)).toBe('14 Schläge');
    expect(spokenRecordValue('strokes', 1)).toBe('1 Schlag');

    setLanguage('en');
    expect(spokenRecordValue('time', 1)).toBe('1 second');
    expect(spokenRecordValue('time', 60)).toBe('1 minute');
    expect(spokenRecordValue('time', 125)).toBe('2 minutes 5 seconds');
    expect(spokenRecordValue('points', 800)).toBe('800 points');
    expect(spokenRecordValue('wins', 2)).toBe('2 wins');
    expect(formatRecordValue('strokes', 14)).toBe('14 strokes');
  });
});

describe('pruneGamesRecordsMember', () => {
  it('removes a deleted member from all boards and cleans up empty boards', () => {
    gamesRecordsStore.restore({
      gems2: { a: 1200, b: 900 },
      tiles: { a: 80 },
      paddle: { [GUEST]: 3 },
    });

    pruneGamesRecordsMember('a');
    expect(gamesRecordsStore.get()).toEqual({
      gems2: { b: 900 },
      paddle: { [GUEST]: 3 },
    });
  });

  it('never writes new guest scores into family records', () => {
    expect(submitResult('gems2', GUEST, 9999, false)).toBe(false);
    expect(gamesRecordsStore.get().gems2?.[GUEST]).toBeUndefined();
    expect(submitResult('gems2', 'a', 1500, false)).toBe(true);
    expect(gamesRecordsStore.get().gems2?.a).toBe(1500);
  });
});

describe('records of the month', () => {
  const family = [member('a', 'Anna'), member('b', 'Ben')];
  const dec = new Date(2026, 11, 5);
  const jan = new Date(2027, 0, 1);

  it('counts beside the lasting records and starts again on the first', () => {
    gamesRecordsStore.set({ gems2: { a: 2000 } });
    expect(submitResult('gems2', 'a', 900, false, dec)).toBe(false);
    expect(gamesRecordsStore.get()).toEqual({ gems2: { a: 2000 }, 'gems2@2026-12': { a: 900 } });
    expect(submitResult('gems2', 'a', 400, false, jan)).toBe(false);
    expect(monthRecords(gamesRecordsStore.get(), '2027-01')).toEqual({ gems2: { a: 400 } });
    expect(monthRecords(gamesRecordsStore.get(), '2026-12')).toEqual({});
    expect(gamesRecordsStore.get().gems2).toEqual({ a: 2000 });
  });

  it('counts wins from zero each month and keeps the total', () => {
    gamesRecordsStore.set({ paddle: { a: 7 } });
    submitWin('paddle', 'a', dec);
    submitWin('paddle', 'a', dec);
    expect(submitWin('paddle', GUEST, dec)).toBe(false);
    expect(gamesRecordsStore.get()).toEqual({ paddle: { a: 9 }, 'paddle@2026-12': { a: 2 } });
  });

  it('never mixes a month into the lasting ranking, and forgets a removed person everywhere', () => {
    gamesRecordsStore.set({ gems2: { a: 2000 }, 'gems2@2026-12': { b: 900, a: 100 } });
    expect(buildLeaderboard(gamesRecordsStore.get(), family).boards.map((b) => b.leader.playerId)).toEqual(['a']);
    expect(buildLeaderboard(scopedRecords(gamesRecordsStore.get(), 'month', '2026-12'), family).boards[0].leader.playerId).toBe('b');
    pruneGamesRecordsMember('b');
    expect(gamesRecordsStore.get()['gems2@2026-12']).toEqual({ a: 100 });
  });

  it('shows the month as soon as somebody has played in it', () => {
    expect(currentLeaderboard({ gems2: { a: 5 } }, family).month).toBeNull();
    const now = currentLeaderboard({ gems2: { a: 5 }, [`gems2@${monthKey()}`]: { b: 3 } }, family);
    expect(now.month).not.toBeNull();
    expect(now.champions.map((c) => c.playerId)).toEqual(['b']);
  });

  it('keeps records of earlier rules to be seen, without crowns and without a place on the rail', () => {
    const lb = buildLeaderboard({ gems: { a: 9000 }, gems2: { b: 10 } }, family);
    expect(lb.boards.map((b) => [b.spec.key, !!b.spec.retired])).toEqual([
      ['gems2', false],
      ['gems', true],
    ]);
    expect(lb.ranking.map((r) => [r.playerId, r.crowns])).toEqual([['b', 1]]);
    expect(currentLeaderboard({ gems: { a: 9000 } }, family).boards).toEqual([]);
    expect(railBoard('gems', { gems: { a: 9000 } }, 'a').key).toBe('gems2');
  });

  it('compares on the board the player knows, else where most have played', () => {
    const records = { 'mines:easy': { a: 30, b: 40 }, 'mines:hard': { b: 300 } };
    expect(railBoard('mines', records, 'c').key).toBe('mines:easy');
    expect(railBoard('mines', { ...records, 'mines:hard': { c: 300 } }, 'c').key).toBe('mines:hard');
    expect(railBoard('minigolf', {}, 'c').key).toBe('minigolf2:3');
  });

  it('puts the goal into one sentence', () => {
    const name = () => 'Lena';
    expect(goalText({ kind: 'chase', next: 'l', gap: 1240 }, 'points', name)).toBe('Noch 1.240 Punkte, dann bist du an Lena vorbei.');
    expect(goalText({ kind: 'chase', next: 'l', gap: 1 }, 'strokes', name)).toBe('Ein Schlag weniger, dann bist du an Lena vorbei.');
    expect(goalText({ kind: 'first' }, 'points', name)).toContain('noch niemand');
  });
});

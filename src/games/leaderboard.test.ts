import { afterEach, describe, expect, it } from 'vitest';
import { buildLeaderboard, formatRecordValue, spokenRecordValue } from './leaderboard';
import { gamesRecordsStore, GUEST, pruneGamesRecordsMember, submitResult } from './store';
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
        gems: { a: 1200, b: 2500 },
        paddle: { a: 4, b: 1, c: 4 },
        tiles: { a: 95, b: 72 },
        'mines:easy': { c: 18, a: 40 },
      },
      family,
    );

    expect(lb.boards.map((b) => b.spec.key)).toEqual(['gems', 'paddle', 'tiles', 'mines:easy']);

    // gems: Ben (2500) > Anna (1200)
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

    // Overall crowns: Ben = 2 (gems, tiles), Clara = 2 (paddle, mines:easy), Anna = 1 (paddle)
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
        gems: { [GUEST]: 900, deleted_id: 9999, a: Number.NaN },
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
    expect(formatRecordValue('strokes', 14)).toBe('14 Züge');
    expect(spokenRecordValue('strokes', 1)).toBe('1 Zug');

    setLanguage('en');
    expect(spokenRecordValue('time', 1)).toBe('1 second');
    expect(spokenRecordValue('time', 60)).toBe('1 minute');
    expect(spokenRecordValue('time', 125)).toBe('2 minutes 5 seconds');
    expect(spokenRecordValue('points', 800)).toBe('800 points');
    expect(spokenRecordValue('wins', 2)).toBe('2 wins');
    expect(formatRecordValue('strokes', 14)).toBe('14 shots');
  });
});

describe('pruneGamesRecordsMember', () => {
  it('removes a deleted member from all boards and cleans up empty boards', () => {
    gamesRecordsStore.restore({
      gems: { a: 1200, b: 900 },
      tiles: { a: 80 },
      paddle: { [GUEST]: 3 },
    });

    pruneGamesRecordsMember('a');
    expect(gamesRecordsStore.get()).toEqual({
      gems: { b: 900 },
      paddle: { [GUEST]: 3 },
    });
  });

  it('never writes new guest scores into family records', () => {
    expect(submitResult('gems', GUEST, 9999, false)).toBe(false);
    expect(gamesRecordsStore.get().gems?.[GUEST]).toBeUndefined();
    expect(submitResult('gems', 'a', 1500, false)).toBe(true);
    expect(gamesRecordsStore.get().gems?.a).toBe(1500);
  });
});

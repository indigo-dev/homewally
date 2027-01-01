import type { Member } from '../types';
import { clockTime, GUEST, monthRecords, type GameId, type Records } from './store';
import type { Goal, Values } from './logic/rail';
import { locale, t } from '../i18n';

export type RecordFormat = 'time' | 'points' | 'wins' | 'strokes';

export interface BoardSpec {
  key: string;
  gameId: GameId;
  icon: string;
  lowerIsBetter: boolean;
  format: RecordFormat;
  label: () => string;
  shortLabel: () => string;
  /** counted under older rules: still to be seen, but nobody can add to it and it carries no crown */
  retired?: boolean;
}

/** All boards that are played for, in display order. */
const ACTIVE_BOARDS: readonly BoardSpec[] = [
  {
    key: 'gems2',
    gameId: 'gems',
    icon: '💎',
    lowerIsBetter: false,
    format: 'points',
    label: () => t('games.gems.name'),
    shortLabel: () => t('games.gems.name'),
  },
  {
    key: 'paddle',
    gameId: 'paddle',
    icon: '🏓',
    lowerIsBetter: false,
    format: 'wins',
    label: () => t('games.paddle.name'),
    shortLabel: () => t('games.paddle.name'),
  },
  {
    key: 'bricks',
    gameId: 'bricks',
    icon: '🧱',
    lowerIsBetter: false,
    format: 'points',
    label: () => t('games.bricks.name'),
    shortLabel: () => t('games.bricks.name'),
  },
  {
    key: 'pinball',
    gameId: 'pinball',
    icon: '🪩',
    lowerIsBetter: false,
    format: 'points',
    label: () => t('games.pinball.name'),
    shortLabel: () => t('games.pinball.name'),
  },
  {
    key: 'hopper',
    gameId: 'hopper',
    icon: '☁️',
    lowerIsBetter: false,
    format: 'points',
    label: () => t('games.hopper.name'),
    shortLabel: () => t('games.hopper.name'),
  },
  {
    key: 'flappy2',
    gameId: 'flappy',
    icon: '🦋',
    lowerIsBetter: false,
    format: 'points',
    label: () => t('games.flappy.name'),
    shortLabel: () => t('games.flappy.name'),
  },
  {
    key: 'things3',
    gameId: 'things',
    icon: '🔍',
    lowerIsBetter: false,
    format: 'points',
    label: () => t('games.things.name'),
    shortLabel: () => t('games.things.name'),
  },
  {
    key: 'rockets',
    gameId: 'rockets',
    icon: '🚀',
    lowerIsBetter: false,
    format: 'wins',
    label: () => t('games.rockets.name'),
    shortLabel: () => t('games.rockets.name'),
  },
  {
    key: 'pool:quick',
    gameId: 'pool',
    icon: '🎱',
    lowerIsBetter: true,
    format: 'strokes',
    label: () => `${t('games.pool.name')} · ${t('games.pool.rack6')}`,
    shortLabel: () => `${t('games.pool.name')} (${t('games.pool.rack6')})`,
  },
  {
    key: 'pool',
    gameId: 'pool',
    icon: '🎱',
    lowerIsBetter: true,
    format: 'strokes',
    label: () => `${t('games.pool.name')} · ${t('games.pool.rack10')}`,
    shortLabel: () => `${t('games.pool.name')} (${t('games.pool.rack10')})`,
  },
  {
    key: 'pool:full',
    gameId: 'pool',
    icon: '🎱',
    lowerIsBetter: true,
    format: 'strokes',
    label: () => `${t('games.pool.name')} · ${t('games.pool.rack15')}`,
    shortLabel: () => `${t('games.pool.name')} (${t('games.pool.rack15')})`,
  },
  {
    key: 'minigolf2:3',
    gameId: 'minigolf',
    icon: '⛳',
    lowerIsBetter: true,
    format: 'strokes',
    label: () => `${t('games.minigolf.name')} · ${t('games.minigolf.holesCount', { n: 3 })}`,
    shortLabel: () => `${t('games.minigolf.name')} (3)`,
  },
  {
    key: 'minigolf2:6',
    gameId: 'minigolf',
    icon: '⛳',
    lowerIsBetter: true,
    format: 'strokes',
    label: () => `${t('games.minigolf.name')} · ${t('games.minigolf.holesCount', { n: 6 })}`,
    shortLabel: () => `${t('games.minigolf.name')} (6)`,
  },
  {
    key: 'minigolf2:9',
    gameId: 'minigolf',
    icon: '⛳',
    lowerIsBetter: true,
    format: 'strokes',
    label: () => `${t('games.minigolf.name')} · ${t('games.minigolf.holesCount', { n: 9 })}`,
    shortLabel: () => `${t('games.minigolf.name')} (9)`,
  },
  {
    key: 'tiles2:easy',
    gameId: 'tiles',
    icon: '🀄',
    lowerIsBetter: true,
    format: 'time',
    label: () => `${t('games.tiles.name')} · ${t('games.mines.easy')}`,
    shortLabel: () => `${t('games.tiles.name')} (${t('games.mines.easy')})`,
  },
  {
    key: 'tiles2:medium',
    gameId: 'tiles',
    icon: '🀄',
    lowerIsBetter: true,
    format: 'time',
    label: () => `${t('games.tiles.name')} · ${t('games.mines.medium')}`,
    shortLabel: () => `${t('games.tiles.name')} (${t('games.mines.medium')})`,
  },
  {
    key: 'tiles2:hard',
    gameId: 'tiles',
    icon: '🀄',
    lowerIsBetter: true,
    format: 'time',
    label: () => `${t('games.tiles.name')} · ${t('games.mines.hard')}`,
    shortLabel: () => `${t('games.tiles.name')} (${t('games.mines.hard')})`,
  },
  {
    key: 'mines:easy',
    gameId: 'mines',
    icon: '💣',
    lowerIsBetter: true,
    format: 'time',
    label: () => `${t('games.mines.name')} · ${t('games.mines.easy')}`,
    shortLabel: () => `${t('games.mines.name')} (${t('games.mines.easy')})`,
  },
  {
    key: 'mines:medium',
    gameId: 'mines',
    icon: '💣',
    lowerIsBetter: true,
    format: 'time',
    label: () => `${t('games.mines.name')} · ${t('games.mines.medium')}`,
    shortLabel: () => `${t('games.mines.name')} (${t('games.mines.medium')})`,
  },
  {
    key: 'mines:hard',
    gameId: 'mines',
    icon: '💣',
    lowerIsBetter: true,
    format: 'time',
    label: () => `${t('games.mines.name')} · ${t('games.mines.hard')}`,
    shortLabel: () => `${t('games.mines.name')} (${t('games.mines.hard')})`,
  },
];

/** Boards whose rules have changed since (new key, old key). Their records stay to be seen for ever. */
const RETIRED: readonly [string, string][] = [
  ['gems2', 'gems'],
  ['flappy2', 'flappy'],
  ['things3', 'things2'],
  ['things3', 'things'],
  ['minigolf2:3', 'minigolf:3'],
  ['minigolf2:6', 'minigolf'],
  ['minigolf2:9', 'minigolf:9'],
  ['tiles2:easy', 'tiles:easy'],
  ['tiles2:medium', 'tiles:medium'],
  ['tiles2:hard', 'tiles'],
];

export const GAME_BOARDS: readonly BoardSpec[] = [
  ...ACTIVE_BOARDS,
  ...RETIRED.map(([now, key]) => {
    const spec = ACTIVE_BOARDS.find((b) => b.key === now)!;
    return { ...spec, key, retired: true };
  }),
];

export interface BoardEntry {
  rank: number;
  playerId: string;
  name: string;
  member?: Member;
  value: number;
}

export interface BoardStanding {
  spec: BoardSpec;
  entries: BoardEntry[];
  /** all players tied for #1 on this board */
  leaders: BoardEntry[];
  /** primary leader for compact single-line display */
  leader: BoardEntry;
  runnerUp?: BoardEntry;
}

export interface PlayerRanking {
  rank: number;
  playerId: string;
  name: string;
  member?: Member;
  crowns: number;
  boardsPlayed: number;
}

export interface FamilyLeaderboard {
  boards: BoardStanding[];
  ranking: PlayerRanking[];
  /** players tied at the very top of the family ranking */
  champions: PlayerRanking[];
}

export function formatRecordValue(format: RecordFormat, value: number): string {
  if (format === 'time') return clockTime(value);
  if (format === 'wins') return t('games.paddle.wins', { n: value });
  if (format === 'strokes') return t('games.pool.strokesResult', { n: value });
  return value.toLocaleString(locale());
}

/** Spoken value for TTS announcements (avoids reading raw colons). */
export function spokenRecordValue(format: RecordFormat, value: number): string {
  if (format === 'time') {
    const mins = Math.floor(value / 60);
    const secs = value % 60;
    if (mins === 0) return t('voice.seconds', { n: secs });
    if (secs === 0) return t('voice.minutes', { n: mins });
    return t('voice.minSec', { mins: t('voice.minutes', { n: mins }), secs: t('voice.seconds', { n: secs }) });
  }
  if (format === 'wins') return t('games.paddle.wins', { n: value });
  if (format === 'strokes') return t('games.pool.strokesResult', { n: value });
  return t('games.gems.score', { n: value });
}

/**
 * Aggregates per-game highscores and crowns across all family members (plus guest if recorded).
 * Unknown / deleted member IDs are ignored automatically.
 */
export function buildLeaderboard(records: Records, members: Member[]): FamilyLeaderboard {
  const byId = new Map(members.map((m) => [m.id, m]));
  const boards: BoardStanding[] = [];
  const stats = new Map<string, PlayerRanking>();

  const ensureStat = (playerId: string, name: string, member?: Member) => {
    let s = stats.get(playerId);
    if (!s) {
      s = { playerId, name, member, rank: 0, crowns: 0, boardsPlayed: 0 };
      stats.set(playerId, s);
    }
    return s;
  };

  for (const spec of GAME_BOARDS) {
    const raw = records[spec.key];
    if (!raw) continue;
    const entries: BoardEntry[] = [];
    for (const [playerId, value] of Object.entries(raw)) {
      if (typeof value !== 'number' || !Number.isFinite(value)) continue;
      if (playerId === GUEST) {
        entries.push({ playerId, name: t('games.guest'), value, rank: 0 });
      } else {
        const member = byId.get(playerId);
        if (!member) continue;
        entries.push({ playerId, name: member.name, member, value, rank: 0 });
      }
    }
    if (!entries.length) continue;

    entries.sort((a, b) => {
      const diff = spec.lowerIsBetter ? a.value - b.value : b.value - a.value;
      return diff !== 0 ? diff : a.name.localeCompare(b.name, locale());
    });

    assignRanks(entries, (e) => e.value);
    const bestVal = entries[0].value;
    const leaders = entries.filter((e) => e.value === bestVal);
    for (const e of spec.retired ? [] : entries) {
      const st = ensureStat(e.playerId, e.name, e.member);
      st.boardsPlayed++;
    }
    for (const l of spec.retired ? [] : leaders) {
      ensureStat(l.playerId, l.name, l.member).crowns++;
    }

    boards.push({
      spec,
      entries,
      leaders,
      leader: leaders[0],
      runnerUp: entries.find((e) => e.value !== bestVal),
    });
  }

  const ranking = [...stats.values()].sort(
    (a, b) => b.crowns - a.crowns || b.boardsPlayed - a.boardsPlayed || a.name.localeCompare(b.name, locale()),
  );
  assignRanks(ranking, (r) => r.crowns);
  const topCrowns = ranking[0]?.crowns ?? 0;
  const champions = topCrowns > 0 ? ranking.filter((r) => r.crowns === topCrowns) : [];

  return { boards, ranking, champions };
}

/* ---------------- the rank rail (start page and running round) */

export type Scope = 'month' | 'ever';
export const scopedRecords = (records: Records, scope: Scope, month?: string): Records =>
  scope === 'month' ? monthRecords(records, month) : records;

/** Who is ahead right now: this month, or for ever as long as nobody has played this month (widget, voice). */
export function currentLeaderboard(records: Records, members: Member[]): FamilyLeaderboard & { month: string | null } {
  const active = (lb: FamilyLeaderboard) => ({ ...lb, boards: lb.boards.filter((b) => !b.spec.retired) });
  const monthly = active(buildLeaderboard(monthRecords(records), members));
  return monthly.boards.length
    ? { ...monthly, month: new Date().toLocaleDateString(locale(), { month: 'long' }) }
    : { ...active(buildLeaderboard(records, members)), month: null };
}

/** The board a game is compared on: one the player has a result on, else the one most people have played. */
export function railBoard(gameId: GameId, records: Records, player: string): BoardSpec {
  const boards = ACTIVE_BOARDS.filter((b) => b.gameId === gameId);
  const weight = (b: BoardSpec) => Object.keys(records[b.key] ?? {}).length + (records[b.key]?.[player] !== undefined ? 100 : 0);
  return boards.reduce((best, b) => (weight(b) > weight(best) ? b : best));
}

/** Results of the given people on one board. */
export function boardValues(records: Records, key: string, ids: string[]): Values {
  return Object.fromEntries(ids.map((id) => [id, records[key]?.[id]]));
}

/** "Leicht", "3 Bahnen" – empty when a game has only one board. */
export const boardVariant = (spec: BoardSpec) => spec.label().split(' · ')[1] ?? '';

export function goalText(goal: Goal, format: RecordFormat, nameOf: (id: string) => string): string {
  if (goal.kind === 'first' || goal.kind === 'alone') return t(`games.rail.${goal.kind}`);
  const name = nameOf(goal.next);
  if (goal.kind === 'chase') return t(`games.rail.gap.${format}`, { n: goal.gap, count: goal.gap.toLocaleString(locale()), name });
  return t(`games.rail.${goal.kind}`, { name });
}

function assignRanks<T extends { rank: number }>(sorted: T[], score: (item: T) => number) {
  sorted.forEach((item, i) => {
    item.rank = i > 0 && score(item) === score(sorted[i - 1]) ? sorted[i - 1].rank : i + 1;
  });
}

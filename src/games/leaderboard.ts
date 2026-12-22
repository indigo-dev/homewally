import type { Member } from '../types';
import { clockTime, GUEST, type GameId, type Records } from './store';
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
}

/** All record categories tracked across the games corner, in display order. */
export const GAME_BOARDS: readonly BoardSpec[] = [
  {
    key: 'gems',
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
    key: 'flappy',
    gameId: 'flappy',
    icon: '🐦',
    lowerIsBetter: false,
    format: 'points',
    label: () => t('games.flappy.name'),
    shortLabel: () => t('games.flappy.name'),
  },
  {
    key: 'things',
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
    key: 'minigolf:3',
    gameId: 'minigolf',
    icon: '⛳',
    lowerIsBetter: true,
    format: 'strokes',
    label: () => `${t('games.minigolf.name')} · ${t('games.minigolf.holesCount', { n: 3 })}`,
    shortLabel: () => `${t('games.minigolf.name')} (3)`,
  },
  {
    key: 'minigolf',
    gameId: 'minigolf',
    icon: '⛳',
    lowerIsBetter: true,
    format: 'strokes',
    label: () => `${t('games.minigolf.name')} · ${t('games.minigolf.holesCount', { n: 6 })}`,
    shortLabel: () => `${t('games.minigolf.name')} (6)`,
  },
  {
    key: 'minigolf:9',
    gameId: 'minigolf',
    icon: '⛳',
    lowerIsBetter: true,
    format: 'strokes',
    label: () => `${t('games.minigolf.name')} · ${t('games.minigolf.holesCount', { n: 9 })}`,
    shortLabel: () => `${t('games.minigolf.name')} (9)`,
  },
  {
    key: 'tiles:easy',
    gameId: 'tiles',
    icon: '🀄',
    lowerIsBetter: true,
    format: 'time',
    label: () => `${t('games.tiles.name')} · ${t('games.mines.easy')}`,
    shortLabel: () => `${t('games.tiles.name')} (${t('games.mines.easy')})`,
  },
  {
    key: 'tiles:medium',
    gameId: 'tiles',
    icon: '🀄',
    lowerIsBetter: true,
    format: 'time',
    label: () => `${t('games.tiles.name')} · ${t('games.mines.medium')}`,
    shortLabel: () => `${t('games.tiles.name')} (${t('games.mines.medium')})`,
  },
  {
    key: 'tiles',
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
    for (const e of entries) {
      const st = ensureStat(e.playerId, e.name, e.member);
      st.boardsPlayed++;
    }
    for (const l of leaders) {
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

function assignRanks<T extends { rank: number }>(sorted: T[], score: (item: T) => number) {
  sorted.forEach((item, i) => {
    item.rank = i > 0 && score(item) === score(sorted[i - 1]) ? sorted[i - 1].rank : i + 1;
  });
}

import { isRecord, persisted, usePersisted } from '../lib/persisted';
import { dayKey } from '../lib/dates';

/*
 * The games corner, per device (it is about this tablet's screen time, not the family's data) – on by default:
 * switched on or off, an optional daily limit and opening hours, today's play time, records per
 * player, and who played last.
 */

export type GameId =
  'mines' | 'tiles' | 'gems' | 'minigolf' | 'paddle' | 'rockets' | 'pool' | 'bricks' | 'pinball' | 'hopper' | 'flappy' | 'things';
export const GAME_IDS: GameId[] = [
  'mines',
  'tiles',
  'gems',
  'minigolf',
  'paddle',
  'rockets',
  'pool',
  'bricks',
  'pinball',
  'hopper',
  'flappy',
  'things',
];

export interface GamesSettings {
  savedLimits?: { dailyMinutes: number; from: number; to: number };
  enabled: boolean;
  /** minutes per day, 0 = no limit */
  dailyMinutes: number;
  /** opening hours [from, to) – 0 and 24 = always open */
  from: number;
  to: number;
}

const int = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;

/** stored settings → valid settings; the corner is on unless it was switched off */
export function parseGamesSettings(raw: unknown): GamesSettings {
  const v = isRecord(raw) ? raw : {};
  return {
    enabled: v.enabled !== false,
    ...(isRecord(v.savedLimits)
      ? {
          savedLimits: {
            dailyMinutes: int(v.savedLimits.dailyMinutes, 0, 0, 240),
            from: int(v.savedLimits.from, 0, 0, 23),
            to: int(v.savedLimits.to, 24, 1, 24),
          },
        }
      : {}),
    dailyMinutes: int(v.dailyMinutes, 0, 0, 240),
    from: int(v.from, 0, 0, 23),
    to: int(v.to, 24, 1, 24),
  };
}

export const gamesSettingsStore = persisted<GamesSettings>('fc.games', parseGamesSettings, { syncTabs: false });
const settingsStore = gamesSettingsStore;
export const useGamesSettings = () => usePersisted(settingsStore);
export const updateGamesSettings = (patch: Partial<GamesSettings>) => settingsStore.set((s) => ({ ...s, ...patch }));

/* ---------------- per-game visual themes */

export type MineTheme = 'classic' | 'meadow' | 'ocean' | 'volcano';
export type TileTheme = 'classic' | 'night' | 'nature' | 'ocean';
export type GemTheme = 'jewels' | 'fruits' | 'space' | 'pastel';
export type PaddleTheme = 'midnight' | 'court' | 'ice' | 'retro';
export type BrickTheme = 'arcade' | 'neon' | 'pastel' | 'sunset';
export type RocketTheme = 'night' | 'desert' | 'arctic' | 'cyber';
export type PoolTheme = 'emerald' | 'tournament' | 'neon' | 'slate';
export type MinigolfTheme = 'modern' | 'club' | 'dune' | 'night';
export type PinballTheme = 'arcade' | 'neon' | 'cosmic' | 'sunset';
export type HopperTheme = 'meadow' | 'notebook' | 'space' | 'candy';
export type FlappyTheme = 'day' | 'sunset' | 'night' | 'neon';
export type ThingsTheme = 'paper' | 'linen' | 'midnight' | 'pastel';

export const MINE_THEMES: readonly MineTheme[] = ['classic', 'meadow', 'ocean', 'volcano'];
export const TILE_THEMES: readonly TileTheme[] = ['classic', 'night', 'nature', 'ocean'];
export const GEM_THEMES: readonly GemTheme[] = ['jewels', 'fruits', 'space', 'pastel'];
export const PADDLE_THEMES: readonly PaddleTheme[] = ['midnight', 'court', 'ice', 'retro'];
export const BRICK_THEMES: readonly BrickTheme[] = ['arcade', 'neon', 'pastel', 'sunset'];
export const ROCKET_THEMES: readonly RocketTheme[] = ['night', 'desert', 'arctic', 'cyber'];
export const POOL_THEMES: readonly PoolTheme[] = ['emerald', 'tournament', 'neon', 'slate'];
export const MINIGOLF_THEMES: readonly MinigolfTheme[] = ['modern', 'club', 'dune', 'night'];
export const PINBALL_THEMES: readonly PinballTheme[] = ['arcade', 'neon', 'cosmic', 'sunset'];
export const HOPPER_THEMES: readonly HopperTheme[] = ['meadow', 'notebook', 'space', 'candy'];
export const FLAPPY_THEMES: readonly FlappyTheme[] = ['day', 'sunset', 'night', 'neon'];
export const THINGS_THEMES: readonly ThingsTheme[] = ['paper', 'linen', 'midnight', 'pastel'];

export interface GamesThemes {
  mines: MineTheme;
  tiles: TileTheme;
  gems: GemTheme;
  paddle: PaddleTheme;
  bricks: BrickTheme;
  rockets: RocketTheme;
  pool: PoolTheme;
  minigolf: MinigolfTheme;
  pinball: PinballTheme;
  hopper: HopperTheme;
  flappy: FlappyTheme;
  things: ThingsTheme;
}

const pickTheme = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
  typeof v === 'string' && list.includes(v as T) ? (v as T) : fallback;

export function parseGamesThemes(raw: unknown): GamesThemes {
  const v = isRecord(raw) ? raw : {};
  return {
    mines: pickTheme(v.mines, MINE_THEMES, 'classic'),
    tiles: pickTheme(v.tiles, TILE_THEMES, 'classic'),
    gems: pickTheme(v.gems, GEM_THEMES, 'jewels'),
    paddle: pickTheme(v.paddle, PADDLE_THEMES, 'midnight'),
    bricks: pickTheme(v.bricks, BRICK_THEMES, 'arcade'),
    rockets: pickTheme(v.rockets, ROCKET_THEMES, 'night'),
    pool: v.pool === 'burgundy' ? 'emerald' : pickTheme(v.pool, POOL_THEMES, 'emerald'),
    minigolf: pickTheme(v.minigolf, MINIGOLF_THEMES, 'modern'),
    pinball: pickTheme(v.pinball, PINBALL_THEMES, 'arcade'),
    hopper: pickTheme(v.hopper, HOPPER_THEMES, 'meadow'),
    flappy: pickTheme(v.flappy, FLAPPY_THEMES, 'day'),
    things: pickTheme(v.things, THINGS_THEMES, 'paper'),
  };
}

export const gamesThemesStore = persisted<GamesThemes>('fc.games.themes', parseGamesThemes, { syncTabs: false });
export const useGamesThemes = () => usePersisted(gamesThemesStore);
export const updateGamesThemes = (patch: Partial<GamesThemes>) => gamesThemesStore.set((t) => ({ ...t, ...patch }));

/* ---------------- play time today */

const usageStore = persisted<{ date: string; seconds: number }>(
  'fc.games.usage',
  (raw) => {
    const v = isRecord(raw) ? raw : {};
    return {
      date: typeof v.date === 'string' ? v.date : '',
      seconds: typeof v.seconds === 'number' && Number.isFinite(v.seconds) ? Math.max(0, Math.min(86400, v.seconds)) : 0,
    };
  },
  { syncTabs: false },
);

export function addPlaySeconds(seconds: number, now = new Date()) {
  const today = dayKey(now);
  usageStore.set((u) => ({ date: today, seconds: (u.date === today ? u.seconds : 0) + seconds }));
}

export function remainingSeconds(s: GamesSettings, now: Date, played: number) {
  const limit = s.dailyMinutes ? s.dailyMinutes * 60 - played : Infinity;
  if (s.from === s.to || (s.from === 0 && s.to === 24)) return limit;
  const closing = new Date(now);
  closing.setHours(s.to, 0, 0, 0);
  if (closing <= now) closing.setDate(closing.getDate() + 1);
  return Math.min(limit, (closing.getTime() - now.getTime()) / 1000);
}

export function usePlayedToday(now: Date): number {
  const u = usePersisted(usageStore);
  return u.date === dayKey(now) ? u.seconds : 0;
}

export type Gate = { open: true; minutesLeft: number | null } | { open: false; reason: 'hours' | 'time' };

/** Is the corner open right now? (limits off: always) */
export function gate(s: GamesSettings, now: Date, playedSeconds: number): Gate {
  const h = now.getHours();
  const always = s.from === 0 && s.to === 24;
  const inHours = always || (s.from < s.to ? h >= s.from && h < s.to : h >= s.from || h < s.to);
  if (!inHours) return { open: false, reason: 'hours' };
  if (s.dailyMinutes > 0) {
    const left = Math.ceil((s.dailyMinutes * 60 - playedSeconds) / 60);
    if (left <= 0) return { open: false, reason: 'time' };
    return { open: true, minutesLeft: left };
  }
  return { open: true, minutesLeft: null };
}

/* ---------------- players and records */

export const GUEST = 'guest';

const playerStore = persisted<string>('fc.games.player', (raw) => (typeof raw === 'string' ? raw : GUEST), { syncTabs: false });
export const usePlayer = () => usePersisted(playerStore);
export const setPlayer = (id: string) => playerStore.set(id);

/** best value per record key ('mines:easy', 'gems', …) and player */
export type Records = Record<string, Record<string, number>>;
export const gamesRecordsStore = persisted<Records>(
  'fc.games.records',
  (raw) => {
    const out: Records = {};
    if (!isRecord(raw)) return out;
    for (const [key, byPlayer] of Object.entries(raw)) {
      if (!isRecord(byPlayer)) continue;
      out[key] = {};
      for (const [p, v] of Object.entries(byPlayer)) if (typeof v === 'number' && Number.isFinite(v)) out[key][p] = v;
    }
    return out;
  },
  { syncTabs: false },
);
const recordsStore = gamesRecordsStore;
export const useRecords = () => usePersisted(recordsStore);

/*
 * This month's records live beside the lasting ones, under "<board>@2026-12". Backup, sync, removing a
 * person and resetting therefore cover them without extra rules, and older versions simply skip the keys.
 */
export const monthKey = (now = new Date()) => dayKey(now).slice(0, 7);

/** The records of one month, under their plain board keys. */
export function monthRecords(records: Records, month = monthKey()): Records {
  const suffix = `@${month}`;
  return Object.fromEntries(
    Object.entries(records)
      .filter(([key]) => key.endsWith(suffix))
      .map(([key, byPlayer]) => [key.slice(0, -suffix.length), byPlayer]),
  );
}

/** Drops months that are over: nobody can see them any more. */
const withoutOldMonths = (records: Records, month: string): Records =>
  Object.fromEntries(Object.entries(records).filter(([key]) => !key.includes('@') || key.slice(key.indexOf('@') + 1) >= month));

/**
 * Saves a result where it beats the player's best, for ever and for this month. `lowerIsBetter`: times and
 * strokes; otherwise points. Returns true for a new lasting record.
 */
export function submitResult(key: string, player: string, value: number, lowerIsBetter: boolean, now = new Date()): boolean {
  if (player === GUEST) return false;
  const month = monthKey(now);
  const beats = (k: string) => {
    const best = recordsStore.get()[k]?.[player];
    return best === undefined || (lowerIsBetter ? value < best : value > best);
  };
  const keys = [key, `${key}@${month}`].filter(beats);
  if (keys.length)
    recordsStore.set((r) => {
      const next = withoutOldMonths(r, month);
      for (const k of keys) next[k] = { ...next[k], [player]: value };
      return next;
    });
  return keys.includes(key);
}

/** One more win against the tablet, counted for ever and for this month. */
export function submitWin(key: string, player: string, now = new Date()): boolean {
  if (player === GUEST) return false;
  const month = monthKey(now);
  recordsStore.set((r) => {
    const next = withoutOldMonths(r, month);
    for (const k of [key, `${key}@${month}`]) next[k] = { ...next[k], [player]: (next[k]?.[player] ?? 0) + 1 };
    return next;
  });
  return true;
}

/** Removes a deleted family member's scores from stored game records. */
export function pruneGamesRecordsMember(memberId: string) {
  recordsStore.set((r) => {
    let changed = false;
    const next: Records = {};
    for (const [key, byPlayer] of Object.entries(r)) {
      if (memberId in byPlayer) {
        changed = true;
        const rest = { ...byPlayer };
        delete rest[memberId];
        if (Object.keys(rest).length > 0) next[key] = rest;
      } else {
        next[key] = byPlayer;
      }
    }
    return changed ? next : r;
  });
  playerStore.set((p) => (p === memberId ? GUEST : p));
}

/** Clears all saved family game highscores across all games. */
export function resetGamesRecords() {
  recordsStore.set({});
}

/** "1:23" for seconds */
export const clockTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

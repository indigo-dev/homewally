import { t } from '../i18n';

/*
 * The words of the data source `presence`: what somebody can say about where they are. The provider stores
 * it, everyone who shows it uses the same list. It is told, never located or guessed.
 */

const AT_HOME = ['home', 'focus', 'guests'] as const;
const OUT = ['away', 'uni', 'school', 'work', 'shopping', 'sport', 'friends'] as const;
export const PRESENCES = [...AT_HOME, ...OUT] as const;
export type PresenceStatus = (typeof PRESENCES)[number];

/** What a family picks from. A flatshare has its own, shorter list. */
export const FAMILY_PRESENCES: readonly PresenceStatus[] = ['home', 'away', 'school', 'work', 'shopping', 'sport', 'friends'];

export interface PresenceEntry {
  status: PresenceStatus;
  /** when they came home or left (ms); missing in older data */
  since?: number;
}
export type PresenceEntries = Readonly<Record<string, PresenceEntry>>;

export const PRESENCE_EMOJI: Record<PresenceStatus, string> = {
  home: '🏠',
  focus: '🤫',
  guests: '🎉',
  away: '👋',
  uni: '📚',
  school: '🎒',
  work: '💼',
  shopping: '🛒',
  sport: '⚽',
  friends: '🧑‍🤝‍🧑',
};

/** At home or not. `null` as long as nobody said so: a missing status is never read as absence. */
export function placeOf(status: PresenceStatus | undefined): 'in' | 'out' | null {
  if (!status) return null;
  return (AT_HOME as readonly string[]).includes(status) ? 'in' : 'out';
}

/** Who is at home, as one sentence. It claims nothing about those who said nothing. */
export function presenceSentence(members: readonly { id: string; name: string }[], entries: PresenceEntries): string {
  const at = (place: 'in' | 'out' | null) => members.filter((m) => placeOf(entries[m.id]?.status) === place);
  const home = at('in');
  const out = at('out');
  const unsaid = members.length - home.length - out.length;
  if (unsaid === members.length) return t('presence.ask');
  if (!home.length) return t(unsaid ? 'presence.nobodySaid' : 'presence.none');
  if (home.length === members.length) return t(home.length === 1 ? 'presence.one' : 'presence.all', { name: home[0].name });
  if (home.length === 1) return t(unsaid ? 'presence.one' : 'presence.only', { name: home[0].name });
  if (home.length === 2) return t('presence.two', { a: home[0].name, b: home[1].name });
  if (!unsaid && out.length === 1) return t('presence.but', { name: out[0].name });
  return t('presence.some', { n: home.length });
}

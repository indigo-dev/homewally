import type { BuiltInMiniAppSettingsId } from '../../src/modules/registry';
import { getLanguage, locale, t } from '../../src/i18n';

export type Id = BuiltInMiniAppSettingsId;
export type Person = 'Mia' | 'Ben' | 'Lina' | 'Finn';
export type Selection = Person | 'all';
export const family: Person[] = ['Mia', 'Ben', 'Lina', 'Finn'];

// A scenario, not an extension of the shipping manifest. The same template can
// be chosen for an entire Wapp or for an individual feature within a Wapp.
type Layout = 'list' | 'week' | 'record' | 'focus' | 'gallery';
type Scope = 'household' | 'family' | 'participants' | 'private';
type Spec = { layout: Layout; scope: Scope; participants?: Person[] };
export const specs = {
  myday: { layout: 'list', scope: 'family' },
  todos: { layout: 'list', scope: 'family' },
  birthdays: { layout: 'focus', scope: 'family' },
  finance: { layout: 'focus', scope: 'family' },
  health: { layout: 'record', scope: 'private', participants: family },
  games: { layout: 'gallery', scope: 'family' },
  shopping: { layout: 'list', scope: 'household' },
  meds: { layout: 'list', scope: 'participants', participants: ['Mia', 'Finn'] },
  waste: { layout: 'focus', scope: 'household' },
  cycle: { layout: 'record', scope: 'private', participants: ['Mia'] },
  meals: { layout: 'week', scope: 'household' },
  prepping: { layout: 'list', scope: 'household' },
  cleaning: { layout: 'week', scope: 'family' },
  reminders: { layout: 'list', scope: 'family' },
  pets: { layout: 'record', scope: 'household' },
  flatshare: { layout: 'gallery', scope: 'family' },
  frame: { layout: 'focus', scope: 'household' },
  timetable: { layout: 'week', scope: 'participants', participants: ['Lina', 'Finn'] },
  training: { layout: 'focus', scope: 'participants', participants: ['Mia', 'Ben'] },
  study: { layout: 'week', scope: 'participants', participants: ['Ben'] },
  timer: { layout: 'focus', scope: 'family' },
  departures: { layout: 'focus', scope: 'household' },
  weather: { layout: 'focus', scope: 'household' },
  apps: { layout: 'gallery', scope: 'household' },
} satisfies Record<Id, Spec>;
export type ByLayout<L extends Layout> = { [K in Id]: (typeof specs)[K]['layout'] extends L ? K : never }[Id];
export function matches<L extends Layout>(id: Id, layout: L): id is ByLayout<L> {
  return specs[id].layout === layout;
}
export const ids = Object.keys(specs) as Id[];
export function initialId(hash: string): Id {
  return ids.find((id) => hash === '#' + id) ?? 'todos';
}
export function allowed(id: Id): Person[] {
  const spec: Spec = specs[id];
  return spec.participants ?? (spec.scope === 'household' ? [] : family);
}
export function effective(id: Id, selected: Selection): Selection {
  if (specs[id].scope === 'private') return 'all';
  return selected !== 'all' && allowed(id).includes(selected) ? selected : 'all';
}

export const phrase = (de: string, en: string) => (getLanguage() === 'en' ? en : de);
export const title = (id: Id) => t(`nav.${id}`);
export const day = (offset: number, options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Date(2026, 5, 10 + offset).toLocaleDateString(locale(), options);
export const time = (h: number, m = 0) => new Date(2026, 5, 10, h, m).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
export const money = (eur: number) => eur.toLocaleString(locale(), { style: 'currency', currency: 'EUR' });

export interface Row {
  label: string;
  meta: string;
  owner?: Person;
  picture?: string;
}
export function rowsFor(rows: Row[], selected: Selection) {
  return rows.filter((r) => !r.owner || selected === 'all' || selected === r.owner);
}
export function progress(rows: Row[], done: Set<Row>) {
  const count = rows.filter((r) => done.has(r)).length;
  return { count, total: rows.length, percent: rows.length ? Math.round((count / rows.length) * 100) : 0 };
}
export function newRow(text: string, owner: Selection): Row | undefined {
  const label = text.trim();
  if (!label) return;
  return { label, meta: '', owner: owner === 'all' ? undefined : owner };
}

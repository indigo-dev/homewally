import { Suspense, useLayoutEffect, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import type { BuiltInModuleId } from '../lib/moduleIds';
import { configStore } from '../lib/config';
import { usePersisted } from '../lib/persisted';
import type { CalEvent } from '../types';
import { isBuiltInMiniAppEnabled, useMiniApps } from './miniAppsStore';
import type { PresenceEntries, PresenceStatus } from './presence';

/*
 * Data that a Wapp offers to all others. The provider owns loading, refreshing and deciding whether its
 * data is still good; it knows none of its consumers. A consumer knows only the contract below, asks with
 * `useHasSource` / `<FromSource>` and draws the data itself. No provider, or its Wapp switched off: no data.
 *
 * The opposite direction (Wapps adding entries to a collector such as the calendar) stays in
 * `calendarProviders`, `dayProviders` and `shoppingProviders`.
 */

/** Symbol in the style chosen for its Wapp, drawn by `<SourceIcon>`. */
export interface SourceIcon {
  src: string;
  /** one colour, to be filled with the text colour */
  mask: boolean;
  /** the file has a margin of its own */
  padded: boolean;
}

export interface WeatherDay {
  /** YYYY-MM-DD */
  date: string;
  max: number;
  min: number;
  /** probability of rain in percent */
  rain: number;
  /** condition in the app's language */
  text: string;
  icon: SourceIcon;
}

/** Weather of the home place. The provider checks the age: what is offered can be shown. */
export interface HomeWeather {
  /** `null` when the last measurement is too old */
  now: { temp: number; text: string; icon: SourceIcon } | null;
  /** forecast from today on */
  days: WeatherDay[];
}

export interface AgendaEntry extends CalEvent {
  /** colour of the first person it concerns */
  color?: string;
}

/** Place the household lives at. */
export interface HomePlace {
  name: string;
  lat: number;
  lon: number;
}

/** School of one child on one day, without cancelled lessons. Days off do not appear. */
export interface SchoolHours {
  memberId: string;
  /** HH:MM */
  start: string;
  end: string;
  lessons: { title: string; start: string; end: string }[];
}

/** Days without school by day (YYYY-MM-DD) and person, with the reason. */
export type DaysOff = ReadonlyMap<string, ReadonlyMap<string, string>>;

export interface CleaningDue {
  /** tasks that are due today or late */
  due: number;
  total: number;
  /** the most urgent of them */
  next: { id: string; title: string }[];
}

export interface SharedMoney {
  /** payments that would settle everything */
  openTransfers: number;
  hasEntries: boolean;
}

/** Who said they are at home or out (words in `presence.ts`). Whoever said nothing has no entry. */
export interface Presence {
  /** by member */
  entries: PresenceEntries;
  /** passes on what somebody says; `null` takes it back */
  set: (memberId: string, status: PresenceStatus | null) => void;
}

/** Consecutive days from `from` on. Keep the date stable between renders (`useToday`, `useMemo`). */
interface Days {
  from: Date;
  days: number;
}
interface OneDay {
  /** YYYY-MM-DD */
  date: string;
}

interface Contracts {
  weather: { query: object; data: HomeWeather };
  homePlace: { query: object; data: HomePlace };
  /** entries that overlap these days, sorted by start */
  events: { query: Days; data: AgendaEntry[] };
  daysOff: { query: Days; data: DaysOff };
  /** by day (YYYY-MM-DD) */
  school: { query: Days; data: ReadonlyMap<string, SchoolHours[]> };
  /** names of the planned dishes in the order of the day */
  meals: { query: OneDay; data: string[] };
  /** names of those who have their birthday */
  birthdays: { query: OneDay; data: string[] };
  cleaning: { query: object; data: CleaningDue };
  finance: { query: object; data: SharedMoney };
  presence: { query: object; data: Presence };
}
export type SourceKind = keyof Contracts;

type SourceProps<K extends SourceKind> = Contracts[K]['query'] & {
  /** gets `null` while there is nothing to offer */
  children: (data: Contracts[K]['data'] | null) => ReactNode;
};
export interface DataSource<K extends SourceKind> {
  /** the Wapp that owns the data */
  moduleId: BuiltInModuleId;
  Source: ComponentType<SourceProps<K>>;
}

type Registry = { [K in SourceKind]?: DataSource<K> };
let registry: Registry = {};
const listeners = new Set<() => void>();

export function registerDataSource<K extends SourceKind>(kind: K, source: DataSource<K>): void {
  registry = { ...registry, [kind]: source };
  listeners.forEach((fn) => fn());
}

export const getDataSources = () => registry;

function useSource<K extends SourceKind>(kind: K): DataSource<K> | undefined {
  const source = useSyncExternalStore((fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, getDataSources)[kind] as DataSource<K> | undefined;
  const miniApps = useMiniApps();
  const { schoolEnabled } = usePersisted(configStore).settings;
  return source && isBuiltInMiniAppEnabled(source.moduleId, miniApps, schoolEnabled, true) ? source : undefined;
}

/** Is there a Wapp that offers this data right now? For switches that would otherwise do nothing. */
export const useHasSource = (kind: SourceKind) => Boolean(useSource(kind));

/** Hands the offered data to `children`, or `null` without a provider. Loads only while it is shown. */
export function FromSource<K extends SourceKind>({ kind, children, ...query }: { kind: K } & SourceProps<K>) {
  const source = useSource(kind);
  if (!source) return <>{children(null)}</>;
  // the contract ties query and children to the kind; TypeScript cannot follow that through the rest props
  const Source = source.Source as unknown as ComponentType<Record<string, unknown>>;
  return (
    <Suspense fallback={null}>
      <Source {...query}>{children}</Source>
    </Suspense>
  );
}

/**
 * The same as a value, for components that need the data in more than one place. Render `feed` once
 * anywhere in the component: it draws nothing and keeps `data` up to date.
 */
export function useSourceData<K extends SourceKind>(
  kind: K,
  ...[query]: object extends Contracts[K]['query'] ? [] : [query: Contracts[K]['query']]
): { data: Contracts[K]['data'] | null; feed: ReactNode } {
  type Data = Contracts[K]['data'] | null;
  const [data, setData] = useState<Data>(null);
  const props = {
    kind,
    ...query,
    children: (d: Data) => <Report data={d} onData={setData} />,
  } as unknown as { kind: K } & SourceProps<K>;
  // the generic props stay whole for the caller; JSX cannot check them against an open kind
  const Feed = FromSource as ComponentType<object>;
  return { data, feed: <Feed {...props} /> };
}

function Report<T>({ data, onData }: { data: T; onData: (data: T) => void }) {
  // before painting, so that nobody sees the data of the previous query
  useLayoutEffect(() => onData(data), [data, onData]);
  return null;
}

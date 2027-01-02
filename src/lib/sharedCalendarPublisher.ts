import type { CalendarSource } from '../types';
import { capabilities } from '../native/platform';
import { mayReadAndroidCalendars, nativeCalendarFeed, nativeCalendarStore, syncAndroidCalendarEvents } from '../native/calendarBridge';
import { onMinute } from './clock';
import { configStore } from './config';
import { fetchIcs, proxyOf } from './icsFetch';
import { parseIcs } from './ics';
import { publicDemo } from './publicDemo';
import { buildShare, headId, maskShare, recordsOf, shareOf, shareWindow, type FeedEvent, type SharedCalendarKind } from './sharedCalendars';
import { calendarShares, cleanOrphans, loadSharedCalendars, sharedCalendars, stopSharing, type CalendarKey } from './sharedCalendarStore';

/** Loads the calendars this device shares and keeps the family's copy current, whichever view is open. */

export const SHARE_INTERVAL_MS = 30 * 60_000;
/** Returning to the app refreshes earlier, but not at every glance. */
const RESUME_MS = 5 * 60_000;

export const icsKey = (id: string): CalendarKey => `ics:${id}`;
export const androidKey = (id: string): CalendarKey => `android:${id}`;

interface Source {
  key: CalendarKey;
  kind: SharedCalendarKind;
  name: string;
  memberIds: string[];
  busyOnly: boolean;
  calendar?: CalendarSource;
  nativeId?: string;
}

/** Everything that may be shared: shown on this device and assigned to somebody who still exists. */
export function shareableSources(): Map<CalendarKey, Source> {
  const { calendars, members } = configStore.get();
  const names = new Map(members.map((m) => [m.id, m.name]));
  const out = new Map<CalendarKey, Source>();
  const add = (source: Source) => {
    const memberIds = source.memberIds.filter((id) => names.has(id));
    if (!memberIds.length) return;
    // The name is often the address of the account. The family knows the person, not the address.
    const name = !source.name.trim() || source.name.includes('@') ? memberIds.map((id) => names.get(id)).join(', ') : source.name.trim();
    out.set(source.key, { ...source, memberIds, name });
  };
  for (const c of calendars) {
    if (c.enabled && c.url)
      add({ key: icsKey(c.id), kind: 'ics', name: c.name, memberIds: c.memberIds, busyOnly: Boolean(c.busyOnly), calendar: c });
  }
  const phone = nativeCalendarStore.get();
  if (capabilities.nativeCalendar && phone.enabled) {
    for (const id of phone.selectedIds) {
      const options = phone.options[id];
      add({
        key: androidKey(id),
        kind: 'android',
        name: phone.cachedCalendars.find((c) => c.id === id)?.name ?? '',
        memberIds: options?.memberIds ?? [],
        busyOnly: Boolean(options?.busyOnly),
        nativeId: id,
      });
    }
  }
  return out;
}

const attempts = new Map<CalendarKey, { at: number; ok: boolean }>();
/** An empty answer may be a hiccup of the provider. Events are only removed if the next one is empty, too. */
const emptyOnce = new Set<CalendarKey>();
/** Calendars that are too large to be shared completely. */
const tooLarge = new Set<CalendarKey>();
export const isTooLarge = (key: CalendarKey) => tooLarge.has(key);

async function load(source: Source, now: Date): Promise<FeedEvent[]> {
  if (source.nativeId) return nativeCalendarFeed(nativeCalendarStore.get(), source.nativeId);
  const text = await fetchIcs(proxyOf(configStore.get().settings), source.calendar!.url);
  const window = shareWindow(now);
  return parseIcs(text, window.start, window.end).map((e) => ({ ...e, localId: e.uid }));
}

const currentShare = (key: CalendarKey) => calendarShares.get().active[key];

function store(share: string, next: Record<string, NonNullable<ReturnType<typeof sharedCalendars.get>[string]>>) {
  const all = sharedCalendars.get();
  const before = recordsOf(all, share);
  const ids = Object.keys(next);
  if (ids.length === Object.keys(before).length && ids.every((id) => before[id] === next[id])) return;
  const rest = Object.fromEntries(Object.entries(all).filter(([id]) => shareOf(id) !== share));
  sharedCalendars.set({ ...rest, ...next });
}

function setStatus(share: string, status: 'ok' | 'error') {
  const head = sharedCalendars.get()[headId(share)];
  if (head?.kind === 'calendar' && head.status !== status)
    store(share, { ...recordsOf(sharedCalendars.get(), share), [headId(share)]: { ...head, status } });
}

async function publish(key: CalendarKey): Promise<void> {
  const share = currentShare(key);
  const source = shareableSources().get(key);
  if (!share || !source) return;
  const now = new Date();
  let events: FeedEvent[];
  try {
    events = await load(source, now);
  } catch {
    attempts.set(key, { at: Date.now(), ok: false });
    if (currentShare(key) === share) setStatus(share, 'error');
    return;
  }
  // Ended, paused or changed while loading: what was loaded no longer counts.
  const latest = shareableSources().get(key);
  if (currentShare(key) !== share || !latest || latest.calendar?.url !== source.calendar?.url) return;
  attempts.set(key, { at: Date.now(), ok: true });
  const previous = sharedCalendars.get();
  const had = Object.keys(recordsOf(previous, share)).length > 1;
  if (!events.length && had && !emptyOnce.has(key)) {
    emptyOnce.add(key);
    return;
  }
  if (events.length) emptyOnce.delete(key);
  const built = buildShare({
    share,
    source: latest.kind,
    name: latest.name,
    memberIds: latest.memberIds,
    busyOnly: latest.busyOnly,
    events,
    previous,
    secret: calendarShares.get().secret,
    now,
  });
  if (!built) {
    tooLarge.add(key);
    stopSharing(key);
    return;
  }
  tooLarge.delete(key);
  store(share, built);
}

/** Applies name, people and "busy only" at once, without waiting for the network. Ends what may no longer be shared. */
function applySettings(): CalendarKey[] {
  const sources = shareableSources();
  const changed: CalendarKey[] = [];
  for (const [key, share] of Object.entries(calendarShares.get().active)) {
    const source = sources.get(key);
    if (!source) {
      stopSharing(key);
      continue;
    }
    const records = sharedCalendars.get();
    const head = records[headId(share)];
    if (head?.kind !== 'calendar') continue;
    if (source.busyOnly) {
      const readable = Object.values(recordsOf(records, share)).some((r) => r.kind === 'month' && r.events.some((e) => !e.busy));
      if (readable) store(share, maskShare(records, share, calendarShares.get().secret));
    }
    if (head.name !== source.name || head.memberIds.join() !== source.memberIds.join())
      store(share, {
        ...recordsOf(sharedCalendars.get(), share),
        [headId(share)]: { ...head, name: source.name, memberIds: source.memberIds },
      });
  }
  for (const [key, source] of sources) {
    const mark = `${source.calendar?.url ?? ''}|${source.busyOnly}`;
    if (marks.get(key) !== mark) {
      if (marks.has(key)) changed.push(key);
      marks.set(key, mark);
    }
  }
  return changed;
}
const marks = new Map<CalendarKey, string>();

let running: Promise<void> | undefined;
let again = false;

/** Loads what is due. `maxAge` 0 loads everything now. */
export async function refreshShares(maxAge = SHARE_INTERVAL_MS): Promise<void> {
  const due = (key: CalendarKey) => {
    const last = attempts.get(key);
    // The phone's calendars are read together. Without a fresh reading there is nothing new to share.
    if (key.startsWith('android:')) return !last;
    const age = last ? Date.now() - last.at : Infinity;
    return age >= maxAge || age < 0;
  };
  await refreshPhone(maxAge);
  for (const key of Object.keys(calendarShares.get().active)) if (due(key)) await publish(key);
}

let phoneAt: number | undefined;
/** The phone's own calendars are also refreshed if nothing of them is shared. */
async function refreshPhone(maxAge: number): Promise<void> {
  const phone = nativeCalendarStore.get();
  if (!capabilities.nativeCalendar || !phone.enabled || !phone.selectedIds.length) return;
  if (phoneAt !== undefined && Date.now() - phoneAt < maxAge && Date.now() >= phoneAt) return;
  phoneAt = Date.now();
  const shared = Object.keys(calendarShares.get().active).filter((key) => key.startsWith('android:'));
  try {
    if (!(await mayReadAndroidCalendars())) {
      // Access was taken away in the system settings. That ends sharing, too.
      shared.forEach(stopSharing);
      return;
    }
    await syncAndroidCalendarEvents();
    shared.forEach((key) => attempts.delete(key));
  } catch {
    // A temporary read error removes nothing. The next round tries again.
    for (const key of shared) {
      attempts.set(key, { at: Date.now(), ok: false });
      const share = currentShare(key);
      if (share) setStatus(share, 'error');
    }
  }
}

function run(maxAge?: number): void {
  if (running) {
    again = true;
    return;
  }
  running = refreshShares(maxAge).finally(() => {
    running = undefined;
    if (again) {
      again = false;
      run();
    }
  });
}

/** Loads a calendar right after it was switched on. */
export function publishNow(key: CalendarKey): void {
  attempts.delete(key);
  if (key.startsWith('android:')) phoneAt = undefined;
  run();
}

export function startCalendarSharing(): () => void {
  if (publicDemo) return () => {};
  let stopped = false;
  const offs: (() => void)[] = [];
  void loadSharedCalendars().then(() => {
    if (stopped) return;
    applySettings();
    const settings = () => {
      const changed = applySettings();
      changed.forEach((key) => attempts.delete(key));
      if (changed.length) run();
    };
    let picked = nativeCalendarStore.get().selectedIds.join();
    const phoneSettings = () => {
      const next = nativeCalendarStore.get().selectedIds.join();
      settings();
      if (next === picked) return;
      picked = next;
      phoneAt = undefined;
      run();
    };
    const online = () => {
      for (const [key, last] of attempts) if (!last.ok) attempts.delete(key);
      phoneAt = undefined;
      run();
    };
    const visible = () => document.visibilityState === 'visible' && run(RESUME_MS);
    run();
    offs.push(
      onMinute(() => {
        run();
        if (Object.keys(sharedCalendars.get()).length) cleanOrphans(Date.now());
      }),
      configStore.subscribe(settings),
      nativeCalendarStore.subscribe(phoneSettings),
    );
    window.addEventListener('online', online);
    document.addEventListener('visibilitychange', visible);
    offs.push(
      () => window.removeEventListener('online', online),
      () => document.removeEventListener('visibilitychange', visible),
    );
  });
  return () => {
    stopped = true;
    offs.forEach((off) => off());
  };
}

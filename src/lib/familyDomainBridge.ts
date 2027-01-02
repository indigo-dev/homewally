import { gamesRecordsStore, gamesSettingsStore, type Records } from '../games/store';
import { isDayTimeBucket } from '../modules/dayProviders';
import { miniAppsStore } from '../modules/miniAppsStore';
import { isAnyModuleEnabled } from '../modules/registry';
import { timerStore } from '../timer/store';
import type { Member } from '../types';
import { birthdays } from './birthdays';
import { cleaningStore } from './cleaning';
import { normalizeHexColor } from './colors';
import { configStore } from './config';
import { departuresStore } from './departures';
import {
  EXTENDED_SYNC_DOMAINS,
  sanitizeSharedAvatar,
  toSharedBirthday,
  toSharedLocalEvent,
  toSharedMealRecords,
  toSharedMember,
  toSharedPinboardFact,
  toSharedPinboardNote,
  toSharedSchoolSubjects,
  toSharedSchoolTimetable,
  validRecordId,
  type DomainPayloadMap,
  type ExtendedSyncDomain,
} from './familyDomains';
import { financeStore } from './finance';
import { flatshareStore } from './flatshare';
import { healthStore } from './health';
import { isDemoId } from './id';
import { localEvents } from './localEvents';
import { mealsStore } from './meals';
import { medsStore } from './meds';
import { myDayStore, type MyDayTask } from './myday';
import { withStorageBatch, type Persisted } from './persisted';
import { petsStore } from './pets';
import {
  isPinboardCategory,
  pinboardFacts,
  pinboardNotes,
  returningPinboardNote,
  withPinboardMembers,
  type PinboardFact,
  type PinboardNote,
} from './pinboard';
import { defaultEmergencyPlan, preppingStore } from './prepping';
import { presenceStore } from './presence';
import { remindersStore } from './reminders';
import { parseSchool, parseTimetable } from './school';
import { schoolExtrasStore } from './schoolExtras';
import { createSharedCalendarsAdapter, resetSharedCalendars, sharedCalendars } from './sharedCalendarStore';
import { defaultStudySettings, sanitizeStudySettings, studySettingsStore, studyStore } from './study';
import { trainingStore } from './training';
import { wasteStore } from './waste';
import { weatherSettings } from './weather';

export interface DomainStoreAdapter {
  /** Returns current local non-demo sanitized records keyed by record ID. */
  read(): Record<string, Record<string, unknown>>;
  /**
   * Merges confirmed remote records into the local store while preserving strictly local-only fields
   * (photo avatars, pinboard coordinates, demo items, calendars, API keys, per-device settings).
   */
  apply(activeRecords: Record<string, Record<string, unknown>>, removedIds: readonly string[]): void;
  /** Subscribes to local store changes; callback is NOT fired while `apply()` is executing. */
  subscribe(listener: () => void): () => void;
  /** Only for areas where a record belongs to one device: whether this device may change it. */
  mayWrite?(type: 'put' | 'delete', id: string): boolean;
  /** Decides a conflict without asking. */
  settle?(id: string, local: 'active' | 'removed', remote: 'active' | 'removed'): 'local' | 'family';
  /** Called after every complete round with the server, `ids` are the records it has. */
  synced?(state: { pending: number; ids: readonly string[] }): void;
}

export type DomainStoreAdapters = Record<ExtendedSyncDomain, DomainStoreAdapter> & {
  sharedCalendars: ReturnType<typeof createSharedCalendarsAdapter>;
};

export interface ActiveDomainsSource {
  read(): ExtendedSyncDomain[];
  subscribe(listener: () => void): () => void;
}

/* ── Shared serialization & merge helpers ───────────────────────────────── */

function stripUndefinedValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((v) => v !== undefined).map(stripUndefinedValue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) out[k] = stripUndefinedValue(v);
    }
    return out;
  }
  return value;
}

function toRecord(value: object): Record<string, unknown> {
  return stripUndefinedValue(value) as Record<string, unknown>;
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function omitKeys(obj: Record<string, unknown>, ...keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!keys.includes(k)) out[k] = v;
  }
  return out;
}

/** Deterministically maps arbitrary strings (e.g. Transitous stop IDs) into Firestore-safe `^[a-zA-Z0-9:_-]{1,96}$` keys. */
function safeRecordKey(prefix: string, raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9:_-]/g, '_');
  const candidate = `${prefix}:${cleaned}`;
  if (candidate.length <= 96 && validRecordId(candidate)) return candidate;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `${prefix}:${cleaned.slice(0, 80 - prefix.length)}_${hex}`;
}

interface IdListSpec<T extends { id: string }> {
  prefix: string;
  tagKey?: string;
  tagValue?: string;
  omitOnRead?: string[];
  skip?: (item: T) => boolean;
}

function readIdList<T extends { id: string }>(
  out: Record<string, Record<string, unknown>>,
  items: readonly T[],
  spec: IdListSpec<T>,
): void {
  for (const item of items) {
    if (isDemoId(item.id) || !validRecordId(item.id) || spec.skip?.(item)) continue;
    const body = omitKeys(toRecord(item), 'id', ...(spec.omitOnRead ?? []));
    if (spec.tagKey && spec.tagValue !== undefined) body[spec.tagKey] = spec.tagValue;
    out[`${spec.prefix}${item.id}`] = body;
  }
}

function mergeIdList<T extends { id: string }>(
  existing: readonly T[],
  activeRecords: Record<string, Record<string, unknown>>,
  removedSet: ReadonlySet<string>,
  spec: Pick<IdListSpec<T>, 'prefix' | 'tagKey' | 'tagValue'>,
): Record<string, unknown>[] {
  const map = new Map<string, Record<string, unknown>>();
  for (const item of existing) {
    const key = `${spec.prefix}${item.id}`;
    if (!isDemoId(item.id) && removedSet.has(key)) continue;
    map.set(item.id, { ...item });
  }
  for (const [id, raw] of Object.entries(activeRecords)) {
    if (!id.startsWith(spec.prefix)) continue;
    const rec = asRecord(raw);
    if (!rec) continue;
    if (spec.tagKey && rec[spec.tagKey] !== spec.tagValue) continue;
    const itemId = id.slice(spec.prefix.length);
    if (!validRecordId(itemId)) continue;
    const prev = map.get(itemId);
    const cleaned = spec.tagKey ? omitKeys(rec, spec.tagKey) : { ...rec };
    if (prev && 'createdAt' in prev && cleaned.createdAt === undefined) cleaned.createdAt = prev.createdAt;
    map.set(itemId, { ...cleaned, id: itemId });
  }
  return [...map.values()];
}

/**
 * Wraps a `Persisted<T>` store into a `DomainStoreAdapter`.
 * Every remote `apply()` passes the merged snapshot through `store.restore(...)` so the store's own
 * runtime parser validates and sanitizes untrusted remote fields with zero unsafe type assertions.
 */
function createRestoringAdapter<T>(
  store: Persisted<T>,
  handlers: {
    read(state: T): Record<string, Record<string, unknown>>;
    merge(current: T, activeRecords: Record<string, Record<string, unknown>>, removedSet: ReadonlySet<string>): unknown;
  },
): DomainStoreAdapter {
  let applying = false;
  return {
    read: () => handlers.read(store.get()),
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        store.restore(handlers.merge(store.get(), activeRecords, new Set(removedIds)));
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return store.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── Active-Wapp discovery per device (only active Wapps open listeners) ── */

const DOMAIN_TO_MODULE = {
  meals: 'meals',
  birthdays: 'birthdays',
  school: 'timetable',
  waste: 'waste',
  prepping: 'prepping',
  cleaning: 'cleaning',
  reminders: 'reminders',
  pets: 'pets',
  health: 'health',
  flatshare: 'flatshare',
  games: 'games',
  weather: 'weather',
  departures: 'departures',
  study: 'study',
  timer: 'timer',
  finance: 'finance',
  meds: 'meds',
  training: 'training',
} as const;

export function getActiveSyncDomains(): ExtendedSyncDomain[] {
  const schoolEnabled = configStore.get().settings.schoolEnabled;
  const gamesEnabled = gamesSettingsStore.get().enabled;
  const miniApps = miniAppsStore.get();
  const out: ExtendedSyncDomain[] = ['members', 'pinboard', 'localEvents', 'myday'];
  for (const [dom, modId] of Object.entries(DOMAIN_TO_MODULE) as [
    keyof typeof DOMAIN_TO_MODULE,
    (typeof DOMAIN_TO_MODULE)[keyof typeof DOMAIN_TO_MODULE],
  ][]) {
    if (isAnyModuleEnabled(modId, schoolEnabled, gamesEnabled, miniApps)) {
      out.push(dom);
    }
  }
  // An empty store that is still loading would look like deleted calendars.
  if (sharedCalendars.isLoaded()) out.push('sharedCalendars');
  return out;
}

export function createActiveDomainsSource(): ActiveDomainsSource {
  return {
    read: getActiveSyncDomains,
    subscribe(listener) {
      let lastKey = getActiveSyncDomains().join(',');
      const check = () => {
        const nextKey = getActiveSyncDomains().join(',');
        if (nextKey !== lastKey) {
          lastKey = nextKey;
          listener();
        }
      };
      const offMini = miniAppsStore.subscribe(check);
      const offCfg = configStore.subscribe(check);
      const offGames = gamesSettingsStore.subscribe(check);
      const offShared = sharedCalendars.subscribe(check);
      return () => {
        offMini();
        offCfg();
        offGames();
        offShared();
      };
    },
  };
}

/* ── 1. Members (photo avatars & timetables preserved locally) ──────────── */

// Shared depth counter for adapters that mutate configStore (`members` and `school`)
// so applying one does not trigger a spurious dirty-sync echo in the other.
let configApplyingDepth = 0;

function parseRemoteAvatar(raw: unknown): Member['avatar'] {
  const a = asRecord(raw);
  if (!a) return { type: 'initials' };
  if (a.type === 'emoji' && typeof a.value === 'string') return sanitizeSharedAvatar({ type: 'emoji', value: a.value });
  if (a.type === 'svg' && (a.pack === 'illustrated' || a.pack === 'geometric') && typeof a.id === 'string') {
    return sanitizeSharedAvatar({ type: 'svg', pack: a.pack, id: a.id });
  }
  return { type: 'initials' };
}

function createMembersAdapter(): DomainStoreAdapter {
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      for (const m of configStore.get().members) {
        const rec = toSharedMember(m);
        if (rec) out[rec.id] = toRecord(rec.payload);
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      configApplyingDepth++;
      try {
        const removedSet = new Set(removedIds);
        configStore.set((cur) => {
          const existingById = new Map(cur.members.map((m) => [m.id, m]));
          const next: Member[] = [];
          const seen = new Set<string>();

          for (const m of cur.members) {
            if (m.demo) {
              next.push(m);
              continue;
            }
            if (removedSet.has(m.id)) continue;
            const remote = asRecord(activeRecords[m.id]);
            if (remote && typeof remote.name === 'string') {
              seen.add(m.id);
              next.push({
                ...m,
                name: remote.name,
                color: normalizeHexColor(typeof remote.color === 'string' ? remote.color : '') ?? m.color,
                avatar: m.avatar.type === 'image' ? m.avatar : remote.avatar ? parseRemoteAvatar(remote.avatar) : m.avatar,
              });
            } else {
              next.push(m);
            }
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            if (seen.has(id) || existingById.has(id) || !validRecordId(id)) continue;
            const remote = asRecord(raw);
            if (!remote || typeof remote.name !== 'string' || !remote.name.trim()) continue;
            next.push({
              id,
              name: remote.name,
              color: normalizeHexColor(typeof remote.color === 'string' ? remote.color : '') ?? '#3b82f6',
              avatar: parseRemoteAvatar(remote.avatar),
            });
          }

          const nextIds = new Set(next.map((m) => m.id));
          const calendars =
            removedSet.size > 0
              ? cur.calendars.map((cal) => ({ ...cal, memberIds: cal.memberIds.filter((id) => nextIds.has(id)) }))
              : cur.calendars;
          return { ...cur, members: next, calendars };
        });
      } finally {
        configApplyingDepth--;
      }
    },
    subscribe(listener) {
      return configStore.subscribe(() => {
        if (configApplyingDepth === 0) listener();
      });
    },
  };
}

/* ── 2. Pinboard Notes & Facts (pinboard x/y/size/z coordinates preserved per device) ── */

const FACT_PREFIX = 'fact:';

function stringList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];
}

function createPinboardAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      for (const item of pinboardNotes.get()) {
        const rec = toSharedPinboardNote(item);
        if (rec) out[rec.id] = toRecord(rec.payload);
      }
      for (const fact of pinboardFacts.get()) {
        const rec = toSharedPinboardFact(fact);
        if (rec) out[rec.id] = toRecord(rec.payload);
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        pinboardNotes.set((cur) => {
          const byId = new Map(cur.map((t) => [t.id, t]));
          const next: PinboardNote[] = [];
          const seen = new Set<string>();

          for (const item of cur) {
            if (isDemoId(item.id)) {
              next.push(item);
              continue;
            }
            if (removedSet.has(item.id)) continue;
            const remote = asRecord(activeRecords[item.id]);
            if (remote && remote.kind !== 'fact' && typeof remote.text === 'string') {
              seen.add(item.id);
              const done = Boolean(remote.done);
              next.push({
                ...withPinboardMembers(item.done && !done ? returningPinboardNote(item) : item, stringList(remote.memberIds)),
                text: remote.text,
                due: typeof remote.due === 'string' ? remote.due : undefined,
                done,
                doneAt: done && typeof remote.doneAt === 'number' ? remote.doneAt : undefined,
              });
            } else {
              next.push(item);
            }
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            if (id.startsWith(FACT_PREFIX) || seen.has(id) || byId.has(id) || !validRecordId(id)) continue;
            const remote = asRecord(raw);
            if (!remote || remote.kind === 'fact' || typeof remote.text !== 'string' || !remote.text.trim()) continue;
            const done = Boolean(remote.done);
            next.push({
              id,
              text: remote.text,
              memberIds: stringList(remote.memberIds),
              ...(typeof remote.due === 'string' ? { due: remote.due } : {}),
              done,
              ...(done && typeof remote.doneAt === 'number' ? { doneAt: remote.doneAt } : {}),
              createdAt: Date.now(),
            });
          }

          return next;
        });

        pinboardFacts.set((cur) => {
          const byId = new Map(cur.map((f) => [f.id, f]));
          const next: PinboardFact[] = [];
          const seen = new Set<string>();

          for (const item of cur) {
            if (isDemoId(item.id)) {
              next.push(item);
              continue;
            }
            const key = `${FACT_PREFIX}${item.id}`;
            if (removedSet.has(key)) continue;
            const remote = asRecord(activeRecords[key]);
            if (remote && remote.kind === 'fact' && typeof remote.title === 'string' && typeof remote.value === 'string') {
              seen.add(item.id);
              next.push({
                ...item,
                category: isPinboardCategory(remote.category) ? remote.category : 'misc',
                title: remote.title,
                value: remote.value,
                note: typeof remote.note === 'string' && remote.note.trim() ? remote.note : undefined,
                memberIds: stringList(remote.memberIds),
                masked: remote.masked === true ? true : undefined,
                updatedAt: Date.now(),
              });
            } else {
              next.push(item);
            }
          }

          for (const [key, raw] of Object.entries(activeRecords)) {
            if (!key.startsWith(FACT_PREFIX)) continue;
            const id = key.slice(FACT_PREFIX.length);
            if (!id || seen.has(id) || byId.has(id) || !validRecordId(id)) continue;
            const remote = asRecord(raw);
            if (!remote || remote.kind !== 'fact' || typeof remote.title !== 'string' || !remote.title.trim()) continue;
            if (typeof remote.value !== 'string' || !remote.value.trim()) continue;
            next.push({
              id,
              category: isPinboardCategory(remote.category) ? remote.category : 'misc',
              title: remote.title,
              value: remote.value,
              ...(typeof remote.note === 'string' && remote.note.trim() ? { note: remote.note } : {}),
              memberIds: stringList(remote.memberIds),
              ...(remote.masked === true ? { masked: true } : {}),
              createdAt: Date.now(),
            });
          }

          return next;
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      const offNotes = pinboardNotes.subscribe(() => {
        if (!applying) listener();
      });
      const offFacts = pinboardFacts.subscribe(() => {
        if (!applying) listener();
      });
      return () => {
        offNotes();
        offFacts();
      };
    },
  };
}

/* ── 3–5. Local Events, Meals & Birthdays ───────────────────────────────── */

const createLocalEventsAdapter = () =>
  createRestoringAdapter(localEvents, {
    read(list) {
      const out: Record<string, Record<string, unknown>> = {};
      for (const ev of list) {
        const rec = toSharedLocalEvent(ev);
        if (rec) out[rec.id] = toRecord(rec.payload);
      }
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      return mergeIdList(cur, activeRecords, removedSet, { prefix: '' }).map((item) => ({
        createdAt: Date.now(),
        ...item,
      }));
    },
  });

const createMealsAdapter = () =>
  createRestoringAdapter(mealsStore, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      for (const rec of toSharedMealRecords(state)) out[rec.id] = toRecord(rec.payload);
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      const plan: Record<string, unknown> = { ...cur.plan };
      for (const id of removedSet) {
        if (id.startsWith('slot:')) delete plan[id.slice(5)];
      }
      for (const [id, raw] of Object.entries(activeRecords)) {
        const rec = asRecord(raw);
        if (rec?.kind === 'slot' && id.startsWith('slot:') && typeof rec.ymd === 'string' && typeof rec.slot === 'string') {
          const meal: Record<string, unknown> = {};
          if (typeof rec.recipeId === 'string' && rec.recipeId) meal.recipeId = rec.recipeId;
          if (typeof rec.customTitle === 'string' && rec.customTitle) meal.customTitle = rec.customTitle;
          if (typeof rec.cookMemberId === 'string' && rec.cookMemberId) meal.cookMemberId = rec.cookMemberId;
          if (typeof rec.notes === 'string' && rec.notes) meal.notes = rec.notes;
          if (meal.recipeId || meal.customTitle) plan[`${rec.ymd}:${rec.slot}`] = meal;
        }
      }
      const recipes = mergeIdList(cur.recipes, activeRecords, removedSet, {
        prefix: 'recipe:',
        tagKey: 'kind',
        tagValue: 'recipe',
      });
      return { ...cur, plan, recipes };
    },
  });

const createBirthdaysAdapter = () =>
  createRestoringAdapter(birthdays, {
    read(list) {
      const out: Record<string, Record<string, unknown>> = {};
      for (const b of list) {
        const rec = toSharedBirthday(b);
        if (rec) out[rec.id] = toRecord(rec.payload);
      }
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      return mergeIdList(cur, activeRecords, removedSet, { prefix: '' }).map((item) => ({
        createdAt: Date.now(),
        ...item,
      }));
    },
  });

/* ── 6. School (timetables, subjects, teachers, homework, exams, supplies, grades, reportCards, packHints) ─ */

function createSchoolAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const cfg = configStore.get();
      const subj = toSharedSchoolSubjects(cfg.school);
      out[subj.id] = toRecord(subj.payload);
      for (const m of cfg.members) {
        if (m.demo || !m.timetable) continue;
        const tt = toSharedSchoolTimetable(m.id, m.timetable);
        if (tt) out[tt.id] = toRecord(tt.payload);
      }
      const extras = schoolExtrasStore.get();
      readIdList(out, extras.teachers, { prefix: 'teacher:', tagKey: 'kind', tagValue: 'teacher' });
      readIdList(out, extras.homework, { prefix: 'homework:', tagKey: 'kind', tagValue: 'homework', omitOnRead: ['createdAt'] });
      readIdList(out, extras.exams, { prefix: 'exam:', omitOnRead: ['createdAt'] });
      readIdList(out, extras.supplies, { prefix: 'supply:' });
      readIdList(out, extras.grades, { prefix: 'grade:' });
      readIdList(out, extras.reportCards, { prefix: 'report:', tagKey: 'kind', tagValue: 'report' });
      readIdList(out, extras.dayOverrides ?? [], { prefix: 'override:', tagKey: 'kind', tagValue: 'override' });
      for (const [subjectId, hint] of Object.entries(extras.packHints)) {
        if (validRecordId(subjectId) && hint.trim()) out[`pack:${subjectId}`] = { kind: 'pack', subjectId, hint: hint.trim() };
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        const hasConfigChange =
          Boolean(activeRecords.subjects) ||
          Object.keys(activeRecords).some((k) => k.startsWith('tt:')) ||
          removedIds.some((k) => k.startsWith('tt:'));

        if (hasConfigChange) {
          configApplyingDepth++;
          try {
            configStore.set((cur) => {
              const rawSubj = asRecord(activeRecords.subjects);
              const school = rawSubj?.kind === 'subjects' ? parseSchool(rawSubj) : cur.school;
              const members = cur.members.map((m) => {
                if (m.demo) return m;
                const key = `tt:${m.id}`;
                if (removedSet.has(key)) {
                  const { timetable: _drop, ...rest } = m;
                  void _drop;
                  return rest;
                }
                const rawTt = asRecord(activeRecords[key]);
                if (rawTt?.kind === 'timetable') {
                  const parsed = parseTimetable(omitKeys(rawTt, 'kind', 'memberId'));
                  if (parsed) return { ...m, timetable: parsed };
                }
                return m;
              });
              return { ...cur, school, members };
            });
          } finally {
            configApplyingDepth--;
          }
        }

        const cur = schoolExtrasStore.get();
        const packHints: Record<string, string> = { ...cur.packHints };
        for (const id of removedSet) {
          if (id.startsWith('pack:')) delete packHints[id.slice(5)];
        }
        for (const [id, raw] of Object.entries(activeRecords)) {
          const rec = asRecord(raw);
          if (rec?.kind === 'pack' && id.startsWith('pack:') && typeof rec.hint === 'string') {
            const subjectId = id.slice(5);
            if (validRecordId(subjectId)) packHints[subjectId] = rec.hint;
          }
        }
        schoolExtrasStore.restore({
          ...cur,
          teachers: mergeIdList(cur.teachers, activeRecords, removedSet, { prefix: 'teacher:', tagKey: 'kind', tagValue: 'teacher' }),
          homework: mergeIdList(cur.homework, activeRecords, removedSet, { prefix: 'homework:', tagKey: 'kind', tagValue: 'homework' }),
          exams: mergeIdList(cur.exams, activeRecords, removedSet, { prefix: 'exam:' }),
          supplies: mergeIdList(cur.supplies, activeRecords, removedSet, { prefix: 'supply:' }),
          grades: mergeIdList(cur.grades, activeRecords, removedSet, { prefix: 'grade:' }),
          reportCards: mergeIdList(cur.reportCards, activeRecords, removedSet, { prefix: 'report:', tagKey: 'kind', tagValue: 'report' }),
          dayOverrides: mergeIdList(cur.dayOverrides ?? [], activeRecords, removedSet, {
            prefix: 'override:',
            tagKey: 'kind',
            tagValue: 'override',
          }),
          packHints,
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      const offConfig = configStore.subscribe(() => {
        if (!applying && configApplyingDepth === 0) listener();
      });
      const offExtras = schoolExtrasStore.subscribe(() => {
        if (!applying) listener();
      });
      return () => {
        offConfig();
        offExtras();
      };
    },
  };
}

/* ── 7–17. Restoring Adapters for Remaining Extended Domains ────────────── */

const createWasteAdapter = () =>
  createRestoringAdapter(wasteStore, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      readIdList(out, state.bins, { prefix: 'bin:' });
      for (const [key, ts] of Object.entries(state.putOut)) {
        const binId = key.split(':')[0];
        if (!binId || isDemoId(binId)) continue;
        out[safeRecordKey('putout', key)] = { key, ts };
      }
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      const putOut: Record<string, string> = { ...cur.putOut };
      for (const key of Object.keys(putOut)) {
        if (removedSet.has(safeRecordKey('putout', key))) delete putOut[key];
      }
      for (const [id, raw] of Object.entries(activeRecords)) {
        const rec = asRecord(raw);
        if (id.startsWith('putout:') && rec && typeof rec.key === 'string' && typeof rec.ts === 'string') {
          putOut[rec.key] = rec.ts;
        }
      }
      return {
        bins: mergeIdList(cur.bins, activeRecords, removedSet, { prefix: 'bin:' }),
        putOut,
      };
    },
  });

const createPreppingAdapter = () =>
  createRestoringAdapter(preppingStore, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      readIdList(out, state.items, { prefix: 'item:', tagKey: 'kind', tagValue: 'item' });
      readIdList(out, state.customChecklist, { prefix: 'check:', tagKey: 'kind', tagValue: 'check' });
      const hasMeta =
        state.checkedIds.length > 0 ||
        !!state.skippedIds ||
        !!state.drilledOn ||
        Object.keys(state.slotNotes ?? {}).length > 0 ||
        state.scenarioChecked.length > 0 ||
        state.plan.contacts.length > 0 ||
        Object.entries(state.plan).some(([k, v]) => k !== 'contacts' && typeof v === 'string' && v.trim() !== '');
      if (hasMeta) {
        out['state:meta'] = toRecord({
          kind: 'meta',
          checkedIds: state.checkedIds,
          ...(state.skippedIds ? { skippedIds: state.skippedIds } : {}),
          ...(state.slotNotes && Object.keys(state.slotNotes).length > 0 ? { slotNotes: state.slotNotes } : {}),
          scenarioChecked: state.scenarioChecked,
          plan: state.plan,
          ...(state.drilledOn ? { drilledOn: state.drilledOn } : {}),
        });
      }
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      let checkedIds: unknown = cur.checkedIds;
      let skippedIds: unknown = cur.skippedIds;
      let slotNotes: unknown = cur.slotNotes;
      let scenarioChecked: unknown = cur.scenarioChecked;
      let plan: unknown = cur.plan;
      let drilledOn: unknown = cur.drilledOn;

      if (removedSet.has('state:meta')) {
        checkedIds = [];
        skippedIds = undefined;
        slotNotes = {};
        scenarioChecked = [];
        plan = defaultEmergencyPlan();
        drilledOn = undefined;
      }
      const meta = asRecord(activeRecords['state:meta']);
      if (meta?.kind === 'meta') {
        if (Array.isArray(meta.checkedIds)) checkedIds = meta.checkedIds;
        if (Array.isArray(meta.skippedIds)) skippedIds = meta.skippedIds;
        if (asRecord(meta.slotNotes)) slotNotes = meta.slotNotes;
        if (Array.isArray(meta.scenarioChecked)) scenarioChecked = meta.scenarioChecked;
        if (asRecord(meta.plan)) plan = meta.plan;
        if (typeof meta.drilledOn === 'string') drilledOn = meta.drilledOn;
      }
      return {
        items: mergeIdList(cur.items, activeRecords, removedSet, { prefix: 'item:', tagKey: 'kind', tagValue: 'item' }),
        customChecklist: mergeIdList(cur.customChecklist, activeRecords, removedSet, {
          prefix: 'check:',
          tagKey: 'kind',
          tagValue: 'check',
        }),
        checkedIds,
        ...(skippedIds ? { skippedIds } : {}),
        slotNotes,
        scenarioChecked,
        plan,
        ...(drilledOn ? { drilledOn } : {}),
        ...(cur.shoppingLinks && Object.keys(cur.shoppingLinks).length > 0 ? { shoppingLinks: cur.shoppingLinks } : {}),
      };
    },
  });

const createCleaningAdapter = () =>
  createRestoringAdapter(cleaningStore, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      readIdList(out, state.tasks, { prefix: 'task:', tagKey: 'kind', tagValue: 'task' });
      readIdList(out, state.logs, { prefix: 'log:', tagKey: 'kind', tagValue: 'log' });
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      return {
        tasks: mergeIdList(cur.tasks, activeRecords, removedSet, { prefix: 'task:', tagKey: 'kind', tagValue: 'task' }),
        logs: mergeIdList(cur.logs, activeRecords, removedSet, { prefix: 'log:', tagKey: 'kind', tagValue: 'log' }),
      };
    },
  });

const createRemindersAdapter = () =>
  createRestoringAdapter(remindersStore, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      readIdList(out, state.entities, { prefix: 'ent:', tagKey: 'recType', tagValue: 'entity' });
      readIdList(out, state.items, { prefix: 'item:', tagKey: 'recType', tagValue: 'item', skip: (i) => isDemoId(i.entityId) });
      readIdList(out, state.logs, { prefix: 'log:', tagKey: 'recType', tagValue: 'log' });
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      return {
        entities: mergeIdList(cur.entities, activeRecords, removedSet, { prefix: 'ent:', tagKey: 'recType', tagValue: 'entity' }),
        items: mergeIdList(cur.items, activeRecords, removedSet, { prefix: 'item:', tagKey: 'recType', tagValue: 'item' }),
        logs: mergeIdList(cur.logs, activeRecords, removedSet, { prefix: 'log:', tagKey: 'recType', tagValue: 'log' }),
      };
    },
  });

const createPetsAdapter = () =>
  createRestoringAdapter(petsStore, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      readIdList(out, state.pets, { prefix: 'pet:', tagKey: 'recType', tagValue: 'pet' });
      readIdList(out, state.tasks, { prefix: 'task:', tagKey: 'recType', tagValue: 'task', skip: (t) => isDemoId(t.petId) });
      readIdList(out, state.logs, { prefix: 'log:', tagKey: 'recType', tagValue: 'log' });
      readIdList(out, state.supplies, { prefix: 'supply:', tagKey: 'recType', tagValue: 'supply', skip: (x) => isDemoId(x.petId) });
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      const logs = mergeIdList(cur.logs, activeRecords, removedSet, { prefix: 'log:', tagKey: 'recType', tagValue: 'log' }).sort(
        (a, b) => (Number(b.completedAt) || 0) - (Number(a.completedAt) || 0),
      );
      return {
        supplies: mergeIdList(cur.supplies, activeRecords, removedSet, { prefix: 'supply:', tagKey: 'recType', tagValue: 'supply' }),
        pets: mergeIdList(cur.pets, activeRecords, removedSet, { prefix: 'pet:', tagKey: 'recType', tagValue: 'pet' }),
        tasks: mergeIdList(cur.tasks, activeRecords, removedSet, { prefix: 'task:', tagKey: 'recType', tagValue: 'task' }),
        logs,
      };
    },
  });

const createHealthAdapter = () =>
  createRestoringAdapter(healthStore, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      for (const [mid, prof] of Object.entries(state.profiles)) {
        if (isDemoId(mid) || !validRecordId(mid)) continue;
        out[`prof:${mid}`] = { recType: 'profile', ...omitKeys(toRecord(prof), 'memberId') };
      }
      readIdList(out, state.vaccines, { prefix: 'vac:', tagKey: 'recType', tagValue: 'vaccine', skip: (v) => isDemoId(v.memberId) });
      readIdList(out, state.allergies, { prefix: 'alg:', tagKey: 'recType', tagValue: 'allergy', skip: (a) => isDemoId(a.memberId) });
      readIdList(out, state.conditions, { prefix: 'cond:', tagKey: 'recType', tagValue: 'condition', skip: (c) => isDemoId(c.memberId) });
      readIdList(out, state.checkups, { prefix: 'chk:', tagKey: 'recType', tagValue: 'checkup', skip: (c) => isDemoId(c.memberId) });
      readIdList(out, state.appointments, {
        prefix: 'apt:',
        tagKey: 'recType',
        tagValue: 'appointment',
        skip: (a) => isDemoId(a.memberId),
      });
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      const profiles: Record<string, Record<string, unknown>> = {};
      for (const [mid, prof] of Object.entries(cur.profiles)) {
        if (!isDemoId(mid) && removedSet.has(`prof:${mid}`)) continue;
        profiles[mid] = { ...prof };
      }
      for (const [id, raw] of Object.entries(activeRecords)) {
        if (!id.startsWith('prof:')) continue;
        const rec = asRecord(raw);
        const mid = id.slice(5);
        if (rec?.recType === 'profile' && validRecordId(mid)) {
          profiles[mid] = { ...omitKeys(rec, 'recType'), memberId: mid };
        }
      }
      return {
        profiles,
        vaccines: mergeIdList(cur.vaccines, activeRecords, removedSet, { prefix: 'vac:', tagKey: 'recType', tagValue: 'vaccine' }),
        allergies: mergeIdList(cur.allergies, activeRecords, removedSet, { prefix: 'alg:', tagKey: 'recType', tagValue: 'allergy' }),
        conditions: mergeIdList(cur.conditions, activeRecords, removedSet, { prefix: 'cond:', tagKey: 'recType', tagValue: 'condition' }),
        checkups: mergeIdList(cur.checkups, activeRecords, removedSet, { prefix: 'chk:', tagKey: 'recType', tagValue: 'checkup' }),
        appointments: mergeIdList(cur.appointments, activeRecords, removedSet, {
          prefix: 'apt:',
          tagKey: 'recType',
          tagValue: 'appointment',
        }),
      };
    },
  });

const createFlatshareAdapter = () =>
  createRestoringAdapter(flatshareStore, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      readIdList(out, state.supplies, { prefix: 'supply:', tagKey: 'kind', tagValue: 'supply' });
      readIdList(out, state.rules, { prefix: 'rule:', tagKey: 'kind', tagValue: 'rule' });
      readIdList(out, state.notes, { prefix: 'note:', tagKey: 'kind', tagValue: 'note' });
      // one record per answer, so that two people can answer at the same time
      for (const [noteId, answers] of Object.entries(state.replies)) {
        for (const [memberId, reply] of Object.entries(answers)) {
          const id = `reply:${noteId}:${memberId}`;
          if (!isDemoId(noteId) && !isDemoId(memberId) && !noteId.includes(':') && validRecordId(id))
            out[id] = { kind: 'reply', noteId, memberId, reply };
        }
      }
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      const replies: Record<string, Record<string, unknown>> = {};
      for (const [noteId, answers] of Object.entries(cur.replies)) {
        replies[noteId] = Object.fromEntries(Object.entries(answers).filter(([mid]) => !removedSet.has(`reply:${noteId}:${mid}`)));
      }
      for (const [id, raw] of Object.entries(activeRecords)) {
        const rec = asRecord(raw);
        const [prefix, noteId, ...rest] = id.split(':');
        const mid = rest.join(':');
        if (prefix !== 'reply' || rec?.kind !== 'reply' || !validRecordId(noteId) || !validRecordId(mid)) continue;
        replies[noteId] = { ...replies[noteId], [mid]: rec.reply };
      }
      return {
        supplies: mergeIdList(cur.supplies, activeRecords, removedSet, { prefix: 'supply:', tagKey: 'kind', tagValue: 'supply' }),
        rules: mergeIdList(cur.rules, activeRecords, removedSet, { prefix: 'rule:', tagKey: 'kind', tagValue: 'rule' }),
        notes: mergeIdList(cur.notes, activeRecords, removedSet, { prefix: 'note:', tagKey: 'kind', tagValue: 'note' }),
        replies,
      };
    },
  });

const createGamesAdapter = () =>
  createRestoringAdapter(gamesRecordsStore, {
    read(records) {
      const out: Record<string, Record<string, unknown>> = {};
      for (const [key, byPlayer] of Object.entries(records)) {
        const cleanScores: Record<string, number> = {};
        for (const [player, val] of Object.entries(byPlayer)) {
          if (!isDemoId(player) && typeof val === 'number' && Number.isFinite(val)) cleanScores[player] = val;
        }
        if (Object.keys(cleanScores).length > 0) out[safeRecordKey('rec', key)] = { kind: 'record', key, scores: cleanScores };
      }
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      const next: Records = {};
      for (const [k, v] of Object.entries(cur)) {
        if (!removedSet.has(safeRecordKey('rec', k))) next[k] = { ...v };
      }
      for (const raw of Object.values(activeRecords)) {
        const rec = asRecord(raw);
        const scores = asRecord(rec?.scores);
        if (rec?.kind === 'record' && typeof rec.key === 'string' && scores) {
          const merged: Record<string, number> = { ...(next[rec.key] ?? {}) };
          for (const [p, val] of Object.entries(scores)) {
            if (typeof val === 'number' && Number.isFinite(val)) merged[p] = val;
          }
          next[rec.key] = merged;
        }
      }
      return next;
    },
  });

const createWeatherAdapter = () =>
  createRestoringAdapter(weatherSettings, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      readIdList(out, state.places, { prefix: 'place:', tagKey: 'kind', tagValue: 'place' });
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      return {
        ...cur,
        places: mergeIdList(cur.places, activeRecords, removedSet, { prefix: 'place:', tagKey: 'kind', tagValue: 'place' }),
      };
    },
  });

const createDeparturesAdapter = () =>
  createRestoringAdapter(departuresStore, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      for (const stop of state.stops) {
        if (!isDemoId(stop.id)) out[safeRecordKey('stop', stop.id)] = { kind: 'stop', ...toRecord(stop) };
      }
      readIdList(out, state.routes, { prefix: 'route:', tagKey: 'kind', tagValue: 'route' });
      if (state.home) out.home = { kind: 'home', ...toRecord(state.home) };
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      const stops = new Map<string, Record<string, unknown>>();
      for (const s of cur.stops) {
        if (!isDemoId(s.id) && removedSet.has(safeRecordKey('stop', s.id))) continue;
        stops.set(s.id, { ...s });
      }
      let home: unknown = removedSet.has('home') ? undefined : cur.home;
      for (const [id, raw] of Object.entries(activeRecords)) {
        const rec = asRecord(raw);
        if (!rec) continue;
        if (rec.kind === 'stop' && typeof rec.id === 'string' && rec.id && !isDemoId(rec.id)) {
          stops.set(rec.id, omitKeys(rec, 'kind'));
        } else if (rec.kind === 'home' && id === 'home') {
          home = omitKeys(rec, 'kind');
        }
      }
      return {
        ...cur,
        stops: [...stops.values()],
        routes: mergeIdList(cur.routes, activeRecords, removedSet, { prefix: 'route:', tagKey: 'kind', tagValue: 'route' }),
        home,
      };
    },
  });

const createStudyAdapter = (): DomainStoreAdapter => {
  let applying = false;
  const termKey = () => {
    const s = studySettingsStore.get();
    return `${s.termType}|${s.termName}|${s.termStart}|${s.termEnd}|${s.targetCredits}`;
  };
  return {
    read() {
      const state = studyStore.get();
      const s = studySettingsStore.get();
      const def = defaultStudySettings();
      const out: Record<string, Record<string, unknown>> = {};
      readIdList(out, state.courses, { prefix: 'course:' });
      readIdList(out, state.deadlines, { prefix: 'deadline:' });
      readIdList(out, state.sessions, { prefix: 'session:' });
      const hasCustomTerm =
        s.termType !== def.termType ||
        s.termName !== def.termName ||
        s.termStart !== def.termStart ||
        s.termEnd !== def.termEnd ||
        s.targetCredits !== def.targetCredits;
      if (hasCustomTerm) {
        out['term:meta'] = toRecord({
          termType: s.termType,
          termName: s.termName,
          termStart: s.termStart,
          termEnd: s.termEnd,
          targetCredits: s.targetCredits,
        });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        const cur = studyStore.get();
        studyStore.restore({
          courses: mergeIdList(cur.courses, activeRecords, removedSet, { prefix: 'course:' }),
          deadlines: mergeIdList(cur.deadlines, activeRecords, removedSet, { prefix: 'deadline:' }),
          sessions: mergeIdList(cur.sessions, activeRecords, removedSet, { prefix: 'session:' }),
        });
        const remoteTerm = asRecord(activeRecords['term:meta']);
        if (remoteTerm) {
          studySettingsStore.set((curSet) =>
            sanitizeStudySettings({
              ...curSet,
              ...(remoteTerm.termType === 'semester' || remoteTerm.termType === 'trimester' ? { termType: remoteTerm.termType } : {}),
              ...(typeof remoteTerm.termName === 'string' ? { termName: remoteTerm.termName } : {}),
              ...(typeof remoteTerm.termStart === 'string' ? { termStart: remoteTerm.termStart } : {}),
              ...(typeof remoteTerm.termEnd === 'string' ? { termEnd: remoteTerm.termEnd } : {}),
              ...(typeof remoteTerm.targetCredits === 'number' ? { targetCredits: remoteTerm.targetCredits } : {}),
            }),
          );
        }
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      let lastTerm = termKey();
      const offStudy = studyStore.subscribe(() => {
        if (!applying) listener();
      });
      const offSettings = studySettingsStore.subscribe(() => {
        const nextTerm = termKey();
        if (nextTerm !== lastTerm) {
          lastTerm = nextTerm;
          if (!applying) listener();
        }
      });
      return () => {
        offStudy();
        offSettings();
      };
    },
  };
};

const createTimerAdapter = () =>
  createRestoringAdapter(timerStore, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      readIdList(out, state.sessions, { prefix: 'session:', tagKey: 'kind', tagValue: 'session' });
      readIdList(out, state.favorites, { prefix: 'favorite:', tagKey: 'kind', tagValue: 'favorite' });
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      return {
        ...cur,
        sessions: mergeIdList(cur.sessions, activeRecords, removedSet, { prefix: 'session:', tagKey: 'kind', tagValue: 'session' }),
        favorites: mergeIdList(cur.favorites, activeRecords, removedSet, { prefix: 'favorite:', tagKey: 'kind', tagValue: 'favorite' }),
      };
    },
  });

const createFinanceAdapter = () =>
  createRestoringAdapter(financeStore, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      for (const p of state.plans) {
        if (!isDemoId(p.memberId) && validRecordId(p.memberId)) out[`plan:${p.memberId}`] = toRecord(p);
      }
      for (const paid of state.paid) {
        if (!isDemoId(paid.memberId)) out[safeRecordKey('paid', `${paid.memberId}:${paid.period}`)] = toRecord(paid);
      }
      readIdList(out, state.expenses, { prefix: 'expense:' });
      readIdList(out, state.groups ?? [], { prefix: 'group:' });
      readIdList(out, state.chores, { prefix: 'chore:' });
      readIdList(out, state.choreLogs, { prefix: 'chorelog:' });
      readIdList(out, state.allowanceTxs ?? [], { prefix: 'tx:' });
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      const plans = new Map<string, Record<string, unknown>>();
      for (const p of cur.plans) {
        if (!isDemoId(p.memberId) && removedSet.has(`plan:${p.memberId}`)) continue;
        plans.set(p.memberId, { ...p });
      }
      const paid = new Map<string, Record<string, unknown>>();
      for (const p of cur.paid) {
        if (!isDemoId(p.memberId) && removedSet.has(safeRecordKey('paid', `${p.memberId}:${p.period}`))) continue;
        paid.set(`${p.memberId}:${p.period}`, { ...p });
      }
      for (const [id, raw] of Object.entries(activeRecords)) {
        const rec = asRecord(raw);
        if (!rec) continue;
        if (id.startsWith('plan:') && typeof rec.memberId === 'string' && validRecordId(rec.memberId)) {
          plans.set(rec.memberId, { ...rec });
        } else if (
          id.startsWith('paid:') &&
          typeof rec.memberId === 'string' &&
          typeof rec.period === 'string' &&
          !isDemoId(rec.memberId)
        ) {
          paid.set(`${rec.memberId}:${rec.period}`, { ...rec });
        }
      }
      return {
        plans: [...plans.values()],
        paid: [...paid.values()],
        expenses: mergeIdList(cur.expenses, activeRecords, removedSet, { prefix: 'expense:' }),
        groups: mergeIdList(cur.groups ?? [], activeRecords, removedSet, { prefix: 'group:' }),
        chores: mergeIdList(cur.chores, activeRecords, removedSet, { prefix: 'chore:' }),
        choreLogs: mergeIdList(cur.choreLogs, activeRecords, removedSet, { prefix: 'chorelog:' }),
        allowanceTxs: mergeIdList(cur.allowanceTxs ?? [], activeRecords, removedSet, { prefix: 'tx:' }),
      };
    },
  });

const createMedsAdapter = () =>
  createRestoringAdapter(medsStore, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      readIdList(out, state.medications, { prefix: 'med:' });
      readIdList(out, state.logs, { prefix: 'log:', skip: (l) => isDemoId(l.medId) });
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      return {
        ...cur,
        medications: mergeIdList(cur.medications, activeRecords, removedSet, { prefix: 'med:' }),
        logs: mergeIdList(cur.logs, activeRecords, removedSet, { prefix: 'log:' }),
      };
    },
  });

const createTrainingAdapter = () =>
  createRestoringAdapter(trainingStore, {
    read(state) {
      const out: Record<string, Record<string, unknown>> = {};
      readIdList(out, state.plan, { prefix: 'plan:', tagKey: 'kind', tagValue: 'plan' });
      readIdList(out, state.logs, { prefix: 'log:', tagKey: 'kind', tagValue: 'log' });
      return out;
    },
    merge(cur, activeRecords, removedSet) {
      return {
        plan: mergeIdList(cur.plan, activeRecords, removedSet, { prefix: 'plan:', tagKey: 'kind', tagValue: 'plan' }),
        logs: mergeIdList(cur.logs, activeRecords, removedSet, { prefix: 'log:', tagKey: 'kind', tagValue: 'log' }),
      };
    },
  });

const PRESENCE_PREFIX = 'presence:';

function createMyDayAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      for (const task of myDayStore.get().tasks) {
        if (isDemoId(task.id) || !validRecordId(task.id) || !task.text.trim()) continue;
        out[task.id] = toRecord({
          text: task.text,
          note: task.note,
          memberIds: [...task.memberIds],
          due: task.due,
          recurrence: task.recurrence,
          completedDates: task.completedDates?.length ? [...task.completedDates] : undefined,
          bucket: task.bucket,
          done: task.done,
          createdAt: task.createdAt,
          doneAt: task.doneAt,
        });
      }
      // who is at home: one record per person. Older versions skip it, because it has no text.
      for (const [memberId, entry] of Object.entries(presenceStore.get())) {
        const id = `${PRESENCE_PREFIX}${memberId}`;
        if (!isDemoId(memberId) && validRecordId(id)) out[id] = toRecord({ kind: 'presence', ...entry });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      const removed = new Set(removedIds);
      applying = true;
      try {
        const presence: Record<string, unknown> = { ...presenceStore.get() };
        for (const id of removed) if (id.startsWith(PRESENCE_PREFIX)) delete presence[id.slice(PRESENCE_PREFIX.length)];
        for (const [id, raw] of Object.entries(activeRecords)) {
          const memberId = id.slice(PRESENCE_PREFIX.length);
          if (id.startsWith(PRESENCE_PREFIX) && !isDemoId(memberId)) presence[memberId] = asRecord(raw);
        }
        presenceStore.restore(presence);
        myDayStore.set((cur) => {
          const demos = cur.tasks.filter((x) => isDemoId(x.id));
          const byId = new Map<string, MyDayTask>();
          for (const task of cur.tasks) {
            if (!isDemoId(task.id) && !removed.has(task.id)) byId.set(task.id, task);
          }
          for (const [id, raw] of Object.entries(activeRecords)) {
            if (isDemoId(id) || !validRecordId(id)) continue;
            const r = asRecord(raw);
            if (!r || typeof r.text !== 'string' || !r.text.trim()) continue;
            const recurrence =
              r.recurrence === 'daily' || r.recurrence === 'weekdays' || r.recurrence === 'weekends' ? r.recurrence : undefined;
            const completedDates =
              recurrence && Array.isArray(r.completedDates)
                ? [...new Set(r.completedDates.filter((x): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)))]
                    .sort()
                    .slice(-30)
                : undefined;
            byId.set(id, {
              id,
              text: r.text,
              ...(typeof r.note === 'string' && r.note.trim() ? { note: r.note.trim() } : {}),
              memberIds: stringList(r.memberIds),
              ...(!recurrence && typeof r.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.due) ? { due: r.due } : {}),
              ...(recurrence ? { recurrence } : {}),
              ...(completedDates && completedDates.length > 0 ? { completedDates } : {}),
              bucket: isDayTimeBucket(r.bucket) ? r.bucket : 'anytime',
              done: recurrence ? false : r.done === true,
              createdAt: typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : Date.now(),
              ...(typeof r.doneAt === 'number' && Number.isFinite(r.doneAt) ? { doneAt: r.doneAt } : {}),
            });
          }
          return { ...cur, tasks: [...demos, ...byId.values()] };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      const changed = () => {
        if (!applying) listener();
      };
      const offTasks = myDayStore.subscribe(changed);
      const offPresence = presenceStore.subscribe(changed);
      return () => {
        offTasks();
        offPresence();
      };
    },
  };
}

export function createDomainStoreAdapters(): DomainStoreAdapters {
  const adapters: DomainStoreAdapters = {
    members: createMembersAdapter(),
    pinboard: createPinboardAdapter(),
    localEvents: createLocalEventsAdapter(),
    meals: createMealsAdapter(),
    birthdays: createBirthdaysAdapter(),
    school: createSchoolAdapter(),
    waste: createWasteAdapter(),
    prepping: createPreppingAdapter(),
    cleaning: createCleaningAdapter(),
    reminders: createRemindersAdapter(),
    pets: createPetsAdapter(),
    health: createHealthAdapter(),
    flatshare: createFlatshareAdapter(),
    games: createGamesAdapter(),
    weather: createWeatherAdapter(),
    departures: createDeparturesAdapter(),
    study: createStudyAdapter(),
    timer: createTimerAdapter(),
    finance: createFinanceAdapter(),
    meds: createMedsAdapter(),
    training: createTrainingAdapter(),
    myday: createMyDayAdapter(),
    sharedCalendars: createSharedCalendarsAdapter(),
  };
  for (const domain of EXTENDED_SYNC_DOMAINS) {
    if (!adapters[domain]) throw new Error(`Missing domain store adapter for ${domain}`);
  }
  return adapters;
}

/**
 * Returns true if this device currently holds any non-demo synced family data in any extended domain
 * (members, pinboard, local events, meals, birthdays, school, waste, prepping, etc.).
 */
export function hasLocalSyncedData(): boolean {
  const adapters = createDomainStoreAdapters();
  for (const domain of EXTENDED_SYNC_DOMAINS) {
    const records = adapters[domain].read();
    const keys = Object.keys(records);
    if (domain === 'school') {
      const hasRealSchool =
        keys.some((k) => k !== 'subjects') ||
        Object.keys(configStore.get().school.colors).length > 0 ||
        configStore.get().school.custom.length > 0;
      if (hasRealSchool) return true;
      continue;
    }
    if (keys.length > 0) return true;
  }
  return false;
}

/**
 * Clears all local synced family domain stores before a guest device adopts an existing family's state.
 * Strictly preserves per-device data: design/language/wall settings, dashboard layout, external calendars,
 * cycle tracking, photos/frame, app launcher, voice settings & API keys, and Wapp display preferences.
 */
export function clearSyncedDomainStores(): void {
  resetSharedCalendars();
  withStorageBatch(() => {
    configStore.set((cur) => ({
      ...cur,
      members: [],
      calendars: cur.calendars.map((cal) => ({ ...cal, memberIds: [] })),
      school: { colors: {}, custom: [] },
    }));
    pinboardNotes.restore([]);
    pinboardFacts.restore([]);
    localEvents.restore([]);
    mealsStore.set((cur) => ({ ...cur, recipes: [], plan: {} }));
    birthdays.restore([]);
    schoolExtrasStore.restore({
      supplies: [],
      exams: [],
      homework: [],
      teachers: [],
      grades: [],
      reportCards: [],
      packHints: {},
      packChecked: undefined,
      dayOverrides: undefined,
    });
    wasteStore.restore({ bins: [], putOut: {} });
    preppingStore.restore({
      items: [],
      checkedIds: [],
      customChecklist: [],
      slotNotes: {},
      scenarioChecked: [],
      plan: defaultEmergencyPlan(),
    });
    cleaningStore.restore({ tasks: [], logs: [] });
    remindersStore.restore({ entities: [], items: [], logs: [] });
    petsStore.restore({ pets: [], tasks: [], logs: [], supplies: [] });
    healthStore.restore({ profiles: {}, vaccines: [], allergies: [], conditions: [], checkups: [], appointments: [] });
    flatshareStore.restore({ supplies: [], rules: [], notes: [], replies: {} });
    gamesRecordsStore.restore({});
    weatherSettings.set(() => ({ places: [], activeId: undefined }));
    departuresStore.set((cur) => ({ ...cur, stops: [], routes: [], home: undefined }));
    studyStore.restore({ courses: [], deadlines: [], sessions: [] });
    studySettingsStore.set((cur) => {
      const def = defaultStudySettings();
      return {
        ...cur,
        termType: def.termType,
        termName: def.termName,
        termStart: def.termStart,
        termEnd: def.termEnd,
        targetCredits: def.targetCredits,
      };
    });
    timerStore.set((cur) => ({ ...cur, sessions: [], favorites: [] }));
    financeStore.restore({ plans: [], paid: [], expenses: [], groups: [], chores: [], choreLogs: [], allowanceTxs: [] });
    medsStore.set((cur) => ({ ...cur, medications: [], logs: [] }));
    trainingStore.restore({ plan: [], logs: [] });
    myDayStore.set((cur) => ({ ...cur, tasks: [] }));
    presenceStore.restore({});
  });
}

export type { DomainPayloadMap };

import { gamesRecordsStore, gamesSettingsStore, type Records } from '../games/store';
import { miniAppsStore } from '../modules/miniAppsStore';
import { isAnyModuleEnabled } from '../modules/registry';
import { timerStore } from '../timer/store';
import type { TimerSession } from '../timer/types';
import type { Member, SchoolConfig, Timetable } from '../types';
import { birthdays, type Birthday } from './birthdays';
import { configStore } from './config';
import { departuresStore, type DepartureStop, type DeparturesState, type RoutePlace, type SavedRoute } from './departures';
import {
  EXTENDED_SYNC_DOMAINS,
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
  type SharedBirthday,
  type SharedLocalEvent,
  type SharedMealRecord,
  type SharedMember,
  type SharedPinboardFact,
  type SharedPinboardNote,
} from './familyDomains';
import {
  financeStore,
  type AllowanceDue,
  type AllowancePlan,
  type ChoreCompletion,
  type ChoreTask,
  type Expense,
  type ExpenseGroup,
  type FinanceData,
} from './finance';
import { cleaningStore, type CleaningLog, type CleaningState, type CleaningTask } from './cleaning';
import { remindersStore, type ReminderEntity, type ReminderItem, type ReminderLog, type RemindersState } from './reminders';
import { petsStore, type PetCareLog, type PetCareTask, type PetProfile, type PetsState } from './pets';
import {
  healthStore,
  type HealthAllergy,
  type HealthAppointment,
  type HealthCheckup,
  type HealthCondition,
  type HealthProfile,
  type HealthState,
  type HealthVaccine,
} from './health';
import {
  flatshareStore,
  type FlatshareNote,
  type FlatsharePresence,
  type FlatshareRule,
  type FlatshareState,
  type FlatshareSupply,
} from './flatshare';
import { isDemoId } from './id';
import { localEvents, type LocalEvent } from './localEvents';
import { mealsStore, type MealsState, type PlannedMeal } from './meals';
import type { Recipe } from './mealsCatalog';
import { medsStore, type MedLog, type Medication, type MedsState } from './meds';
import { preppingStore, type PrepChecklistItem, type PrepEmergencyPlan, type PrepItem, type PreppingState } from './prepping';
import {
  schoolExtrasStore,
  type SchoolExam,
  type SchoolExtrasState,
  type SchoolGrade,
  type SchoolHomework,
  type SchoolReportCard,
  type SchoolSupply,
  type SchoolTeacher,
} from './schoolExtras';
import { studyStore, type StudyCourse, type StudyDeadline, type StudySession, type StudyState } from './study';
import {
  isPinboardCategory,
  pinboardFacts,
  pinboardNotes,
  returningPinboardNote,
  withPinboardMembers,
  type PinboardFact,
  type PinboardNote,
} from './pinboard';
import { myDayStore, type MyDayTask } from './myday';
import { isDayTimeBucket } from '../modules/dayProviders';
import { trainingStore, type TrainingState, type WeightEntry, type WorkoutLog, type WorkoutPlanItem } from './training';
import { wasteStore, type WasteBin, type WasteState } from './waste';
import { weatherSettings, type Place } from './weather';

export interface DomainStoreAdapter {
  /** Returns current local non-demo sanitized records keyed by record ID. */
  read(): Record<string, Record<string, unknown>>;
  /**
   * Merges confirmed remote records into the local store while preserving strictly local-only fields
   * (photo avatars, todo pinboard coordinates, demo items, calendars, API keys, per-device settings).
   */
  apply(activeRecords: Record<string, Record<string, unknown>>, removedIds: readonly string[]): void;
  /** Subscribes to local store changes; callback is NOT fired while `apply()` is executing. */
  subscribe(listener: () => void): () => void;
}

export type DomainStoreAdapters = Record<ExtendedSyncDomain, DomainStoreAdapter>;

export interface ActiveDomainsSource {
  read(): ExtendedSyncDomain[];
  subscribe(listener: () => void): () => void;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) return value.filter((v) => v !== undefined).map(stripUndefined) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out as T;
  }
  return value;
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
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
      return () => {
        offMini();
        offCfg();
        offGames();
      };
    },
  };
}

/* ── 1. Members (photo avatars & timetables preserved locally) ──────────── */

function createMembersAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      for (const m of configStore.get().members) {
        const rec = toSharedMember(m);
        if (rec) out[rec.id] = stripUndefined(rec.payload) as unknown as Record<string, unknown>;
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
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
            const remote = activeRecords[m.id] as unknown as SharedMember | undefined;
            if (remote && typeof remote.name === 'string') {
              seen.add(m.id);
              next.push({
                ...m,
                name: remote.name,
                color: typeof remote.color === 'string' ? remote.color : m.color,
                avatar: m.avatar.type === 'image' ? m.avatar : (remote.avatar ?? m.avatar),
              });
            } else {
              next.push(m);
            }
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            if (seen.has(id) || existingById.has(id) || !validRecordId(id)) continue;
            const remote = raw as unknown as SharedMember;
            if (typeof remote?.name !== 'string' || !remote.name.trim()) continue;
            next.push({
              id,
              name: remote.name,
              color: typeof remote.color === 'string' ? remote.color : '#3b82f6',
              avatar: remote.avatar && remote.avatar.type !== ('image' as string) ? remote.avatar : { type: 'initials' },
            });
          }

          return { ...cur, members: next };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return configStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 2. Pinboard Notes & Facts (pinboard x/y/size/z coordinates preserved per device) ── */

const FACT_PREFIX = 'fact:';

function createPinboardAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      for (const item of pinboardNotes.get()) {
        const rec = toSharedPinboardNote(item);
        if (rec) out[rec.id] = stripUndefined(rec.payload) as unknown as Record<string, unknown>;
      }
      for (const fact of pinboardFacts.get()) {
        const rec = toSharedPinboardFact(fact);
        if (rec) out[rec.id] = stripUndefined(rec.payload) as unknown as Record<string, unknown>;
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
            const remote = activeRecords[item.id] as unknown as SharedPinboardNote | undefined;
            if (remote && (remote as unknown as { kind?: unknown }).kind !== 'fact' && typeof remote.text === 'string') {
              seen.add(item.id);
              next.push({
                ...withPinboardMembers(
                  item.done && !remote.done ? returningPinboardNote(item) : item,
                  Array.isArray(remote.memberIds) ? remote.memberIds : [],
                ),
                text: remote.text,
                due: remote.due,
                done: Boolean(remote.done),
                doneAt: remote.done ? remote.doneAt : undefined,
              });
            } else {
              next.push(item);
            }
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            if (id.startsWith(FACT_PREFIX) || seen.has(id) || byId.has(id) || !validRecordId(id)) continue;
            if (asRecord(raw)?.kind === 'fact') continue;
            const remote = raw as unknown as SharedPinboardNote;
            if (typeof remote?.text !== 'string' || !remote.text.trim()) continue;
            next.push({
              id,
              text: remote.text,
              memberIds: Array.isArray(remote.memberIds) ? remote.memberIds : [],
              ...(remote.due ? { due: remote.due } : {}),
              done: Boolean(remote.done),
              ...(remote.done && typeof remote.doneAt === 'number' ? { doneAt: remote.doneAt } : {}),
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
            const remote = activeRecords[key] as unknown as SharedPinboardFact | undefined;
            if (remote && remote.kind === 'fact' && typeof remote.title === 'string' && typeof remote.value === 'string') {
              seen.add(item.id);
              next.push({
                ...item,
                category: isPinboardCategory(remote.category) ? remote.category : 'misc',
                title: remote.title,
                value: remote.value,
                note: typeof remote.note === 'string' && remote.note.trim() ? remote.note : undefined,
                memberIds: Array.isArray(remote.memberIds) ? remote.memberIds.filter((x): x is string => typeof x === 'string') : [],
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
            const remote = raw as unknown as SharedPinboardFact;
            if (remote?.kind !== 'fact' || typeof remote.title !== 'string' || !remote.title.trim()) continue;
            if (typeof remote.value !== 'string' || !remote.value.trim()) continue;
            next.push({
              id,
              category: isPinboardCategory(remote.category) ? remote.category : 'misc',
              title: remote.title,
              value: remote.value,
              ...(typeof remote.note === 'string' && remote.note.trim() ? { note: remote.note } : {}),
              memberIds: Array.isArray(remote.memberIds) ? remote.memberIds.filter((x): x is string => typeof x === 'string') : [],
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

/* ── 3. Local Family Calendar Events ────────────────────────────────────── */

function createLocalEventsAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      for (const ev of localEvents.get()) {
        const rec = toSharedLocalEvent(ev);
        if (rec) out[rec.id] = stripUndefined(rec.payload) as unknown as Record<string, unknown>;
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        localEvents.set((cur) => {
          const byId = new Map(cur.map((e) => [e.id, e]));
          const next: LocalEvent[] = [];
          const seen = new Set<string>();

          for (const ev of cur) {
            if (isDemoId(ev.id)) {
              next.push(ev);
              continue;
            }
            if (removedSet.has(ev.id)) continue;
            const remote = activeRecords[ev.id] as unknown as SharedLocalEvent | undefined;
            if (remote && typeof remote.title === 'string' && typeof remote.date === 'string') {
              seen.add(ev.id);
              next.push({ id: ev.id, createdAt: ev.createdAt, ...remote });
            } else {
              next.push(ev);
            }
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            if (seen.has(id) || byId.has(id) || !validRecordId(id)) continue;
            const remote = raw as unknown as SharedLocalEvent;
            if (typeof remote?.title !== 'string' || typeof remote?.date !== 'string') continue;
            next.push({ id, createdAt: Date.now(), ...remote });
          }

          return next;
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return localEvents.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 4. Meals ───────────────────────────────────────────────────────────── */

function createMealsAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      for (const rec of toSharedMealRecords(mealsStore.get())) {
        out[rec.id] = stripUndefined(rec.payload) as unknown as Record<string, unknown>;
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        mealsStore.set((cur): MealsState => {
          const plan: Record<string, PlannedMeal> = { ...cur.plan };
          const recipesById = new Map(cur.recipes.map((r) => [r.id, r]));

          for (const id of removedSet) {
            if (id.startsWith('slot:')) delete plan[id.slice(5)];
            else if (id.startsWith('recipe:')) {
              const rid = id.slice(7);
              if (!isDemoId(rid)) recipesById.delete(rid);
            }
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const payload = raw as unknown as SharedMealRecord;
            if (payload?.kind === 'slot' && id.startsWith('slot:')) {
              const key = `${payload.ymd}:${payload.slot}`;
              const meal: PlannedMeal = {
                ...(payload.recipeId ? { recipeId: payload.recipeId } : {}),
                ...(payload.customTitle ? { customTitle: payload.customTitle } : {}),
                ...(payload.cookMemberId ? { cookMemberId: payload.cookMemberId } : {}),
                ...(payload.notes ? { notes: payload.notes } : {}),
              };
              if (meal.recipeId || meal.customTitle) plan[key] = meal;
            } else if (payload?.kind === 'recipe' && id.startsWith('recipe:')) {
              const rid = id.slice(7);
              if (!validRecordId(rid)) continue;
              const { kind: _kind, ...rest } = payload;
              void _kind;
              recipesById.set(rid, { ...rest, id: rid } as Recipe);
            }
          }

          return { ...cur, plan, recipes: [...recipesById.values()] };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return mealsStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 5. Birthdays ───────────────────────────────────────────────────────── */

function createBirthdaysAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      for (const b of birthdays.get()) {
        const rec = toSharedBirthday(b);
        if (rec) out[rec.id] = stripUndefined(rec.payload) as unknown as Record<string, unknown>;
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        birthdays.set((cur) => {
          const byId = new Map(cur.map((b) => [b.id, b]));
          const next: Birthday[] = [];
          const seen = new Set<string>();

          for (const b of cur) {
            if (b.demo || isDemoId(b.id)) {
              next.push(b);
              continue;
            }
            if (removedSet.has(b.id)) continue;
            const remote = activeRecords[b.id] as unknown as SharedBirthday | undefined;
            if (remote && typeof remote.name === 'string') {
              seen.add(b.id);
              next.push({ id: b.id, createdAt: b.createdAt, ...remote });
            } else {
              next.push(b);
            }
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            if (seen.has(id) || byId.has(id) || !validRecordId(id)) continue;
            const remote = raw as unknown as SharedBirthday;
            if (typeof remote?.name !== 'string') continue;
            next.push({ id, createdAt: Date.now(), ...remote });
          }

          return next;
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return birthdays.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 6. School (full school data: timetables, subjects, teachers, homework, exams, supplies, packHints, grades, reportCards) ─ */

function createSchoolAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const cfg = configStore.get();
      const subj = toSharedSchoolSubjects(cfg.school);
      out[subj.id] = stripUndefined(subj.payload) as unknown as Record<string, unknown>;
      for (const m of cfg.members) {
        if (m.demo || !m.timetable) continue;
        const tt = toSharedSchoolTimetable(m.id, m.timetable);
        if (tt) out[tt.id] = stripUndefined(tt.payload) as unknown as Record<string, unknown>;
      }
      const extras = schoolExtrasStore.get();
      for (const t of extras.teachers) {
        if (!validRecordId(t.id)) continue;
        const { id, ...rest } = t;
        out[`teacher:${id}`] = stripUndefined({ kind: 'teacher', ...rest });
      }
      for (const hw of extras.homework) {
        if (!validRecordId(hw.id)) continue;
        const { id, createdAt: _c, ...rest } = hw;
        void _c;
        out[`homework:${id}`] = stripUndefined({ kind: 'homework', ...rest });
      }
      for (const ex of extras.exams) {
        if (!validRecordId(ex.id)) continue;
        const { id, createdAt: _c, ...rest } = ex;
        void _c;
        out[`exam:${id}`] = stripUndefined({ ...rest });
      }
      for (const sup of extras.supplies) {
        if (!validRecordId(sup.id)) continue;
        const { id, ...rest } = sup;
        out[`supply:${id}`] = stripUndefined({ ...rest });
      }
      for (const gr of extras.grades) {
        if (!validRecordId(gr.id)) continue;
        const { id, ...rest } = gr;
        out[`grade:${id}`] = stripUndefined({ ...rest });
      }
      for (const rc of extras.reportCards) {
        if (!validRecordId(rc.id)) continue;
        const { id, ...rest } = rc;
        out[`report:${id}`] = stripUndefined({ kind: 'report', ...rest });
      }
      for (const [subjectId, hint] of Object.entries(extras.packHints)) {
        if (!validRecordId(subjectId) || !hint.trim()) continue;
        out[`pack:${subjectId}`] = { kind: 'pack', subjectId, hint: hint.trim() };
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
          configStore.set((cur) => {
            let school: SchoolConfig = cur.school;
            const rawSubj = asRecord(activeRecords.subjects);
            if (rawSubj?.kind === 'subjects') {
              school = {
                colors: asRecord(rawSubj.colors) ? { ...(rawSubj.colors as Record<string, string>) } : cur.school.colors,
                custom: Array.isArray(rawSubj.custom) ? (rawSubj.custom as SchoolConfig['custom']) : cur.school.custom,
              };
            }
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
                const { kind: _k, memberId: _m, ...tt } = rawTt;
                void _k;
                void _m;
                return { ...m, timetable: tt as unknown as Timetable };
              }
              return m;
            });
            return { ...cur, school, members };
          });
        }

        schoolExtrasStore.set((cur): SchoolExtrasState => {
          const teachers = new Map(cur.teachers.map((x) => [x.id, x]));
          const homework = new Map(cur.homework.map((x) => [x.id, x]));
          const exams = new Map(cur.exams.map((x) => [x.id, x]));
          const supplies = new Map(cur.supplies.map((x) => [x.id, x]));
          const grades = new Map(cur.grades.map((x) => [x.id, x]));
          const reportCards = new Map(cur.reportCards.map((x) => [x.id, x]));
          const packHints: Record<string, string> = { ...cur.packHints };

          for (const id of removedSet) {
            if (id.startsWith('teacher:')) teachers.delete(id.slice(8));
            else if (id.startsWith('homework:')) homework.delete(id.slice(9));
            else if (id.startsWith('exam:')) exams.delete(id.slice(5));
            else if (id.startsWith('supply:')) supplies.delete(id.slice(7));
            else if (id.startsWith('grade:')) grades.delete(id.slice(6));
            else if (id.startsWith('report:')) reportCards.delete(id.slice(7));
            else if (id.startsWith('pack:')) delete packHints[id.slice(5)];
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (!rec) continue;
            if (rec.kind === 'teacher' && id.startsWith('teacher:')) {
              const tid = id.slice(8);
              const { kind: _k, ...rest } = rec;
              void _k;
              teachers.set(tid, { ...(rest as unknown as Omit<SchoolTeacher, 'id'>), id: tid });
            } else if (rec.kind === 'homework' && id.startsWith('homework:')) {
              const hid = id.slice(9);
              const existing = homework.get(hid);
              const { kind: _k, ...rest } = rec;
              void _k;
              homework.set(hid, {
                ...(rest as unknown as Omit<SchoolHomework, 'id' | 'createdAt'>),
                id: hid,
                createdAt: existing?.createdAt ?? Date.now(),
              });
            } else if (id.startsWith('exam:')) {
              const eid = id.slice(5);
              const existing = exams.get(eid);
              exams.set(eid, {
                ...(rec as unknown as Omit<SchoolExam, 'id' | 'createdAt'>),
                id: eid,
                createdAt: existing?.createdAt ?? Date.now(),
              });
            } else if (id.startsWith('supply:')) {
              const sid = id.slice(7);
              supplies.set(sid, { ...(rec as unknown as Omit<SchoolSupply, 'id'>), id: sid });
            } else if (id.startsWith('grade:')) {
              const gid = id.slice(6);
              grades.set(gid, { ...(rec as unknown as Omit<SchoolGrade, 'id'>), id: gid });
            } else if (rec.kind === 'report' && id.startsWith('report:')) {
              const rid = id.slice(7);
              const { kind: _k, ...rest } = rec;
              void _k;
              reportCards.set(rid, { ...(rest as unknown as Omit<SchoolReportCard, 'id'>), id: rid });
            } else if (rec.kind === 'pack' && id.startsWith('pack:') && typeof rec.hint === 'string') {
              packHints[id.slice(5)] = rec.hint;
            }
          }

          return {
            ...cur,
            teachers: [...teachers.values()],
            homework: [...homework.values()],
            exams: [...exams.values()],
            supplies: [...supplies.values()],
            grades: [...grades.values()],
            reportCards: [...reportCards.values()],
            packHints,
          };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      const offConfig = configStore.subscribe(() => {
        if (!applying) listener();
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

/* ── 7. Waste (Müllkalender) ────────────────────────────────────────────── */

function createWasteAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const state = wasteStore.get();
      for (const bin of state.bins) {
        if (isDemoId(bin.id) || !validRecordId(bin.id)) continue;
        const { id, ...rest } = bin;
        out[`bin:${id}`] = stripUndefined({ ...rest });
      }
      for (const [key, ts] of Object.entries(state.putOut)) {
        const binId = key.split(':')[0];
        if (!binId || isDemoId(binId)) continue;
        const recKey = safeRecordKey('putout', key);
        out[recKey] = { key, ts };
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        wasteStore.set((cur): WasteState => {
          const bins = new Map(cur.bins.map((b) => [b.id, b]));
          const putOut: Record<string, string> = { ...cur.putOut };

          for (const id of removedSet) {
            if (id.startsWith('bin:')) {
              const bid = id.slice(4);
              if (!isDemoId(bid)) bins.delete(bid);
            } else if (id.startsWith('putout:')) {
              delete putOut[id.slice(7)];
            }
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (!rec) continue;
            if (id.startsWith('bin:')) {
              const bid = id.slice(4);
              bins.set(bid, { ...(rec as unknown as Omit<WasteBin, 'id'>), id: bid });
            } else if (id.startsWith('putout:') && typeof rec.key === 'string' && typeof rec.ts === 'string') {
              putOut[rec.key] = rec.ts;
            }
          }

          return { bins: [...bins.values()], putOut };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return wasteStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 8. Prepping (Vorrat & Notfallplan) ─────────────────────────────────── */

function createPreppingAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const state = preppingStore.get();
      for (const item of state.items) {
        if (isDemoId(item.id) || !validRecordId(item.id)) continue;
        const { id, ...rest } = item;
        out[`item:${id}`] = stripUndefined({ kind: 'item', ...rest });
      }
      for (const chk of state.customChecklist) {
        if (isDemoId(chk.id) || !validRecordId(chk.id)) continue;
        const { id, ...rest } = chk;
        out[`check:${id}`] = stripUndefined({ kind: 'check', ...rest });
      }
      const hasMeta =
        state.checkedIds.length > 0 ||
        Object.keys(state.checklistAssignees).length > 0 ||
        state.scenarioChecked.length > 0 ||
        state.plan.contacts.length > 0 ||
        Object.entries(state.plan).some(([k, v]) => k !== 'contacts' && typeof v === 'string' && v.trim() !== '');
      if (hasMeta) {
        out['state:meta'] = stripUndefined({
          kind: 'meta',
          checkedIds: state.checkedIds,
          checklistAssignees: state.checklistAssignees,
          scenarioChecked: state.scenarioChecked,
          plan: state.plan,
        });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        preppingStore.set((cur): PreppingState => {
          const items = new Map(cur.items.map((x) => [x.id, x]));
          const customChecklist = new Map(cur.customChecklist.map((x) => [x.id, x]));
          let checkedIds = cur.checkedIds;
          let checklistAssignees = cur.checklistAssignees;
          let scenarioChecked = cur.scenarioChecked;
          let plan: PrepEmergencyPlan = cur.plan;

          for (const id of removedSet) {
            if (id.startsWith('item:') && !isDemoId(id.slice(5))) items.delete(id.slice(5));
            else if (id.startsWith('check:') && !isDemoId(id.slice(6))) customChecklist.delete(id.slice(6));
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (!rec) continue;
            if (rec.kind === 'item' && id.startsWith('item:')) {
              const iid = id.slice(5);
              const { kind: _k, ...rest } = rec;
              void _k;
              items.set(iid, { ...(rest as unknown as Omit<PrepItem, 'id'>), id: iid });
            } else if (rec.kind === 'check' && id.startsWith('check:')) {
              const cid = id.slice(6);
              const { kind: _k, ...rest } = rec;
              void _k;
              customChecklist.set(cid, { ...(rest as unknown as Omit<PrepChecklistItem, 'id'>), id: cid });
            } else if (rec.kind === 'meta' && id === 'state:meta') {
              if (Array.isArray(rec.checkedIds)) checkedIds = rec.checkedIds as string[];
              if (asRecord(rec.checklistAssignees)) checklistAssignees = rec.checklistAssignees as Record<string, string>;
              if (Array.isArray(rec.scenarioChecked)) scenarioChecked = rec.scenarioChecked as string[];
              if (asRecord(rec.plan)) plan = rec.plan as unknown as PrepEmergencyPlan;
            }
          }

          return {
            items: [...items.values()],
            checkedIds,
            customChecklist: [...customChecklist.values()],
            checklistAssignees,
            scenarioChecked,
            plan,
            ...(cur.shoppingLinks && Object.keys(cur.shoppingLinks).length > 0 ? { shoppingLinks: cur.shoppingLinks } : {}),
          };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return preppingStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 9a. Cleaning (Putzplan) ────────────────────────────────────────────── */

function createCleaningAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const state = cleaningStore.get();
      for (const t of state.tasks) {
        if (isDemoId(t.id) || !validRecordId(t.id)) continue;
        const { id, ...rest } = t;
        out[`task:${id}`] = stripUndefined({ kind: 'task', ...rest });
      }
      for (const l of state.logs) {
        if (isDemoId(l.id) || !validRecordId(l.id)) continue;
        const { id, ...rest } = l;
        out[`log:${id}`] = stripUndefined({ kind: 'log', ...rest });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        cleaningStore.set((cur): CleaningState => {
          const tasks = new Map(cur.tasks.map((x) => [x.id, x]));
          const logs = new Map(cur.logs.map((x) => [x.id, x]));

          for (const id of removedSet) {
            if (id.startsWith('task:') && !isDemoId(id.slice(5))) tasks.delete(id.slice(5));
            else if (id.startsWith('log:') && !isDemoId(id.slice(4))) logs.delete(id.slice(4));
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (!rec) continue;
            if (rec.kind === 'task' && id.startsWith('task:')) {
              const tid = id.slice(5);
              const { kind: _k, ...rest } = rec;
              void _k;
              tasks.set(tid, { ...(rest as unknown as Omit<CleaningTask, 'id'>), id: tid });
            } else if (rec.kind === 'log' && id.startsWith('log:')) {
              const lid = id.slice(4);
              const { kind: _k, ...rest } = rec;
              void _k;
              logs.set(lid, { ...(rest as unknown as Omit<CleaningLog, 'id'>), id: lid });
            }
          }

          return {
            tasks: [...tasks.values()],
            logs: [...logs.values()],
          };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return cleaningStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 9b. Reminders (Langfristige Reminder & Entitäten) ─────────────────────── */

function createRemindersAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const state = remindersStore.get();
      for (const e of state.entities) {
        if (isDemoId(e.id) || !validRecordId(e.id)) continue;
        const { id, ...rest } = e;
        out[`ent:${id}`] = stripUndefined({ recType: 'entity', ...rest });
      }
      for (const i of state.items) {
        if (isDemoId(i.id) || isDemoId(i.entityId) || !validRecordId(i.id)) continue;
        const { id, ...rest } = i;
        out[`item:${id}`] = stripUndefined({ recType: 'item', ...rest });
      }
      for (const l of state.logs) {
        if (isDemoId(l.id) || !validRecordId(l.id)) continue;
        const { id, ...rest } = l;
        out[`log:${id}`] = stripUndefined({ recType: 'log', ...rest });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        remindersStore.set((cur): RemindersState => {
          const entities = new Map(cur.entities.map((x) => [x.id, x]));
          const items = new Map(cur.items.map((x) => [x.id, x]));
          const logs = new Map(cur.logs.map((x) => [x.id, x]));

          for (const id of removedSet) {
            if (id.startsWith('ent:') && !isDemoId(id.slice(4))) entities.delete(id.slice(4));
            else if (id.startsWith('item:') && !isDemoId(id.slice(5))) items.delete(id.slice(5));
            else if (id.startsWith('log:') && !isDemoId(id.slice(4))) logs.delete(id.slice(4));
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (!rec) continue;
            if (rec.recType === 'entity' && id.startsWith('ent:')) {
              const eid = id.slice(4);
              const { recType: _k, ...rest } = rec;
              void _k;
              entities.set(eid, { ...(rest as unknown as Omit<ReminderEntity, 'id'>), id: eid });
            } else if (rec.recType === 'item' && id.startsWith('item:')) {
              const iid = id.slice(5);
              const { recType: _k, ...rest } = rec;
              void _k;
              items.set(iid, { ...(rest as unknown as Omit<ReminderItem, 'id'>), id: iid });
            } else if (rec.recType === 'log' && id.startsWith('log:')) {
              const lid = id.slice(4);
              const { recType: _k, ...rest } = rec;
              void _k;
              logs.set(lid, { ...(rest as unknown as Omit<ReminderLog, 'id'>), id: lid });
            }
          }

          return {
            entities: [...entities.values()],
            items: [...items.values()],
            logs: [...logs.values()],
          };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return remindersStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 9b2. Pets (Haustiere & Pflege) ─────────────────────────────────────── */

function createPetsAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const state = petsStore.get();
      for (const p of state.pets) {
        if (isDemoId(p.id) || !validRecordId(p.id)) continue;
        const { id, ...rest } = p;
        out[`pet:${id}`] = stripUndefined({ recType: 'pet', ...rest });
      }
      for (const t of state.tasks) {
        if (isDemoId(t.id) || isDemoId(t.petId) || !validRecordId(t.id)) continue;
        const { id, ...rest } = t;
        out[`task:${id}`] = stripUndefined({ recType: 'task', ...rest });
      }
      for (const l of state.logs) {
        if (isDemoId(l.id) || !validRecordId(l.id)) continue;
        const { id, ...rest } = l;
        out[`log:${id}`] = stripUndefined({ recType: 'log', ...rest });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        petsStore.set((cur): PetsState => {
          const pets = new Map(cur.pets.map((x) => [x.id, x]));
          const tasks = new Map(cur.tasks.map((x) => [x.id, x]));
          const logs = new Map(cur.logs.map((x) => [x.id, x]));

          for (const id of removedSet) {
            if (id.startsWith('pet:') && !isDemoId(id.slice(4))) pets.delete(id.slice(4));
            else if (id.startsWith('task:') && !isDemoId(id.slice(5))) tasks.delete(id.slice(5));
            else if (id.startsWith('log:') && !isDemoId(id.slice(4))) logs.delete(id.slice(4));
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (!rec) continue;
            if (rec.recType === 'pet' && id.startsWith('pet:')) {
              const pid = id.slice(4);
              const { recType: _k, ...rest } = rec;
              void _k;
              pets.set(pid, { ...(rest as unknown as Omit<PetProfile, 'id'>), id: pid });
            } else if (rec.recType === 'task' && id.startsWith('task:')) {
              const tid = id.slice(5);
              const { recType: _k, ...rest } = rec;
              void _k;
              tasks.set(tid, { ...(rest as unknown as Omit<PetCareTask, 'id'>), id: tid });
            } else if (rec.recType === 'log' && id.startsWith('log:')) {
              const lid = id.slice(4);
              const { recType: _k, ...rest } = rec;
              void _k;
              logs.set(lid, { ...(rest as unknown as Omit<PetCareLog, 'id'>), id: lid });
            }
          }

          return {
            pets: [...pets.values()],
            tasks: [...tasks.values()],
            logs: [...logs.values()].slice(0, 150),
          };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return petsStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 9b3. Health (Familien-Gesundheit) ──────────────────────────────────── */

function createHealthAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const state = healthStore.get();
      for (const [mid, prof] of Object.entries(state.profiles)) {
        if (isDemoId(mid) || !validRecordId(mid)) continue;
        const { memberId: _m, ...rest } = prof;
        void _m;
        out[`prof:${mid}`] = stripUndefined({ recType: 'profile', ...rest });
      }
      for (const v of state.vaccines) {
        if (isDemoId(v.id) || isDemoId(v.memberId) || !validRecordId(v.id)) continue;
        const { id, ...rest } = v;
        out[`vac:${id}`] = stripUndefined({ recType: 'vaccine', ...rest });
      }
      for (const a of state.allergies) {
        if (isDemoId(a.id) || isDemoId(a.memberId) || !validRecordId(a.id)) continue;
        const { id, ...rest } = a;
        out[`alg:${id}`] = stripUndefined({ recType: 'allergy', ...rest });
      }
      for (const c of state.conditions) {
        if (isDemoId(c.id) || isDemoId(c.memberId) || !validRecordId(c.id)) continue;
        const { id, ...rest } = c;
        out[`cond:${id}`] = stripUndefined({ recType: 'condition', ...rest });
      }
      for (const chk of state.checkups) {
        if (isDemoId(chk.id) || isDemoId(chk.memberId) || !validRecordId(chk.id)) continue;
        const { id, ...rest } = chk;
        out[`chk:${id}`] = stripUndefined({ recType: 'checkup', ...rest });
      }
      for (const apt of state.appointments) {
        if (isDemoId(apt.id) || isDemoId(apt.memberId) || !validRecordId(apt.id)) continue;
        const { id, ...rest } = apt;
        out[`apt:${id}`] = stripUndefined({ recType: 'appointment', ...rest });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        healthStore.set((cur): HealthState => {
          const profiles: Record<string, HealthProfile> = { ...cur.profiles };
          const vaccines = new Map(cur.vaccines.map((x) => [x.id, x]));
          const allergies = new Map(cur.allergies.map((x) => [x.id, x]));
          const conditions = new Map(cur.conditions.map((x) => [x.id, x]));
          const checkups = new Map(cur.checkups.map((x) => [x.id, x]));
          const appointments = new Map(cur.appointments.map((x) => [x.id, x]));

          for (const id of removedSet) {
            if (id.startsWith('prof:') && !isDemoId(id.slice(5))) delete profiles[id.slice(5)];
            else if (id.startsWith('vac:') && !isDemoId(id.slice(4))) vaccines.delete(id.slice(4));
            else if (id.startsWith('alg:') && !isDemoId(id.slice(4))) allergies.delete(id.slice(4));
            else if (id.startsWith('cond:') && !isDemoId(id.slice(5))) conditions.delete(id.slice(5));
            else if (id.startsWith('chk:') && !isDemoId(id.slice(4))) checkups.delete(id.slice(4));
            else if (id.startsWith('apt:') && !isDemoId(id.slice(4))) appointments.delete(id.slice(4));
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (!rec) continue;
            if (rec.recType === 'profile' && id.startsWith('prof:')) {
              const mid = id.slice(5);
              const { recType: _k, ...rest } = rec;
              void _k;
              profiles[mid] = { ...(rest as unknown as Omit<HealthProfile, 'memberId'>), memberId: mid };
            } else if (rec.recType === 'vaccine' && id.startsWith('vac:')) {
              const vid = id.slice(4);
              const { recType: _k, ...rest } = rec;
              void _k;
              vaccines.set(vid, { ...(rest as unknown as Omit<HealthVaccine, 'id'>), id: vid });
            } else if (rec.recType === 'allergy' && id.startsWith('alg:')) {
              const aid = id.slice(4);
              const { recType: _k, ...rest } = rec;
              void _k;
              allergies.set(aid, { ...(rest as unknown as Omit<HealthAllergy, 'id'>), id: aid });
            } else if (rec.recType === 'condition' && id.startsWith('cond:')) {
              const cid = id.slice(5);
              const { recType: _k, ...rest } = rec;
              void _k;
              conditions.set(cid, { ...(rest as unknown as Omit<HealthCondition, 'id'>), id: cid });
            } else if (rec.recType === 'checkup' && id.startsWith('chk:')) {
              const cid = id.slice(4);
              const { recType: _k, ...rest } = rec;
              void _k;
              checkups.set(cid, { ...(rest as unknown as Omit<HealthCheckup, 'id'>), id: cid });
            } else if (rec.recType === 'appointment' && id.startsWith('apt:')) {
              const aid = id.slice(4);
              const { recType: _k, ...rest } = rec;
              void _k;
              appointments.set(aid, { ...(rest as unknown as Omit<HealthAppointment, 'id'>), id: aid });
            }
          }

          return {
            profiles,
            vaccines: [...vaccines.values()],
            allergies: [...allergies.values()],
            conditions: [...conditions.values()],
            checkups: [...checkups.values()],
            appointments: [...appointments.values()],
          };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return healthStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 9c. Flatshare (WG-Tafel) ───────────────────────────────────────────── */

function createFlatshareAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const state = flatshareStore.get();
      for (const s of state.supplies) {
        if (isDemoId(s.id) || !validRecordId(s.id)) continue;
        const { id, ...rest } = s;
        out[`supply:${id}`] = stripUndefined({ kind: 'supply', ...rest });
      }
      for (const r of state.rules) {
        if (isDemoId(r.id) || !validRecordId(r.id)) continue;
        const { id, ...rest } = r;
        out[`rule:${id}`] = stripUndefined({ kind: 'rule', ...rest });
      }
      for (const n of state.notes) {
        if (isDemoId(n.id) || !validRecordId(n.id)) continue;
        const { id, ...rest } = n;
        out[`note:${id}`] = stripUndefined({ kind: 'note', ...rest });
      }
      for (const [memberId, status] of Object.entries(state.presence)) {
        if (isDemoId(memberId) || !validRecordId(memberId)) continue;
        out[`presence:${memberId}`] = { kind: 'presence', memberId, status };
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        flatshareStore.set((cur): FlatshareState => {
          const supplies = new Map(cur.supplies.map((x) => [x.id, x]));
          const rules = new Map(cur.rules.map((x) => [x.id, x]));
          const notes = new Map(cur.notes.map((x) => [x.id, x]));
          const presence: Record<string, FlatsharePresence> = { ...cur.presence };

          for (const id of removedSet) {
            if (id.startsWith('supply:') && !isDemoId(id.slice(7))) supplies.delete(id.slice(7));
            else if (id.startsWith('rule:') && !isDemoId(id.slice(5))) rules.delete(id.slice(5));
            else if (id.startsWith('note:') && !isDemoId(id.slice(5))) notes.delete(id.slice(5));
            else if (id.startsWith('presence:')) delete presence[id.slice(9)];
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (!rec) continue;
            if (rec.kind === 'supply' && id.startsWith('supply:')) {
              const sid = id.slice(7);
              const { kind: _k, ...rest } = rec;
              void _k;
              supplies.set(sid, { ...(rest as unknown as Omit<FlatshareSupply, 'id'>), id: sid });
            } else if (rec.kind === 'rule' && id.startsWith('rule:')) {
              const rid = id.slice(5);
              const { kind: _k, ...rest } = rec;
              void _k;
              rules.set(rid, { ...(rest as unknown as Omit<FlatshareRule, 'id'>), id: rid });
            } else if (rec.kind === 'note' && id.startsWith('note:')) {
              const nid = id.slice(5);
              const { kind: _k, ...rest } = rec;
              void _k;
              notes.set(nid, { ...(rest as unknown as Omit<FlatshareNote, 'id'>), id: nid });
            } else if (rec.kind === 'presence' && id.startsWith('presence:') && typeof rec.status === 'string') {
              presence[id.slice(9)] = rec.status as FlatsharePresence;
            }
          }

          return {
            supplies: [...supplies.values()],
            rules: [...rules.values()],
            notes: [...notes.values()],
            presence,
          };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return flatshareStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 10. Games (Spielecke-Highscores / Bestenliste) ─────────────────────── */

function createGamesAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      for (const [key, byPlayer] of Object.entries(gamesRecordsStore.get())) {
        const cleanScores: Record<string, number> = {};
        for (const [player, val] of Object.entries(byPlayer)) {
          if (!isDemoId(player) && typeof val === 'number' && Number.isFinite(val)) cleanScores[player] = val;
        }
        if (Object.keys(cleanScores).length > 0) {
          out[safeRecordKey('rec', key)] = { kind: 'record', key, scores: cleanScores };
        }
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        gamesRecordsStore.set((cur): Records => {
          const next: Records = {};
          for (const [k, v] of Object.entries(cur)) {
            if (!removedSet.has(safeRecordKey('rec', k))) next[k] = { ...v };
          }
          for (const raw of Object.values(activeRecords)) {
            const rec = asRecord(raw);
            if (rec?.kind === 'record' && typeof rec.key === 'string' && asRecord(rec.scores)) {
              const merged: Record<string, number> = { ...(next[rec.key] ?? {}) };
              for (const [p, val] of Object.entries(rec.scores as Record<string, unknown>)) {
                if (typeof val === 'number' && Number.isFinite(val)) merged[p] = val;
              }
              next[rec.key] = merged;
            }
          }
          return next;
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return gamesRecordsStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 11. Weather (Gespeicherte Orte; aktive Ansicht bleibt lokal) ───────── */

function createWeatherAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      for (const p of weatherSettings.get().places) {
        if (isDemoId(p.id) || !validRecordId(p.id)) continue;
        const { id, ...rest } = p;
        out[`place:${id}`] = stripUndefined({ kind: 'place', ...rest });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        weatherSettings.set((cur) => {
          const byId = new Map(cur.places.map((p) => [p.id, p]));
          const next: Place[] = [];
          const seen = new Set<string>();
          for (const p of cur.places) {
            if (isDemoId(p.id)) {
              next.push(p);
              continue;
            }
            if (removedSet.has(`place:${p.id}`)) continue;
            const rec = asRecord(activeRecords[`place:${p.id}`]);
            if (rec?.kind === 'place' && typeof rec.name === 'string') {
              seen.add(p.id);
              const { kind: _k, ...rest } = rec;
              void _k;
              next.push({ ...(rest as unknown as Omit<Place, 'id'>), id: p.id });
            } else {
              next.push(p);
            }
          }
          for (const [id, raw] of Object.entries(activeRecords)) {
            if (!id.startsWith('place:')) continue;
            const pid = id.slice(6);
            if (seen.has(pid) || byId.has(pid) || !validRecordId(pid)) continue;
            const rec = asRecord(raw);
            if (rec?.kind !== 'place' || typeof rec.name !== 'string') continue;
            const { kind: _k, ...rest } = rec;
            void _k;
            next.push({ ...(rest as unknown as Omit<Place, 'id'>), id: pid });
          }
          return { ...cur, places: next };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return weatherSettings.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 12. Departures (Haltestellen, Routen & Heimatort; API-Keys bleiben lokal) ─ */

function createDeparturesAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const state = departuresStore.get();
      for (const stop of state.stops) {
        if (isDemoId(stop.id)) continue;
        out[safeRecordKey('stop', stop.id)] = stripUndefined({ kind: 'stop', ...stop });
      }
      for (const route of state.routes) {
        if (isDemoId(route.id) || !validRecordId(route.id)) continue;
        const { id, ...rest } = route;
        out[`route:${id}`] = stripUndefined({ kind: 'route', ...rest });
      }
      if (state.home) {
        out.home = stripUndefined({ kind: 'home', ...state.home });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        departuresStore.set((cur): DeparturesState => {
          const stops = new Map(cur.stops.map((s) => [s.id, s]));
          const routes = new Map(cur.routes.map((r) => [r.id, r]));
          let home = cur.home;

          for (const s of cur.stops) {
            if (!isDemoId(s.id) && removedSet.has(safeRecordKey('stop', s.id))) stops.delete(s.id);
          }
          for (const id of removedSet) {
            if (id.startsWith('route:') && !isDemoId(id.slice(6))) routes.delete(id.slice(6));
            else if (id === 'home') home = undefined;
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (!rec) continue;
            if (rec.kind === 'stop' && typeof rec.id === 'string') {
              const { kind: _k, ...rest } = rec;
              void _k;
              stops.set(rec.id, rest as unknown as DepartureStop);
            } else if (rec.kind === 'route' && id.startsWith('route:')) {
              const rid = id.slice(6);
              const { kind: _k, ...rest } = rec;
              void _k;
              routes.set(rid, { ...(rest as unknown as Omit<SavedRoute, 'id'>), id: rid });
            } else if (rec.kind === 'home' && id === 'home') {
              const { kind: _k, ...rest } = rec;
              void _k;
              home = rest as unknown as RoutePlace;
            }
          }

          return { ...cur, stops: [...stops.values()], routes: [...routes.values()], home };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return departuresStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 13. Study (Studium) ────────────────────────────────────────────────── */

function createStudyAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const state = studyStore.get();
      for (const c of state.courses) {
        if (isDemoId(c.id) || !validRecordId(c.id)) continue;
        const { id, ...rest } = c;
        out[`course:${id}`] = stripUndefined({ ...rest });
      }
      for (const d of state.deadlines) {
        if (isDemoId(d.id) || !validRecordId(d.id)) continue;
        const { id, ...rest } = d;
        out[`deadline:${id}`] = stripUndefined({ ...rest });
      }
      for (const s of state.sessions) {
        if (isDemoId(s.id) || !validRecordId(s.id)) continue;
        const { id, ...rest } = s;
        out[`session:${id}`] = stripUndefined({ ...rest });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        studyStore.set((cur): StudyState => {
          const courses = new Map(cur.courses.map((x) => [x.id, x]));
          const deadlines = new Map(cur.deadlines.map((x) => [x.id, x]));
          const sessions = new Map(cur.sessions.map((x) => [x.id, x]));

          for (const id of removedSet) {
            if (id.startsWith('course:') && !isDemoId(id.slice(7))) courses.delete(id.slice(7));
            else if (id.startsWith('deadline:') && !isDemoId(id.slice(9))) deadlines.delete(id.slice(9));
            else if (id.startsWith('session:') && !isDemoId(id.slice(8))) sessions.delete(id.slice(8));
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (!rec) continue;
            if (id.startsWith('course:')) {
              const cid = id.slice(7);
              courses.set(cid, { ...(rec as unknown as Omit<StudyCourse, 'id'>), id: cid });
            } else if (id.startsWith('deadline:')) {
              const did = id.slice(9);
              deadlines.set(did, { ...(rec as unknown as Omit<StudyDeadline, 'id'>), id: did });
            } else if (id.startsWith('session:')) {
              const sid = id.slice(8);
              sessions.set(sid, { ...(rec as unknown as Omit<StudySession, 'id'>), id: sid });
            }
          }

          return { courses: [...courses.values()], deadlines: [...deadlines.values()], sessions: [...sessions.values()] };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return studyStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 14. Timer (abgeschlossene Fokus- & Familien-Sitzungen; laufende Timer bleiben lokal) ─ */

function createTimerAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      for (const s of timerStore.get().sessions) {
        if (isDemoId(s.id) || !validRecordId(s.id)) continue;
        const { id, ...rest } = s;
        out[`session:${id}`] = stripUndefined({ kind: 'session', ...rest });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        timerStore.set((cur) => {
          const sessions = new Map(cur.sessions.map((x) => [x.id, x]));
          for (const id of removedSet) {
            if (id.startsWith('session:') && !isDemoId(id.slice(8))) sessions.delete(id.slice(8));
          }
          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (rec?.kind === 'session' && id.startsWith('session:')) {
              const sid = id.slice(8);
              const { kind: _k, ...rest } = rec;
              void _k;
              sessions.set(sid, { ...(rest as unknown as Omit<TimerSession, 'id'>), id: sid });
            }
          }
          return { ...cur, sessions: [...sessions.values()] };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return timerStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 15. Finance (Ausgaben, Taschengeld, Gruppen, Aufgaben) ─────────────── */

function createFinanceAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const state = financeStore.get();
      for (const p of state.plans) {
        if (isDemoId(p.memberId) || !validRecordId(p.memberId)) continue;
        out[`plan:${p.memberId}`] = stripUndefined({ ...p });
      }
      for (const paid of state.paid) {
        if (isDemoId(paid.memberId)) continue;
        out[safeRecordKey('paid', `${paid.memberId}:${paid.period}`)] = stripUndefined({ ...paid });
      }
      for (const e of state.expenses) {
        if (isDemoId(e.id) || !validRecordId(e.id)) continue;
        const { id, ...rest } = e;
        out[`expense:${id}`] = stripUndefined({ ...rest });
      }
      for (const g of state.groups ?? []) {
        if (isDemoId(g.id) || !validRecordId(g.id)) continue;
        const { id, ...rest } = g;
        out[`group:${id}`] = stripUndefined({ ...rest });
      }
      for (const c of state.chores) {
        if (isDemoId(c.id) || !validRecordId(c.id)) continue;
        const { id, ...rest } = c;
        out[`chore:${id}`] = stripUndefined({ ...rest });
      }
      for (const cl of state.choreLogs) {
        if (isDemoId(cl.id) || !validRecordId(cl.id)) continue;
        const { id, ...rest } = cl;
        out[`chorelog:${id}`] = stripUndefined({ ...rest });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        financeStore.set((cur): FinanceData => {
          const plans = new Map(cur.plans.map((x) => [x.memberId, x]));
          const paid = new Map(cur.paid.map((x) => [`${x.memberId}:${x.period}`, x]));
          const expenses = new Map(cur.expenses.map((x) => [x.id, x]));
          const groups = new Map((cur.groups ?? []).map((x) => [x.id, x]));
          const chores = new Map(cur.chores.map((x) => [x.id, x]));
          const choreLogs = new Map(cur.choreLogs.map((x) => [x.id, x]));

          for (const p of cur.paid) {
            if (!isDemoId(p.memberId) && removedSet.has(safeRecordKey('paid', `${p.memberId}:${p.period}`))) {
              paid.delete(`${p.memberId}:${p.period}`);
            }
          }
          for (const id of removedSet) {
            if (id.startsWith('plan:') && !isDemoId(id.slice(5))) plans.delete(id.slice(5));
            else if (id.startsWith('expense:') && !isDemoId(id.slice(8))) expenses.delete(id.slice(8));
            else if (id.startsWith('group:') && !isDemoId(id.slice(6))) groups.delete(id.slice(6));
            else if (id.startsWith('chore:') && !isDemoId(id.slice(6))) chores.delete(id.slice(6));
            else if (id.startsWith('chorelog:') && !isDemoId(id.slice(9))) choreLogs.delete(id.slice(9));
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (!rec) continue;
            if (id.startsWith('plan:') && typeof rec.memberId === 'string') {
              plans.set(rec.memberId, rec as unknown as AllowancePlan);
            } else if (id.startsWith('paid:') && typeof rec.memberId === 'string' && typeof rec.period === 'string') {
              paid.set(`${rec.memberId}:${rec.period}`, rec as unknown as AllowanceDue);
            } else if (id.startsWith('expense:')) {
              const eid = id.slice(8);
              expenses.set(eid, { ...(rec as unknown as Omit<Expense, 'id'>), id: eid });
            } else if (id.startsWith('group:')) {
              const gid = id.slice(6);
              groups.set(gid, { ...(rec as unknown as Omit<ExpenseGroup, 'id'>), id: gid });
            } else if (id.startsWith('chore:')) {
              const cid = id.slice(6);
              chores.set(cid, { ...(rec as unknown as Omit<ChoreTask, 'id'>), id: cid });
            } else if (id.startsWith('chorelog:')) {
              const clid = id.slice(9);
              choreLogs.set(clid, { ...(rec as unknown as Omit<ChoreCompletion, 'id'>), id: clid });
            }
          }

          return {
            plans: [...plans.values()],
            paid: [...paid.values()],
            expenses: [...expenses.values()],
            groups: [...groups.values()],
            chores: [...chores.values()],
            choreLogs: [...choreLogs.values()],
          };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return financeStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 16. Meds (Medikamente & Einnahmen; Anzeige-Einstellungen bleiben lokal) ─ */

function createMedsAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const state = medsStore.get();
      for (const m of state.medications) {
        if (isDemoId(m.id) || !validRecordId(m.id)) continue;
        const { id, ...rest } = m;
        out[`med:${id}`] = stripUndefined({ ...rest });
      }
      for (const l of state.logs) {
        if (isDemoId(l.id) || isDemoId(l.medId) || !validRecordId(l.id)) continue;
        const { id, ...rest } = l;
        out[`log:${id}`] = stripUndefined({ ...rest });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        medsStore.set((cur): MedsState => {
          const medications = new Map(cur.medications.map((x) => [x.id, x]));
          const logs = new Map(cur.logs.map((x) => [x.id, x]));

          for (const id of removedSet) {
            if (id.startsWith('med:') && !isDemoId(id.slice(4))) medications.delete(id.slice(4));
            else if (id.startsWith('log:') && !isDemoId(id.slice(4))) logs.delete(id.slice(4));
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (!rec) continue;
            if (id.startsWith('med:')) {
              const mid = id.slice(4);
              medications.set(mid, { ...(rec as unknown as Omit<Medication, 'id'>), id: mid });
            } else if (id.startsWith('log:')) {
              const lid = id.slice(4);
              logs.set(lid, { ...(rec as unknown as Omit<MedLog, 'id'>), id: lid });
            }
          }

          return { ...cur, medications: [...medications.values()], logs: [...logs.values()] };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return medsStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 17. Training (Trainingsplan, Workouts & Gewicht) ───────────────────── */

function createTrainingAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      const state = trainingStore.get();
      for (const p of state.plan) {
        if (isDemoId(p.id) || !validRecordId(p.id)) continue;
        const { id, ...rest } = p;
        out[`plan:${id}`] = stripUndefined({ kind: 'plan', ...rest });
      }
      for (const l of state.logs) {
        if (isDemoId(l.id) || !validRecordId(l.id)) continue;
        const { id, ...rest } = l;
        out[`log:${id}`] = stripUndefined({ kind: 'log', ...rest });
      }
      for (const w of state.weights) {
        if (w.memberId && isDemoId(w.memberId)) continue;
        out[safeRecordKey('weight', `${w.date}:${w.memberId ?? 'all'}`)] = stripUndefined({ kind: 'weight', ...w });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        trainingStore.set((cur): TrainingState => {
          const plan = new Map(cur.plan.map((x) => [x.id, x]));
          const logs = new Map(cur.logs.map((x) => [x.id, x]));
          const weights = new Map(cur.weights.map((x) => [`${x.date}:${x.memberId ?? 'all'}`, x]));

          for (const w of cur.weights) {
            if (removedSet.has(safeRecordKey('weight', `${w.date}:${w.memberId ?? 'all'}`))) {
              weights.delete(`${w.date}:${w.memberId ?? 'all'}`);
            }
          }
          for (const id of removedSet) {
            if (id.startsWith('plan:') && !isDemoId(id.slice(5))) plan.delete(id.slice(5));
            else if (id.startsWith('log:') && !isDemoId(id.slice(4))) logs.delete(id.slice(4));
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            const rec = asRecord(raw);
            if (!rec) continue;
            if (rec.kind === 'plan' && id.startsWith('plan:')) {
              const pid = id.slice(5);
              const { kind: _k, ...rest } = rec;
              void _k;
              plan.set(pid, { ...(rest as unknown as Omit<WorkoutPlanItem, 'id'>), id: pid });
            } else if (rec.kind === 'log' && id.startsWith('log:')) {
              const lid = id.slice(4);
              const { kind: _k, ...rest } = rec;
              void _k;
              logs.set(lid, { ...(rest as unknown as Omit<WorkoutLog, 'id'>), id: lid });
            } else if (rec.kind === 'weight' && typeof rec.date === 'string') {
              const { kind: _k, ...rest } = rec;
              void _k;
              const entry = rest as unknown as WeightEntry;
              weights.set(`${entry.date}:${entry.memberId ?? 'all'}`, entry);
            }
          }

          return { plan: [...plan.values()], logs: [...logs.values()], weights: [...weights.values()] };
        });
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return trainingStore.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

function createMyDayAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      for (const task of myDayStore.get().tasks) {
        if (isDemoId(task.id) || !validRecordId(task.id) || !task.text.trim()) continue;
        out[task.id] = stripUndefined({
          text: task.text,
          note: task.note,
          memberIds: [...task.memberIds],
          due: task.due,
          bucket: task.bucket,
          done: task.done,
          createdAt: task.createdAt,
          doneAt: task.doneAt,
        });
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      const removed = new Set(removedIds);
      applying = true;
      try {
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
            const memberIds = Array.isArray(r.memberIds)
              ? r.memberIds.filter((x): x is string => typeof x === 'string' && x.length > 0)
              : [];
            byId.set(id, {
              id,
              text: r.text,
              ...(typeof r.note === 'string' && r.note.trim() ? { note: r.note.trim() } : {}),
              memberIds,
              ...(typeof r.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.due) ? { due: r.due } : {}),
              bucket: isDayTimeBucket(r.bucket) ? r.bucket : 'anytime',
              done: r.done === true,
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
      return myDayStore.subscribe(() => {
        if (!applying) listener();
      });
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
  };
  for (const d of EXTENDED_SYNC_DOMAINS) {
    if (!adapters[d]) throw Error(`Missing domain adapter for ${d}`);
  }
  return adapters;
}

/**
 * Returns true if this device currently holds any non-demo local data in synced family domains
 * (used to offer a 1-click local backup export before a standalone device joins an existing family).
 */
export function hasLocalSyncedData(): boolean {
  const adapters = createDomainStoreAdapters();
  for (const d of EXTENDED_SYNC_DOMAINS) {
    const records = adapters[d].read();
    const keys = Object.keys(records);
    if (d === 'school') {
      // Ignore empty default `subjects` skeleton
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
  configStore.set((cur) => ({
    ...cur,
    members: [],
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
  });
  wasteStore.restore({ bins: [], putOut: {} });
  preppingStore.restore({
    items: [],
    checkedIds: [],
    customChecklist: [],
    checklistAssignees: {},
    scenarioChecked: [],
    plan: {
      meetingPointNear: '',
      meetingPointFar: '',
      radioStation: '',
      waterShutoff: '',
      fuseBox: '',
      gasShutoff: '',
      fireExtinguisher: '',
      firstAidLocation: '',
      documentsLocation: '',
      contacts: [],
    },
  });
  cleaningStore.restore({ tasks: [], logs: [] });
  remindersStore.restore({ entities: [], items: [], logs: [] });
  petsStore.restore({ pets: [], tasks: [], logs: [] });
  healthStore.restore({ profiles: {}, vaccines: [], allergies: [], conditions: [], checkups: [], appointments: [] });
  flatshareStore.restore({ supplies: [], rules: [], notes: [], presence: {} });
  gamesRecordsStore.restore({});
  weatherSettings.set(() => ({ places: [], activeId: undefined }));
  departuresStore.set((cur) => ({ ...cur, stops: [], routes: [], home: undefined }));
  studyStore.restore({ courses: [], deadlines: [], sessions: [] });
  timerStore.set((cur) => ({ ...cur, sessions: [] }));
  financeStore.restore({ plans: [], paid: [], expenses: [], groups: [], chores: [], choreLogs: [] });
  medsStore.set((cur) => ({ ...cur, medications: [], logs: [] }));
  trainingStore.restore({ plan: [], logs: [], weights: [] });
  myDayStore.set((cur) => ({ ...cur, tasks: [] }));
}

export type { DomainPayloadMap };

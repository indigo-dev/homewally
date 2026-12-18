import type { Member, SchoolConfig, Timetable } from '../types';
import { birthdays, type Birthday } from './birthdays';
import { configStore } from './config';
import {
  EXTENDED_SYNC_DOMAINS,
  toSharedBirthday,
  toSharedLocalEvent,
  toSharedMealRecords,
  toSharedMember,
  toSharedSchoolSubjects,
  toSharedSchoolTimetable,
  toSharedTodo,
  validRecordId,
  type DomainPayloadMap,
  type ExtendedSyncDomain,
  type SharedBirthday,
  type SharedLocalEvent,
  type SharedMealRecord,
  type SharedMember,
  type SharedTodo,
} from './familyDomains';
import { isDemoId } from './id';
import { localEvents, type LocalEvent } from './localEvents';
import { mealsStore, type MealsState, type PlannedMeal } from './meals';
import type { Recipe } from './mealsCatalog';
import {
  schoolExtrasStore,
  type SchoolExam,
  type SchoolExtrasState,
  type SchoolHomework,
  type SchoolSupply,
  type SchoolTeacher,
} from './schoolExtras';
import { todos, type Todo } from './todos';

export interface DomainStoreAdapter {
  /** Returns current local non-demo sanitized records keyed by record ID. */
  read(): Record<string, Record<string, unknown>>;
  /**
   * Merges confirmed remote records into the local store while preserving strictly local-only fields
   * (photo avatars, todo pinboard coordinates, grades, report cards, demo items, calendars, settings).
   */
  apply(activeRecords: Record<string, Record<string, unknown>>, removedIds: readonly string[]): void;
  /** Subscribes to local store changes; callback is NOT fired while `apply()` is executing. */
  subscribe(listener: () => void): () => void;
}

export type DomainStoreAdapters = Record<ExtendedSyncDomain, DomainStoreAdapter>;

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

          // Preserve local order for surviving members while updating synced fields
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
                // Keep local photo avatar untouched; otherwise apply synced avatar
                avatar: m.avatar.type === 'image' ? m.avatar : (remote.avatar ?? m.avatar),
              });
            } else {
              next.push(m);
            }
          }

          // Append newly synced remote members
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

/* ── 2. Todos (pinboard x/y/size/z coordinates preserved per device) ────── */

function createTodosAdapter(): DomainStoreAdapter {
  let applying = false;
  return {
    read() {
      const out: Record<string, Record<string, unknown>> = {};
      for (const item of todos.get()) {
        const rec = toSharedTodo(item);
        if (rec) out[rec.id] = stripUndefined(rec.payload) as unknown as Record<string, unknown>;
      }
      return out;
    },
    apply(activeRecords, removedIds) {
      applying = true;
      try {
        const removedSet = new Set(removedIds);
        todos.set((cur) => {
          const byId = new Map(cur.map((t) => [t.id, t]));
          const next: Todo[] = [];
          const seen = new Set<string>();

          for (const item of cur) {
            if (isDemoId(item.id)) {
              next.push(item);
              continue;
            }
            if (removedSet.has(item.id)) continue;
            const remote = activeRecords[item.id] as unknown as SharedTodo | undefined;
            if (remote && typeof remote.text === 'string') {
              seen.add(item.id);
              next.push({
                ...item,
                text: remote.text,
                memberIds: Array.isArray(remote.memberIds) ? remote.memberIds : [],
                due: remote.due,
                done: Boolean(remote.done),
                doneAt: remote.done ? remote.doneAt : undefined,
              });
            } else {
              next.push(item);
            }
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            if (seen.has(id) || byId.has(id) || !validRecordId(id)) continue;
            const remote = raw as unknown as SharedTodo;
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
      } finally {
        applying = false;
      }
    },
    subscribe(listener) {
      return todos.subscribe(() => {
        if (!applying) listener();
      });
    },
  };
}

/* ── 3. Local Family Calendar Events (series, exdates, overrides, TZ) ───── */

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
              next.push({
                id: ev.id,
                createdAt: ev.createdAt,
                ...remote,
              });
            } else {
              next.push(ev);
            }
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            if (seen.has(id) || byId.has(id) || !validRecordId(id)) continue;
            const remote = raw as unknown as SharedLocalEvent;
            if (typeof remote?.title !== 'string' || typeof remote?.date !== 'string') continue;
            next.push({
              id,
              createdAt: Date.now(),
              ...remote,
            });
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

/* ── 4. Meals (plan slots + custom recipes; favoriteIds preserved locally) ─ */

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
            if (id.startsWith('slot:')) {
              delete plan[id.slice(5)];
            } else if (id.startsWith('recipe:')) {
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

/* ── 5. Birthdays (demo birthdays preserved locally) ────────────────────── */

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
              next.push({
                id: b.id,
                createdAt: b.createdAt,
                ...remote,
              });
            } else {
              next.push(b);
            }
          }

          for (const [id, raw] of Object.entries(activeRecords)) {
            if (seen.has(id) || byId.has(id) || !validRecordId(id)) continue;
            const remote = raw as unknown as SharedBirthday;
            if (typeof remote?.name !== 'string') continue;
            next.push({
              id,
              createdAt: Date.now(),
              ...remote,
            });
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

/* ── 6. School (timetables, subjects, teachers, homework, exams w/o grades, supplies, packHints) ─ */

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
        // Strictly strip achieved `grade` — grades remain strictly local!
        const { id, createdAt: _c, grade: _grade, ...rest } = ex;
        void _c;
        void _grade;
        out[`exam:${id}`] = stripUndefined({ kind: 'exam', ...rest });
      }
      for (const sup of extras.supplies) {
        if (!validRecordId(sup.id)) continue;
        const { id, ...rest } = sup;
        out[`supply:${id}`] = stripUndefined({ kind: 'supply', ...rest });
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

        // 1. Apply subjects & member timetables into configStore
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

        // 2. Apply teachers, homework, exams (preserving local grade!), supplies, packHints into schoolExtrasStore
        //    Grades and reportCards are NEVER touched!
        schoolExtrasStore.set((cur): SchoolExtrasState => {
          const teachers = new Map(cur.teachers.map((x) => [x.id, x]));
          const homework = new Map(cur.homework.map((x) => [x.id, x]));
          const exams = new Map(cur.exams.map((x) => [x.id, x]));
          const supplies = new Map(cur.supplies.map((x) => [x.id, x]));
          const packHints: Record<string, string> = { ...cur.packHints };

          for (const id of removedSet) {
            if (id.startsWith('teacher:')) teachers.delete(id.slice(8));
            else if (id.startsWith('homework:')) homework.delete(id.slice(9));
            else if (id.startsWith('exam:')) exams.delete(id.slice(5));
            else if (id.startsWith('supply:')) supplies.delete(id.slice(7));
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
            } else if (rec.kind === 'exam' && id.startsWith('exam:')) {
              const eid = id.slice(5);
              const existing = exams.get(eid);
              const { kind: _k, grade: _ignoreGrade, ...rest } = rec;
              void _k;
              void _ignoreGrade;
              exams.set(eid, {
                ...(rest as unknown as Omit<SchoolExam, 'id' | 'createdAt'>),
                id: eid,
                createdAt: existing?.createdAt ?? Date.now(),
                // Preserve local achieved grade if present
                ...(existing?.grade !== undefined ? { grade: existing.grade } : {}),
              });
            } else if (rec.kind === 'supply' && id.startsWith('supply:')) {
              const sid = id.slice(7);
              const { kind: _k, ...rest } = rec;
              void _k;
              supplies.set(sid, { ...(rest as unknown as Omit<SchoolSupply, 'id'>), id: sid });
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
            packHints,
            // grades & reportCards strictly preserved locally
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

export function createDomainStoreAdapters(): DomainStoreAdapters {
  const adapters: DomainStoreAdapters = {
    members: createMembersAdapter(),
    todos: createTodosAdapter(),
    localEvents: createLocalEventsAdapter(),
    meals: createMealsAdapter(),
    birthdays: createBirthdaysAdapter(),
    school: createSchoolAdapter(),
  };
  // Sanity assertion that every extended domain has an adapter
  for (const d of EXTENDED_SYNC_DOMAINS) {
    if (!adapters[d]) throw Error(`Missing domain adapter for ${d}`);
  }
  return adapters;
}

export type { DomainPayloadMap };

import type { Avatar, Member, SchoolConfig, Timetable } from '../types';
import type { Birthday } from './birthdays';
import type { LocalEvent } from './localEvents';
import type { MealsState, MealSlot, PlannedMeal } from './meals';
import type { Recipe } from './mealsCatalog';
import { isPinboardCategory, type PinboardCategory, type PinboardFact, type PinboardNote } from './pinboard';
import { isDemoId } from './id';
import type { ShoppingRole } from './familyShopping';
import { writable } from './familyShopping';

export const SYNC_DOMAINS = [
  'shopping',
  'members',
  'pinboard',
  'localEvents',
  'meals',
  'birthdays',
  'school',
  'waste',
  'prepping',
  'cleaning',
  'reminders',
  'pets',
  'health',
  'flatshare',
  'games',
  'weather',
  'departures',
  'study',
  'timer',
  'finance',
  'meds',
  'training',
  'myday',
  'sharedCalendars',
] as const;
export type SyncDomain = (typeof SYNC_DOMAINS)[number];

export const EXTENDED_SYNC_DOMAINS = [
  'members',
  'pinboard',
  'localEvents',
  'meals',
  'birthdays',
  'school',
  'waste',
  'prepping',
  'cleaning',
  'reminders',
  'pets',
  'health',
  'flatshare',
  'games',
  'weather',
  'departures',
  'study',
  'timer',
  'finance',
  'meds',
  'training',
  'myday',
  'sharedCalendars',
] as const;
export type ExtendedSyncDomain = (typeof EXTENDED_SYNC_DOMAINS)[number];

/** Strictly local-only domains: personal cycle tracking, binary photos, device launcher, external calendar secrets, AI/API keys. */
export const EXCLUDED_LOCAL_DOMAINS = ['cycle', 'photos', 'calendars', 'voice', 'launcher', 'reminderSnoozes'] as const;
export type ExcludedLocalDomain = (typeof EXCLUDED_LOCAL_DOMAINS)[number];

export const DOMAIN_PREREQUISITES: Readonly<Record<SyncDomain, readonly SyncDomain[]>> = Object.freeze({
  shopping: [],
  members: [],
  pinboard: ['members'],
  localEvents: ['members'],
  meals: ['members'],
  birthdays: [],
  school: ['members'],
  waste: ['members'],
  prepping: ['members'],
  cleaning: ['members'],
  reminders: ['members'],
  pets: ['members'],
  health: ['members'],
  flatshare: ['members'],
  games: ['members'],
  weather: [],
  departures: ['members'],
  study: ['members'],
  timer: ['members'],
  finance: ['members'],
  meds: ['members'],
  training: ['members'],
  myday: ['members'],
  sharedCalendars: ['members'],
});

export function isSyncDomain(value: string): value is SyncDomain {
  return (SYNC_DOMAINS as readonly string[]).includes(value);
}

export function isExtendedSyncDomain(value: string): value is ExtendedSyncDomain {
  return (EXTENDED_SYNC_DOMAINS as readonly string[]).includes(value);
}

export function isExcludedLocalDomain(value: string): value is ExcludedLocalDomain {
  return (EXCLUDED_LOCAL_DOMAINS as readonly string[]).includes(value);
}

/** Shared avatars never carry base64 photo data URLs; photos stay strictly local. */
export type SharedAvatar = Exclude<Avatar, { type: 'image' }>;

/**
 * Stable family member identity synced across devices.
 * Intentionally decoupled from device authentication UIDs and access roles (`reader`/`editor`/`admin`).
 */
export interface SharedMember {
  name: string;
  color: string;
  avatar: SharedAvatar;
}

/** Synced pinboard note payload. Pinboard coordinates (`x`, `y`, `size`, `z`) stay local per device. */
export interface SharedPinboardNote {
  text: string;
  memberIds: string[];
  due?: string;
  done: boolean;
  doneAt?: number;
}

/** Synced permanent pinboard reference entry (stored in the `pinboard` domain under `fact:<id>`). */
export interface SharedPinboardFact {
  kind: 'fact';
  category: PinboardCategory;
  title: string;
  value: string;
  note?: string;
  memberIds: string[];
  masked?: boolean;
}

export type SharedPinboardRecord = SharedPinboardNote | SharedPinboardFact;

/** Synced local calendar event (series, exceptions, overrides, IANA timezone). Never contains ICS links. */
export type SharedLocalEvent = Omit<LocalEvent, 'id' | 'createdAt'>;

/** Synced meal slot or custom recipe. */
export type SharedMealRecord =
  ({ kind: 'slot'; ymd: string; slot: MealSlot } & PlannedMeal) | ({ kind: 'recipe' } & Omit<Recipe, 'id' | 'builtIn'>);

/** Synced birthday record without local demo markers. */
export type SharedBirthday = Omit<Birthday, 'id' | 'demo' | 'createdAt'>;

/** The school store adapter also shares grades and report cards when school sync is enabled. */
export type SharedSchoolRecord =
  | ({ kind: 'timetable'; memberId: string } & Timetable)
  | ({ kind: 'subjects' } & SchoolConfig)
  | {
      kind: 'extra';
      extraType: 'teacher' | 'task' | 'supply' | 'pack';
      memberId: string;
      title: string;
      subjectId?: string;
      due?: string;
      done?: boolean;
      note?: string;
    };

export type DomainPayloadMap = {
  members: SharedMember;
  pinboard: SharedPinboardRecord;
  localEvents: SharedLocalEvent;
  meals: SharedMealRecord;
  birthdays: SharedBirthday;
  school: SharedSchoolRecord;
  waste: Record<string, unknown>;
  prepping: Record<string, unknown>;
  cleaning: Record<string, unknown>;
  reminders: Record<string, unknown>;
  pets: Record<string, unknown>;
  health: Record<string, unknown>;
  flatshare: Record<string, unknown>;
  games: Record<string, unknown>;
  weather: Record<string, unknown>;
  departures: Record<string, unknown>;
  study: Record<string, unknown>;
  timer: Record<string, unknown>;
  finance: Record<string, unknown>;
  meds: Record<string, unknown>;
  training: Record<string, unknown>;
  myday: Record<string, unknown>;
  sharedCalendars: Record<string, unknown>;
};

export interface DomainRecord<D extends ExtendedSyncDomain = ExtendedSyncDomain> {
  id: string;
  payload: DomainPayloadMap[D];
}

export interface MemberLinkMap {
  /** local Member.id -> shared family person ID */
  localToShared: Record<string, string>;
}

const RECORD_ID_RE = /^[a-zA-Z0-9:_-]{1,96}$/;
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^\d{2}:\d{2}$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const NO_CTRL = (s: string) => !/\p{Cc}/u.test(s);

export function validRecordId(id: string): boolean {
  return (
    typeof id === 'string' && RECORD_ID_RE.test(id) && !isDemoId(id) && id !== '__proto__' && id !== 'constructor' && id !== 'prototype'
  );
}

export function sanitizeSharedAvatar(avatar: Avatar | undefined): SharedAvatar {
  if (!avatar || avatar.type === 'image') return { type: 'initials' };
  if (avatar.type === 'emoji' && typeof avatar.value === 'string' && avatar.value.trim() && avatar.value.length <= 16) {
    return { type: 'emoji', value: avatar.value };
  }
  if (
    avatar.type === 'svg' &&
    (avatar.pack === 'illustrated' || avatar.pack === 'geometric') &&
    typeof avatar.id === 'string' &&
    /^[a-zA-Z0-9_-]{1,40}$/.test(avatar.id)
  ) {
    return { type: 'svg', pack: avatar.pack, id: avatar.id };
  }
  return { type: 'initials' };
}

/** Converts a local Member into a safe shared payload (strips photos, demo flags, timetables, and any device permissions). */
export function toSharedMember(member: Member): DomainRecord<'members'> | null {
  if (member.demo || !validRecordId(member.id)) return null;
  const name = member.name.trim();
  if (!name || name.length > 60 || !NO_CTRL(name)) return null;
  const color = COLOR_RE.test(member.color) ? member.color : '#3b82f6';
  return {
    id: member.id,
    payload: { name, color, avatar: sanitizeSharedAvatar(member.avatar) },
  };
}

export function resolveSharedMemberId(localId: string, linkMap?: MemberLinkMap): string {
  return linkMap?.localToShared[localId] ?? localId;
}

export function resolveLocalMemberId(sharedId: string, linkMap?: MemberLinkMap): string {
  if (!linkMap) return sharedId;
  for (const [localId, target] of Object.entries(linkMap.localToShared)) {
    if (target === sharedId) return localId;
  }
  return sharedId;
}

export function mapMemberIdsToShared(ids: readonly string[], linkMap?: MemberLinkMap): string[] {
  return [...new Set(ids.filter(validRecordId).map((id) => resolveSharedMemberId(id, linkMap)))];
}

export function toSharedPinboardNote(note: PinboardNote, linkMap?: MemberLinkMap): DomainRecord<'pinboard'> | null {
  if (!validRecordId(note.id)) return null;
  const text = note.text.trim();
  if (!text || text.length > 300 || !NO_CTRL(text)) return null;
  return {
    id: note.id,
    payload: {
      text,
      memberIds: mapMemberIdsToShared(note.memberIds, linkMap),
      ...(note.due && YMD_RE.test(note.due) ? { due: note.due } : {}),
      done: Boolean(note.done),
      ...(note.done && typeof note.doneAt === 'number' && Number.isFinite(note.doneAt) ? { doneAt: Math.round(note.doneAt) } : {}),
    },
  };
}

export function toSharedPinboardFact(fact: PinboardFact, linkMap?: MemberLinkMap): DomainRecord<'pinboard'> | null {
  if (!validRecordId(fact.id)) return null;
  const recordId = `fact:${fact.id}`;
  if (!validRecordId(recordId)) return null;
  const title = fact.title.trim();
  const value = fact.value.trim();
  if (!title || title.length > 140 || !NO_CTRL(title)) return null;
  if (!value || value.length > 240 || !NO_CTRL(value)) return null;
  const note = fact.note?.trim();
  if (note && (note.length > 500 || /\p{Cc}/u.test(note.replace(/[\r\n\t]/g, '')))) return null;
  return {
    id: recordId,
    payload: {
      kind: 'fact',
      category: isPinboardCategory(fact.category) ? fact.category : 'misc',
      title,
      value,
      ...(note ? { note } : {}),
      memberIds: mapMemberIdsToShared(fact.memberIds, linkMap),
      ...(fact.masked === true ? { masked: true } : {}),
    },
  };
}

export function toSharedLocalEvent(ev: LocalEvent, linkMap?: MemberLinkMap): DomainRecord<'localEvents'> | null {
  if (!validRecordId(ev.id)) return null;
  const title = ev.title.trim();
  if (!title || title.length > 160 || !NO_CTRL(title) || !YMD_RE.test(ev.date)) return null;
  const overrides = ev.overrides
    ? Object.fromEntries(
        Object.entries(ev.overrides).map(([k, ov]) => [
          k,
          {
            ...ov,
            ...(ov.memberIds ? { memberIds: mapMemberIdsToShared(ov.memberIds, linkMap) } : {}),
          },
        ]),
      )
    : undefined;
  return {
    id: ev.id,
    payload: {
      title,
      date: ev.date,
      ...(ev.allDay && ev.endDate && YMD_RE.test(ev.endDate) && ev.endDate > ev.date ? { endDate: ev.endDate } : {}),
      allDay: Boolean(ev.allDay),
      ...(!ev.allDay && ev.startTime && HM_RE.test(ev.startTime) ? { startTime: ev.startTime } : {}),
      ...(!ev.allDay && ev.endTime && HM_RE.test(ev.endTime) ? { endTime: ev.endTime } : {}),
      ...(!ev.allDay && ev.timeZone ? { timeZone: ev.timeZone } : {}),
      repeat: ev.repeat,
      ...(ev.repeat !== 'none' && ev.until && YMD_RE.test(ev.until) ? { until: ev.until } : {}),
      ...(ev.repeat !== 'none' && ev.exdates?.length ? { exdates: [...new Set(ev.exdates.filter((d) => YMD_RE.test(d)))].sort() } : {}),
      ...(ev.repeat !== 'none' && overrides && Object.keys(overrides).length ? { overrides } : {}),
      memberIds: mapMemberIdsToShared(ev.memberIds, linkMap),
      ...(ev.allDay && ev.schoolFree ? { schoolFree: true } : {}),
      ...(ev.busyOnly ? { busyOnly: true } : {}),
      ...(ev.location?.trim() ? { location: ev.location.trim().slice(0, 120) } : {}),
      ...(ev.notes?.trim() ? { notes: ev.notes.trim().slice(0, 600) } : {}),
    },
  };
}

export function toSharedMealRecords(state: MealsState, linkMap?: MemberLinkMap): DomainRecord<'meals'>[] {
  const out: DomainRecord<'meals'>[] = [];
  for (const [k, meal] of Object.entries(state.plan)) {
    const [ymd, slot] = k.split(':') as [string, MealSlot];
    if (!YMD_RE.test(ymd) || !['breakfast', 'lunch', 'dinner'].includes(slot)) continue;
    if (!meal.recipeId && !meal.customTitle?.trim()) continue;
    out.push({
      id: `slot:${ymd}:${slot}`,
      payload: {
        kind: 'slot',
        ymd,
        slot,
        ...(meal.recipeId ? { recipeId: meal.recipeId } : {}),
        ...(meal.customTitle?.trim() ? { customTitle: meal.customTitle.trim().slice(0, 120) } : {}),
        ...(meal.cookMemberId && validRecordId(meal.cookMemberId)
          ? { cookMemberId: resolveSharedMemberId(meal.cookMemberId, linkMap) }
          : {}),
        ...(meal.notes?.trim() ? { notes: meal.notes.trim().slice(0, 300) } : {}),
      },
    });
  }
  for (const r of state.recipes) {
    if (!validRecordId(r.id) || !r.name.trim()) continue;
    const { id, builtIn: _builtIn, ...rest } = r;
    void _builtIn;
    out.push({
      id: `recipe:${id}`,
      payload: { kind: 'recipe', ...rest, name: r.name.trim().slice(0, 120) },
    });
  }
  return out;
}

export function toSharedBirthday(b: Birthday, linkMap?: MemberLinkMap): DomainRecord<'birthdays'> | null {
  if (b.demo || !validRecordId(b.id)) return null;
  const name = b.name.trim();
  if (!name || name.length > 100 || !NO_CTRL(name)) return null;
  const { id, demo: _demo, createdAt: _createdAt, memberId, ...rest } = b;
  void _demo;
  void _createdAt;
  return {
    id,
    payload: {
      ...rest,
      ...(memberId && validRecordId(memberId) ? { memberId: resolveSharedMemberId(memberId, linkMap) } : {}),
      name,
    },
  };
}

export function toSharedSchoolTimetable(memberId: string, timetable: Timetable, linkMap?: MemberLinkMap): DomainRecord<'school'> | null {
  if (!validRecordId(memberId)) return null;
  const sharedId = resolveSharedMemberId(memberId, linkMap);
  return {
    id: `tt:${sharedId}`,
    payload: { kind: 'timetable', memberId: sharedId, ...timetable },
  };
}

export function toSharedSchoolSubjects(school: SchoolConfig): DomainRecord<'school'> {
  return { id: 'subjects', payload: { kind: 'subjects', colors: { ...school.colors }, custom: school.custom.map((s) => ({ ...s })) } };
}

/**
 * Reconciles removal of a family member across all domain records without ever affecting device access rights.
 * Returns updated payload, or `null` when the record is strictly scoped to the removed child (e.g. their timetable) and should be tombstoned.
 */
export function pruneRemovedMemberFromRecord<D extends ExtendedSyncDomain>(
  domain: D,
  payload: DomainPayloadMap[D],
  removedMemberId: string,
): DomainPayloadMap[D] | null {
  if (domain === 'pinboard') {
    const rec = payload as SharedPinboardRecord;
    return { ...rec, memberIds: rec.memberIds.filter((id) => id !== removedMemberId) } as DomainPayloadMap[D];
  }
  if (domain === 'localEvents') {
    const ev = payload as SharedLocalEvent;
    const nextOverrides = ev.overrides
      ? Object.fromEntries(
          Object.entries(ev.overrides).map(([k, ov]) => [
            k,
            ov.memberIds ? { ...ov, memberIds: ov.memberIds.filter((id) => id !== removedMemberId) } : ov,
          ]),
        )
      : undefined;
    return {
      ...ev,
      memberIds: ev.memberIds.filter((id) => id !== removedMemberId),
      ...(nextOverrides ? { overrides: nextOverrides } : {}),
    } as DomainPayloadMap[D];
  }
  if (domain === 'meals') {
    const meal = payload as SharedMealRecord;
    if (meal.kind === 'slot' && meal.cookMemberId === removedMemberId) {
      const { cookMemberId: _drop, ...rest } = meal;
      void _drop;
      return rest as DomainPayloadMap[D];
    }
    return payload;
  }
  if (domain === 'school') {
    const rec = payload as SharedSchoolRecord;
    if ((rec.kind === 'timetable' || rec.kind === 'extra') && rec.memberId === removedMemberId) return null;
    return payload;
  }
  if (domain === 'birthdays') {
    const rec = payload as SharedBirthday;
    if (rec.memberId === removedMemberId) {
      const { memberId: _drop, ...rest } = rec;
      void _drop;
      return rest as DomainPayloadMap[D];
    }
    return payload;
  }
  return payload;
}

export interface DomainAdoptionPreview<D extends ExtendedSyncDomain> {
  readonly domain: D;
  readonly onlyLocal: DomainRecord<D>[];
  readonly onlyFamily: DomainRecord<D>[];
  readonly overlaps: { id: string; local: DomainPayloadMap[D]; family: DomainPayloadMap[D]; identical: boolean }[];
  readonly excludedDemoCount: number;
}

/** Compares private local records with confirmed family records; never merges automatically. */
export function previewDomainAdoption<D extends ExtendedSyncDomain>(
  domain: D,
  localRecords: readonly DomainRecord<D>[],
  familyRecords: readonly DomainRecord<D>[],
  excludedDemoCount = 0,
): DomainAdoptionPreview<D> {
  const familyById = new Map(familyRecords.map((r) => [r.id, r]));
  const localById = new Map(localRecords.map((r) => [r.id, r]));
  const onlyLocal: DomainRecord<D>[] = [];
  const overlaps: DomainAdoptionPreview<D>['overlaps'] = [];
  for (const loc of localRecords) {
    const fam = familyById.get(loc.id);
    if (!fam) onlyLocal.push(loc);
    else {
      overlaps.push({
        id: loc.id,
        local: loc.payload,
        family: fam.payload,
        identical: JSON.stringify(loc.payload) === JSON.stringify(fam.payload),
      });
    }
  }
  const onlyFamily = familyRecords.filter((f) => !localById.has(f.id));
  return Object.freeze({ domain, onlyLocal, onlyFamily, overlaps, excludedDemoCount });
}

export interface DomainBackupFile<D extends ExtendedSyncDomain = ExtendedSyncDomain> {
  format: 'homewally-family-domain';
  version: 1;
  domain: D;
  records: DomainRecord<D>[];
}

export function exportDomainBackup<D extends ExtendedSyncDomain>(
  role: ShoppingRole,
  domain: D,
  records: readonly DomainRecord<D>[],
): string {
  if (!['reader', 'editor', 'admin'].includes(role)) throw Error('Access denied');
  if (!isExtendedSyncDomain(domain)) throw Error('Unsupported domain');
  const seen = new Set<string>();
  const clean: DomainRecord<D>[] = [];
  for (const r of records) {
    if (!validRecordId(r.id) || seen.has(r.id) || !r.payload || typeof r.payload !== 'object') throw Error('Invalid record');
    seen.add(r.id);
    clean.push({ id: r.id, payload: structuredClone(r.payload) });
  }
  const payload: DomainBackupFile<D> = { format: 'homewally-family-domain', version: 1, domain, records: clean };
  return JSON.stringify(payload);
}

export function parseDomainBackup(text: string): DomainBackupFile {
  if (typeof text !== 'string' || text.length > 2_097_152) throw Error('Invalid family backup');
  const raw = JSON.parse(text) as Record<string, unknown>;
  if (
    raw?.format !== 'homewally-family-domain' ||
    raw.version !== 1 ||
    typeof raw.domain !== 'string' ||
    !isExtendedSyncDomain(raw.domain) ||
    !Array.isArray(raw.records) ||
    Object.keys(raw).length !== 4
  )
    throw Error('Invalid family backup');
  const seen = new Set<string>();
  const records: DomainRecord[] = [];
  for (const entry of raw.records) {
    if (
      !entry ||
      typeof entry !== 'object' ||
      !validRecordId((entry as DomainRecord).id) ||
      seen.has((entry as DomainRecord).id) ||
      !(entry as DomainRecord).payload ||
      typeof (entry as DomainRecord).payload !== 'object'
    )
      throw Error('Invalid family record');
    seen.add((entry as DomainRecord).id);
    records.push({ id: (entry as DomainRecord).id, payload: structuredClone((entry as DomainRecord).payload) });
  }
  return { format: 'homewally-family-domain', version: 1, domain: raw.domain, records };
}

export interface LocalDomainSnapshot<D extends ExtendedSyncDomain> {
  readonly role: ShoppingRole;
  readonly enabled: boolean;
  readonly records: readonly DomainRecord<D>[];
}

/**
 * In-memory contract-test adapter for any Milestone 3 family domain.
 * Enforces explicit domain enablement, device roles, optimistic concurrency, tombstones, and export.
 */
export function localFamilyDomain<D extends ExtendedSyncDomain>(
  domain: D,
  initial: { role: ShoppingRole; enabled: boolean; records?: DomainRecord<D>[] },
) {
  if (!isExtendedSyncDomain(domain)) throw Error('Unsupported domain');
  const listeners = new Set<() => void>();
  const revisions = new Map<string, { revision: number; state: 'active' | 'removed'; payload?: DomainPayloadMap[D] }>();
  for (const r of initial.records ?? []) {
    if (!validRecordId(r.id)) throw Error('Invalid record ID');
    revisions.set(r.id, { revision: 1, state: 'active', payload: structuredClone(r.payload) });
  }
  let role: ShoppingRole = initial.role;
  let enabled = initial.enabled;
  let revoked = false;

  const buildSnapshot = (): LocalDomainSnapshot<D> => {
    const records: DomainRecord<D>[] = [];
    for (const [id, entry] of revisions.entries()) {
      if (entry.state === 'active' && entry.payload) records.push(Object.freeze({ id, payload: structuredClone(entry.payload) }));
    }
    return Object.freeze({ role, enabled, records: Object.freeze(records) });
  };
  let snap = buildSnapshot();
  const emit = () => {
    snap = buildSnapshot();
    listeners.forEach((fn) => fn());
  };

  return {
    domain,
    get: () => snap,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    setEnabled(next: boolean) {
      if (role !== 'admin') return false;
      enabled = next;
      emit();
      return true;
    },
    setRole(next: ShoppingRole) {
      role = next;
      emit();
    },
    revoke() {
      revoked = true;
      revisions.clear();
      enabled = false;
      emit();
    },
    put(
      id: string,
      payload: DomainPayloadMap[D],
      expectedRevision?: number,
    ): { status: 'confirmed' | 'conflict' | 'denied'; revision?: number } {
      if (revoked || !enabled || !writable(role) || !validRecordId(id)) return { status: 'denied' };
      const cur = revisions.get(id);
      const curRev = cur?.revision ?? 0;
      if (expectedRevision !== undefined && expectedRevision !== curRev) return { status: 'conflict', revision: curRev };
      const nextRev = curRev + 1;
      revisions.set(id, { revision: nextRev, state: 'active', payload: structuredClone(payload) });
      emit();
      return { status: 'confirmed', revision: nextRev };
    },
    remove(id: string, expectedRevision?: number): { status: 'confirmed' | 'conflict' | 'denied' | 'satisfied'; revision?: number } {
      if (revoked || !enabled || !writable(role) || !validRecordId(id)) return { status: 'denied' };
      const cur = revisions.get(id);
      if (!cur || cur.state === 'removed') return { status: 'satisfied', revision: cur?.revision ?? 0 };
      if (expectedRevision !== undefined && expectedRevision !== cur.revision) return { status: 'conflict', revision: cur.revision };
      const nextRev = cur.revision + 1;
      revisions.set(id, { revision: nextRev, state: 'removed' });
      emit();
      return { status: 'confirmed', revision: nextRev };
    },
    tombstoneCount: () => [...revisions.values()].filter((e) => e.state === 'removed').length,
    exportBackup: () => {
      if (revoked || !enabled) throw Error('Access denied');
      return exportDomainBackup(role, domain, snap.records);
    },
  };
}

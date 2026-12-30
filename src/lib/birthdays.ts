import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, startOfDay } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';
import { normalizeFeatureEnabled, reorderFeatureBy, reorderFeatureToIndex } from './featureOrder';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { t } from '../i18n';

const KEY = 'fc.birthdays';

export const BIRTHDAY_GROUPS = ['family', 'friends', 'school', 'work', 'misc'] as const;
export type BirthdayGroup = (typeof BIRTHDAY_GROUPS)[number];

export const BIRTHDAY_KINDS = ['birthday', 'anniversary', 'holiday'] as const;
export type BirthdayKind = (typeof BIRTHDAY_KINDS)[number];

export function birthdayKindIcon(kind?: BirthdayKind): string {
  if (kind === 'anniversary') return '💍';
  if (kind === 'holiday') return '✨';
  return '🎂';
}

export const GIFT_STATUSES = ['idea', 'bought', 'wrapped'] as const;
export type GiftStatus = (typeof GIFT_STATUSES)[number];

export interface GiftIdea {
  id: string;
  title: string;
  price?: string;
  note?: string;
  status: GiftStatus;
}

export interface PastGift {
  year: number;
  title: string;
}

export interface BirthdayCelebration {
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM */
  startTime?: string;
  /** HH:MM */
  endTime?: string;
  /** Treffpunkt / Ort */
  location?: string;
  note?: string;
  showInCalendar: boolean;
}

/**
 * A birthday managed by the self-contained Birthdays Mini-App.
 * Stored locally on this device (`fc.birthdays`) and exposed to the Calendar via the standardized calendar provider.
 */
export interface Birthday {
  id: string;
  name: string;
  /** 1..12 */
  month: number;
  /** 1..31 */
  day: number;
  /** optional 4-digit birth year for automatic age display */
  year?: number;
  /** Optional link to a household member (shows avatar; calendar entry stays visible to everyone). */
  memberId?: string;
  /** Optional link to a pet from the Pets Wapp (shows pet badge when Pets is active). */
  petId?: string;
  /** Optional occasion type (defaults to 'birthday') */
  kind?: BirthdayKind;
  group?: BirthdayGroup;
  notes?: string;
  gifts?: GiftIdea[];
  pastGifts?: PastGift[];
  celebration?: BirthdayCelebration;
  demo?: true;
  createdAt: number;
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^\d{2}:\d{2}$/;
const maxDayForMonth = (month: number) => [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 31;

function parseGift(raw: unknown): GiftIdea | null {
  if (!isRecord(raw)) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) return null;
  const status = GIFT_STATUSES.includes(raw.status as GiftStatus) ? (raw.status as GiftStatus) : 'idea';
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : uid(),
    title,
    price: typeof raw.price === 'string' && raw.price.trim() ? raw.price.trim() : undefined,
    note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : undefined,
    status,
  };
}

function parsePastGift(raw: unknown): PastGift | null {
  if (!isRecord(raw)) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const year = typeof raw.year === 'number' && Number.isInteger(raw.year) && raw.year >= 1900 && raw.year <= 2200 ? raw.year : 0;
  if (!title || !year) return null;
  return { year, title };
}

function parseCelebration(raw: unknown): BirthdayCelebration | undefined {
  if (!isRecord(raw)) return undefined;
  const date = typeof raw.date === 'string' && YMD_RE.test(raw.date) ? raw.date : '';
  if (!date) return undefined;
  const startTime = typeof raw.startTime === 'string' && HM_RE.test(raw.startTime) ? raw.startTime : undefined;
  const endTime = typeof raw.endTime === 'string' && HM_RE.test(raw.endTime) ? raw.endTime : undefined;
  return {
    date,
    startTime,
    endTime: startTime && endTime && endTime > startTime ? endTime : undefined,
    location: typeof raw.location === 'string' && raw.location.trim() ? raw.location.trim() : undefined,
    note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : undefined,
    showInCalendar: raw.showInCalendar !== false,
  };
}

function parseBirthday(raw: unknown): Birthday | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  const month = typeof raw.month === 'number' && Number.isInteger(raw.month) ? raw.month : 0;
  if (month < 1 || month > 12) return null;
  const day = typeof raw.day === 'number' && Number.isInteger(raw.day) ? raw.day : 0;
  if (day < 1 || day > maxDayForMonth(month)) return null;
  const year = typeof raw.year === 'number' && Number.isInteger(raw.year) && raw.year >= 1900 && raw.year <= 2100 ? raw.year : undefined;
  const memberId = typeof raw.memberId === 'string' && raw.memberId.trim() ? raw.memberId.trim() : undefined;
  const petId = !memberId && typeof raw.petId === 'string' && raw.petId.trim() ? raw.petId.trim() : undefined;
  const kind = BIRTHDAY_KINDS.includes(raw.kind as BirthdayKind) && raw.kind !== 'birthday' ? (raw.kind as BirthdayKind) : undefined;
  const group = BIRTHDAY_GROUPS.includes(raw.group as BirthdayGroup) ? (raw.group as BirthdayGroup) : undefined;
  const gifts = Array.isArray(raw.gifts) ? raw.gifts.map(parseGift).filter((g): g is GiftIdea => !!g) : undefined;
  const pastGifts = Array.isArray(raw.pastGifts) ? raw.pastGifts.map(parsePastGift).filter((g): g is PastGift => !!g) : undefined;
  const celebration = parseCelebration(raw.celebration);
  return {
    id: raw.id,
    name,
    month,
    day,
    year,
    ...(memberId ? { memberId } : {}),
    ...(petId ? { petId } : {}),
    ...(kind ? { kind } : {}),
    group,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined,
    gifts: gifts && gifts.length ? gifts : undefined,
    pastGifts: pastGifts && pastGifts.length ? pastGifts : undefined,
    celebration,
    ...(raw.demo === true ? { demo: true as const } : {}),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

function parseList(raw: unknown): Birthday[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(parseBirthday).filter((b): b is Birthday => !!b);
}

export const birthdays = persisted<Birthday[]>(KEY, parseList);

let requestedBirthday: { id: string; year?: number } | undefined;

export function requestBirthday(id: string, year?: number) {
  requestedBirthday = { id, year };
}

export function pendingBirthdayRequest() {
  return requestedBirthday;
}

export function clearBirthdayRequest() {
  requestedBirthday = undefined;
}

export function upcomingCelebration(b: Birthday, today: Date) {
  return b.celebration && b.celebration.date >= dayKey(today) ? b.celebration : undefined;
}

export function newBirthday(date = new Date()): Birthday {
  return {
    id: uid(),
    name: '',
    month: date.getMonth() + 1,
    day: date.getDate(),
    group: 'family',
    createdAt: Date.now(),
  };
}

export function upsertBirthday(b: Birthday): void {
  birthdays.set((cur) => (cur.some((x) => x.id === b.id) ? cur.map((x) => (x.id === b.id ? b : x)) : [...cur, b]));
}

export function removeBirthday(id: string): void {
  birthdays.set((cur) => cur.filter((x) => x.id !== id));
}

export function clearBirthdays(): void {
  birthdays.set([]);
}

/** Clears the member link when a family member is removed while keeping the birthday entry intact. */
export function pruneBirthdaysMember(memberId: string): void {
  birthdays.set((cur) =>
    cur.some((b) => b.memberId === memberId)
      ? cur.map((b) => {
          if (b.memberId !== memberId) return b;
          const { memberId: _drop, ...rest } = b;
          void _drop;
          return rest;
        })
      : cur,
  );
}

export function addGiftIdea(birthdayId: string, title: string, price?: string, note?: string): void {
  const clean = title.trim();
  if (!clean) return;
  birthdays.set((cur) =>
    cur.map((b) =>
      b.id === birthdayId
        ? {
            ...b,
            gifts: [
              ...(b.gifts ?? []),
              {
                id: uid(),
                title: clean,
                price: price?.trim() || undefined,
                note: note?.trim() || undefined,
                status: 'idea' as const,
              },
            ],
          }
        : b,
    ),
  );
}

export function cycleGiftStatus(birthdayId: string, giftId: string): void {
  birthdays.set((cur) =>
    cur.map((b) => {
      if (b.id !== birthdayId || !b.gifts) return b;
      return {
        ...b,
        gifts: b.gifts.map((g) => {
          if (g.id !== giftId) return g;
          const next = GIFT_STATUSES[(GIFT_STATUSES.indexOf(g.status) + 1) % GIFT_STATUSES.length];
          return { ...g, status: next };
        }),
      };
    }),
  );
}

export function removeGiftIdea(birthdayId: string, giftId: string): void {
  birthdays.set((cur) =>
    cur.map((b) => {
      if (b.id !== birthdayId || !b.gifts) return b;
      const next = b.gifts.filter((g) => g.id !== giftId);
      return { ...b, gifts: next.length ? next : undefined };
    }),
  );
}

export function archiveGiftIdea(birthdayId: string, giftId: string, year = new Date().getFullYear()): void {
  birthdays.set((cur) =>
    cur.map((b) => {
      if (b.id !== birthdayId || !b.gifts) return b;
      const target = b.gifts.find((g) => g.id === giftId);
      if (!target) return b;
      const nextGifts = b.gifts.filter((g) => g.id !== giftId);
      const nextPast = [{ year, title: target.title }, ...(b.pastGifts ?? [])];
      return { ...b, gifts: nextGifts.length ? nextGifts : undefined, pastGifts: nextPast };
    }),
  );
}

/** Notes afterwards what someone was given in a past year. */
export function addPastGift(birthdayId: string, year: number, title: string): void {
  const clean = title.trim();
  if (!clean) return;
  birthdays.set((cur) => cur.map((b) => (b.id === birthdayId ? { ...b, pastGifts: [{ year, title: clean }, ...(b.pastGifts ?? [])] } : b)));
}

/**
 * How openly gift plans may be shown: never on the own device of the person concerned, only behind a deliberate tap on
 * a shared device while that person lives here, openly otherwise.
 */
export function giftAccess(b: Birthday, deviceMemberId: string | null | undefined): 'hidden' | 'covered' | 'open' {
  if (!b.memberId) return 'open';
  if (!deviceMemberId) return 'covered';
  return b.memberId === deviceMemberId ? 'hidden' : 'open';
}

/** Undo only the affected gift, preserving newer edits to other gifts and birthday fields. */
export function changeGiftWithUndo(birthday: Birthday, giftId: string, archiveYear?: number) {
  const index = birthday.gifts?.findIndex((g) => g.id === giftId) ?? -1;
  const gift = birthday.gifts?.[index];
  if (!gift || !birthdays.get().includes(birthday)) return;
  if (archiveYear !== undefined) archiveGiftIdea(birthday.id, giftId, archiveYear);
  else removeGiftIdea(birthday.id, giftId);
  const archived = archiveYear === undefined ? undefined : birthdays.get().find((b) => b.id === birthday.id)?.pastGifts?.[0];
  return () => {
    const current = birthdays.get().find((b) => b.id === birthday.id);
    if (!current || current.gifts?.some((g) => g.id === giftId) || (archived && !current.pastGifts?.includes(archived))) return false;
    const gifts = [...(current.gifts ?? [])];
    gifts.splice(index, 0, gift);
    const pastGifts = current.pastGifts?.filter((g) => g !== archived);
    upsertBirthday({ ...current, gifts, pastGifts: pastGifts?.length ? pastGifts : undefined });
    return true;
  };
}

export const BIRTHDAY_FEATURES = ['upcoming', 'year'] as const;
export type BirthdayFeatureId = (typeof BIRTHDAY_FEATURES)[number];
export const BIRTHDAY_VIEWS = BIRTHDAY_FEATURES;
export type BirthdayView = BirthdayFeatureId;

/** Basic features that are always active and can never be disabled. */
export const BASIC_BIRTHDAY_FEATURES: readonly BirthdayFeatureId[] = ['upcoming'];

export function isBasicBirthdayFeature(id: BirthdayFeatureId): boolean {
  return BASIC_BIRTHDAY_FEATURES.includes(id);
}

export interface BirthdaySettings {
  showInCalendar: boolean;
  /** Days before a birthday to fire a heads-up notification (0 = day-of only; defaults to 7) */
  leadDays?: number;
  /** Ordered list of birthday features; the first enabled feature becomes the start view. */
  featureOrder: BirthdayFeatureId[];
  /** Per-feature enabled toggles. Basic features (`upcoming`) are always forced `true`. */
  enabledFeatures: Record<BirthdayFeatureId, boolean>;
}

export const DEFAULT_BIRTHDAY_ENABLED_FEATURES: Record<BirthdayFeatureId, boolean> = {
  upcoming: true,
  year: true,
};

export const DEFAULT_BIRTHDAY_SETTINGS: BirthdaySettings = {
  showInCalendar: true,
  featureOrder: [...BIRTHDAY_FEATURES],
  enabledFeatures: { ...DEFAULT_BIRTHDAY_ENABLED_FEATURES },
};

const normalizeBirthdayFeatureId = (raw: unknown): BirthdayFeatureId | null => {
  if (raw === 'upcoming') return 'upcoming';
  if (raw === 'year' || raw === 'months') return 'year';
  return null;
};

function normalizeBirthdayOrder(raw: unknown, legacyDefaultView?: unknown): BirthdayFeatureId[] {
  const seen = new Set<BirthdayFeatureId>();
  const out: BirthdayFeatureId[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const id = normalizeBirthdayFeatureId(item);
      if (id && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  } else if (legacyDefaultView === 'months' || legacyDefaultView === 'year') {
    seen.add('year');
    out.push('year');
  }
  for (const id of BIRTHDAY_FEATURES) {
    if (!seen.has(id)) out.push(id);
  }
  return out;
}

function normalizeBirthdayEnabled(raw: unknown): Record<BirthdayFeatureId, boolean> {
  return normalizeFeatureEnabled(raw, BIRTHDAY_FEATURES, DEFAULT_BIRTHDAY_ENABLED_FEATURES, isBasicBirthdayFeature);
}

export function parseBirthdaySettings(raw: unknown): BirthdaySettings {
  const obj = isRecord(raw) ? raw : {};
  const leadDays =
    typeof obj.leadDays === 'number' && Number.isFinite(obj.leadDays) ? Math.max(0, Math.min(30, Math.round(obj.leadDays))) : undefined;
  return {
    showInCalendar: typeof obj.showInCalendar === 'boolean' ? obj.showInCalendar : true,
    ...(leadDays !== undefined ? { leadDays } : {}),
    featureOrder: normalizeBirthdayOrder(obj.featureOrder, obj.defaultView),
    enabledFeatures: normalizeBirthdayEnabled(obj.enabledFeatures),
  };
}

export const birthdaySettingsStore = persisted<BirthdaySettings>('fc.birthdays.settings', parseBirthdaySettings);

export function isBirthdayFeatureEnabled(settings: BirthdaySettings, id: BirthdayFeatureId): boolean {
  return isBasicBirthdayFeature(id) || settings.enabledFeatures[id] === true;
}

export function visibleBirthdayFeatures(settings: BirthdaySettings): BirthdayFeatureId[] {
  const list = settings.featureOrder.filter((id) => isBirthdayFeatureEnabled(settings, id));
  return list.length > 0 ? list : ['upcoming'];
}

export function defaultBirthdayFeature(settings: BirthdaySettings): BirthdayFeatureId {
  return visibleBirthdayFeatures(settings)[0];
}

export function setBirthdayFeatureEnabled(id: BirthdayFeatureId, enabled: boolean): void {
  if (isBasicBirthdayFeature(id)) return;
  birthdaySettingsStore.set((cur) => ({
    ...cur,
    enabledFeatures: {
      ...cur.enabledFeatures,
      [id]: enabled,
    },
  }));
}

export function moveBirthdayFeatureInOrder(id: BirthdayFeatureId, by: -1 | 1): void {
  birthdaySettingsStore.set((cur) => {
    const next = reorderFeatureBy(normalizeBirthdayOrder(cur.featureOrder), id, by);
    return next ? { ...cur, featureOrder: next } : cur;
  });
}

export function moveBirthdayFeatureToIndex(id: BirthdayFeatureId, toIndex: number): void {
  birthdaySettingsStore.set((cur) => {
    const next = reorderFeatureToIndex(normalizeBirthdayOrder(cur.featureOrder), id, toIndex);
    return next ? { ...cur, featureOrder: next } : cur;
  });
}

export function useBirthdaySettings() {
  const settings = usePersisted(birthdaySettingsStore);
  const update = (patch: Partial<BirthdaySettings>) =>
    birthdaySettingsStore.set((cur) =>
      parseBirthdaySettings({
        ...cur,
        ...patch,
        enabledFeatures: patch.enabledFeatures ? { ...cur.enabledFeatures, ...patch.enabledFeatures } : cur.enabledFeatures,
      }),
    );
  return {
    settings,
    update,
    setFeatureEnabled: setBirthdayFeatureEnabled,
    moveFeatureInOrder: moveBirthdayFeatureInOrder,
    moveFeatureToIndex: moveBirthdayFeatureToIndex,
  };
}

export function useBirthdays() {
  return {
    birthdays: usePersisted(birthdays),
    upsert: upsertBirthday,
    remove: removeBirthday,
    clear: clearBirthdays,
    addGift: addGiftIdea,
    cycleGift: cycleGiftStatus,
    removeGift: removeGiftIdea,
    archiveGift: archiveGiftIdea,
  };
}

export interface UpcomingBirthday {
  birthday: Birthday;
  date: Date;
  daysUntil: number;
  age?: number;
  isToday: boolean;
  isMilestone: boolean;
}

function birthdayDateInYear(b: Birthday, year: number): Date {
  const lastDay = new Date(year, b.month, 0).getDate();
  return new Date(year, b.month - 1, Math.min(b.day, lastDay));
}

/** The selected year may be in the past; without a year always use the next occurrence. */
export function nextBirthdayInfo(b: Birthday, now = new Date(), year?: number): UpcomingBirthday {
  const today = startOfDay(now);
  let targetYear = year ?? today.getFullYear();
  let date = birthdayDateInYear(b, targetYear);
  if (year === undefined && date < today) {
    targetYear += 1;
    date = birthdayDateInYear(b, targetYear);
  }
  const daysUntil = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  const age = b.year !== undefined && targetYear - b.year > 0 ? targetYear - b.year : undefined;
  const isMilestone = age !== undefined && (age === 18 || (age >= 10 && age % 10 === 0));
  return { birthday: b, date, daysUntil, age, isToday: daysUntil === 0, isMilestone };
}

export interface LifeYear {
  age?: number;
  year?: number;
  gifts: string[];
}

/** Every birthday from the first to the next one. Without a birth year there is only the next one, never a wrong age. */
export function lifeYears(b: Birthday, now = new Date()): LifeYear[] {
  const { age } = nextBirthdayInfo(b, now);
  if (age === undefined || age > 120) return [{ gifts: [] }];
  return Array.from({ length: age }, (_, i) => {
    const year = b.year! + i + 1;
    // The last one is still ahead: what is already put away for it stays a secret.
    const gifts = i === age - 1 ? [] : (b.pastGifts ?? []).filter((g) => g.year === year).map((g) => g.title);
    return { age: i + 1, year, gifts };
  });
}

/** For how long after a birthday the app asks what there was. */
const MEMORY_DAYS = 7;

/** The latest birthday of the past days with a gift worth remembering that nobody has noted yet. */
export function missingMemory(items: readonly Birthday[], now = new Date()): { birthday: Birthday; age: number } | undefined {
  const today = startOfDay(now);
  return items
    .flatMap((birthday) => {
      if (birthday.year === undefined || (!birthday.memberId && !birthday.gifts?.length)) return [];
      const next = nextBirthdayInfo(birthday, now);
      if (next.isToday || next.age === undefined || next.age < 2) return [];
      const year = next.date.getFullYear() - 1;
      const ago = Math.round((today.getTime() - birthdayDateInYear(birthday, year).getTime()) / 86_400_000);
      if (ago > MEMORY_DAYS || birthday.pastGifts?.some((g) => g.year === year)) return [];
      return [{ birthday, age: next.age - 1, ago }];
    })
    .sort((a, b) => a.ago - b.ago)
    .at(0);
}

/** Sorts birthdays by soonest upcoming occurrence (tie-break: alphabetical name). */
export function sortBirthdaysUpcoming(items: Birthday[], now = new Date()): UpcomingBirthday[] {
  return items
    .map((b) => nextBirthdayInfo(b, now))
    .sort((a, b) => a.daysUntil - b.daysUntil || a.birthday.name.localeCompare(b.birthday.name));
}

export interface UpcomingMonthGroup {
  key: string;
  year: number;
  /** 0..11 */
  monthIndex: number;
  items: UpcomingBirthday[];
}

/**
 * Groups already-sorted upcoming birthdays chronologically across the next 12 months
 * (preserving order from the current month rolling forward through the next year).
 */
export function groupUpcomingByMonth(sorted: readonly UpcomingBirthday[]): UpcomingMonthGroup[] {
  const out: UpcomingMonthGroup[] = [];
  const byKey = new Map<string, UpcomingMonthGroup>();
  for (const item of sorted) {
    const year = item.date.getFullYear();
    const monthIndex = item.date.getMonth();
    const key = `${year}-${monthIndex}`;
    let group = byKey.get(key);
    if (!group) {
      group = { key, year, monthIndex, items: [] };
      byKey.set(key, group);
      out.push(group);
    }
    group.items.push(item);
  }
  return out;
}

export interface YearDayBirthday {
  birthday: Birthday;
  age?: number;
}

/** Maps `YYYY-M-D` (1-based month & day, clamped for Feb 29 in non-leap years) to birthdays occurring on that day in `year`. */
export function birthdaysInYearByDay(items: readonly Birthday[], year: number): Map<string, YearDayBirthday[]> {
  const map = new Map<string, YearDayBirthday[]>();
  for (const b of items) {
    const d = birthdayDateInYear(b, year);
    const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    const age = b.year !== undefined && year - b.year > 0 ? year - b.year : undefined;
    const entry: YearDayBirthday = { birthday: b, age };
    const list = map.get(key);
    if (list) list.push(entry);
    else map.set(key, [entry]);
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.birthday.name.localeCompare(b.birthday.name));
  }
  return map;
}

/** Expands birthdays and enabled celebrations into CalEvents overlapping `range`. */
export function expandBirthdays(items: Birthday[], range: DateRange): CalEvent[] {
  if (items.length === 0) return [];
  const out: CalEvent[] = [];
  const calName = t('calendar.birthdays.sourceName');
  const startYear = range.start.getFullYear() - 1;
  const endYear = range.end.getFullYear();

  for (const b of items) {
    for (let y = startYear; y <= endYear; y++) {
      const start = birthdayDateInYear(b, y);
      const end = addDays(start, 1);
      if (end <= range.start || start >= range.end) continue;
      const age = b.year !== undefined && y - b.year > 0 ? y - b.year : undefined;
      out.push({
        key: `bday:${b.id}|${y}`,
        birthdayId: b.id,
        birthdayAge: age,
        sourceModuleId: 'birthdays',
        title:
          age !== undefined
            ? t('calendar.birthdays.eventTitleAge', { name: b.name, age })
            : t('calendar.birthdays.eventTitle', { name: b.name }),
        start,
        end,
        allDay: true,
        notes: b.notes,
        calendarName: calName,
        memberIds: [],
      });
    }

    const cel = b.celebration;
    if (cel && cel.showInCalendar) {
      const [cy, cm, cd] = cel.date.split('-').map(Number);
      let start: Date;
      let end: Date;
      let allDay = true;
      if (cel.startTime) {
        const [sh, sm] = cel.startTime.split(':').map(Number);
        start = new Date(cy, cm - 1, cd, sh, sm);
        if (cel.endTime) {
          const [eh, em] = cel.endTime.split(':').map(Number);
          end = new Date(cy, cm - 1, cd, eh, em);
        } else {
          end = new Date(start.getTime() + 120 * 60_000);
        }
        allDay = false;
      } else {
        start = new Date(cy, cm - 1, cd);
        end = addDays(start, 1);
      }
      if (end > range.start && start < range.end) {
        out.push({
          key: `bday-party:${b.id}|${cel.date}`,
          birthdayCelebration: true,
          birthdayId: b.id,
          sourceModuleId: 'birthdays',
          title: t('birthdays.celebrationEventTitle', { name: b.name }),
          start,
          end,
          allDay,
          location: cel.location,
          notes: cel.note,
          calendarName: calName,
          memberIds: [],
        });
      }
    }
  }
  return out;
}

// Register Birthdays as a standardized, self-contained Mini-App Calendar Event Provider
registerCalendarProvider({
  moduleId: 'birthdays',
  subscribe: (fn) => {
    const u1 = birthdays.subscribe(fn);
    const u2 = birthdaySettingsStore.subscribe(fn);
    return () => {
      u1();
      u2();
    };
  },
  getSnapshot: () => (birthdaySettingsStore.get().showInCalendar ? birthdays.get() : null),
  expand: (range) => (birthdaySettingsStore.get().showInCalendar ? expandBirthdays(birthdays.get(), range) : []),
});

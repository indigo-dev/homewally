import type { CalEvent, DateRange } from '../types';
import { addDays, startOfDay } from './dates';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { t } from '../i18n';

const KEY = 'fc.birthdays';

export const BIRTHDAY_GROUPS = ['family', 'friends', 'school', 'work', 'misc'] as const;
export type BirthdayGroup = (typeof BIRTHDAY_GROUPS)[number];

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

export const BIRTHDAY_VIEWS = ['upcoming', 'months'] as const;
export type BirthdayView = (typeof BIRTHDAY_VIEWS)[number];

export interface BirthdaySettings {
  showInCalendar: boolean;
  defaultView: BirthdayView;
}

function parseBirthdaySettings(raw: unknown): BirthdaySettings {
  const obj = isRecord(raw) ? raw : {};
  const defaultView = BIRTHDAY_VIEWS.includes(obj.defaultView as BirthdayView) ? (obj.defaultView as BirthdayView) : 'upcoming';
  return {
    showInCalendar: typeof obj.showInCalendar === 'boolean' ? obj.showInCalendar : true,
    defaultView,
  };
}

export const birthdaySettingsStore = persisted<BirthdaySettings>('fc.birthdays.settings', parseBirthdaySettings);

export function useBirthdaySettings() {
  const settings = usePersisted(birthdaySettingsStore);
  const update = (patch: Partial<BirthdaySettings>) => birthdaySettingsStore.set((cur) => ({ ...cur, ...patch }));
  return { settings, update };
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

/** Computes the next occurrence, countdown in days, upcoming age, and milestone flag for a birthday. */
export function nextBirthdayInfo(b: Birthday, now = new Date()): UpcomingBirthday {
  const today = startOfDay(now);
  let targetYear = today.getFullYear();
  let date = birthdayDateInYear(b, targetYear);
  if (date < today) {
    targetYear += 1;
    date = birthdayDateInYear(b, targetYear);
  }
  const daysUntil = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  const age = b.year !== undefined && targetYear - b.year > 0 ? targetYear - b.year : undefined;
  const isMilestone = age !== undefined && (age === 18 || (age >= 10 && age % 10 === 0));
  return { birthday: b, date, daysUntil, age, isToday: daysUntil === 0, isMilestone };
}

/** Sorts birthdays by soonest upcoming occurrence (tie-break: alphabetical name). */
export function sortBirthdaysUpcoming(items: Birthday[], now = new Date()): UpcomingBirthday[] {
  return items
    .map((b) => nextBirthdayInfo(b, now))
    .sort((a, b) => a.daysUntil - b.daysUntil || a.birthday.name.localeCompare(b.birthday.name));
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

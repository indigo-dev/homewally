import { addHealthMonths, bookedCareIds, healthDaysUntil, isHealthFeatureEnabled } from './health';
import type { DoctorSpecialty, HealthAppointment, HealthCheckup, HealthSettings, HealthState, HealthVaccine } from './health';
import { dayKey } from './dates';

/** Where something belongs on the figure. It only helps to find it and says nothing about health. */
export type CarePlace = 'eye' | 'ear' | 'mouth' | 'arm' | 'chest' | 'joint' | 'skin';

const PLACE: Partial<Record<DoctorSpecialty, CarePlace>> = {
  dentist: 'mouth',
  eye: 'eye',
  ent: 'ear',
  gp: 'chest',
  pediatric: 'chest',
  skin: 'skin',
  ortho: 'joint',
};

/** How early a step is offered: a practice needs to be called some weeks ahead. */
export const CHECKUP_LEAD_DAYS = 45;
export const VACCINE_LEAD_DAYS = 90;

/** `due` = make an appointment, `booked` = it is made, `calm` = nothing to do. */
export type CareStep = 'due' | 'booked' | 'calm';

export interface CareItem {
  id: string;
  memberId: string;
  title: string;
  icon: DoctorSpecialty | 'vaccine';
  /** nothing on the figure for private specialties */
  place?: CarePlace;
  shared: boolean;
  step: CareStep;
  /** when it was done the last time */
  last?: { date: string; year: boolean };
  /** when it is due again */
  next?: string;
  days: number;
  appointment?: HealthAppointment;
  checkup?: HealthCheckup;
  vaccine?: HealthVaccine;
}

const STEP_ORDER: Record<CareStep, number> = { booked: 0, due: 0, calm: 1 };

/**
 * Everything one or several people have to take care of, most urgent first. A checkup or vaccine and its appointment are
 * one item. With `until` it also counts as due what falls before that day, for a look ahead before a journey.
 */
export function careItems(state: HealthState, settings: HealthSettings, today: Date, until?: string): CareItem[] {
  const open = isHealthFeatureEnabled(settings, 'appointments') ? state.appointments.filter((a) => !a.done) : [];
  const booked = bookedCareIds({ ...state, appointments: open });
  const appointmentOf = (id: string, memberId: string) =>
    booked.has(id)
      ? open
          .filter((a) => a.memberId === memberId && a.careIds?.includes(id))
          .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''))[0]
      : undefined;
  const step = (days: number, lead: number, next: string, appointment?: HealthAppointment): CareStep =>
    appointment ? 'booked' : days <= lead || (until !== undefined && next <= until) ? 'due' : 'calm';
  // A private appointment keeps the whole item private.
  const isOpen = (x: { shared?: boolean }, a?: HealthAppointment) => x.shared === true && (!a || a.shared === true);
  const out: CareItem[] = [];
  const linked = new Set<string>();

  if (isHealthFeatureEnabled(settings, 'appointments')) {
    for (const c of state.checkups) {
      const appointment = appointmentOf(c.id, c.memberId);
      if (appointment) linked.add(appointment.id);
      const last = c.visits?.at(-1);
      const days = healthDaysUntil(c.dueDate, today);
      out.push({
        id: c.id,
        memberId: c.memberId,
        title: c.title,
        icon: c.specialty,
        place: PLACE[c.specialty],
        shared: isOpen(c, appointment),
        step: step(days, CHECKUP_LEAD_DAYS, c.dueDate, appointment),
        ...(last ? { last: { date: last.date, year: last.precision === 'year' } } : {}),
        next: c.dueDate,
        days: appointment ? healthDaysUntil(appointment.date, today) : days,
        appointment,
        checkup: c,
      });
    }
  }
  if (isHealthFeatureEnabled(settings, 'vaccines')) {
    for (const v of state.vaccines) {
      const appointment = appointmentOf(v.id, v.memberId);
      if (appointment) linked.add(appointment.id);
      const days = v.validUntil ? healthDaysUntil(v.validUntil, today) : Infinity;
      out.push({
        id: v.id,
        memberId: v.memberId,
        title: v.name,
        icon: 'vaccine',
        place: 'arm',
        shared: isOpen(v, appointment),
        step: step(days, VACCINE_LEAD_DAYS, v.validUntil ?? '9999', appointment),
        last: { date: v.lastDate, year: v.datePrecision === 'year' },
        next: v.validUntil,
        days: appointment ? healthDaysUntil(appointment.date, today) : days,
        appointment,
        vaccine: v,
      });
    }
  }
  for (const a of open) {
    if (linked.has(a.id)) continue;
    out.push({
      id: a.id,
      memberId: a.memberId,
      title: a.title,
      icon: a.specialty,
      place: PLACE[a.specialty],
      shared: a.shared === true,
      step: 'booked',
      days: healthDaysUntil(a.date, today),
      appointment: a,
    });
  }
  return out.sort((a, b) => STEP_ORDER[a.step] - STEP_ORDER[b.step] || a.days - b.days || a.title.localeCompare(b.title));
}

export interface FamilyCareRow {
  key: string;
  memberId: string;
  /** missing for private things: they are announced once per person, without number, time or reason */
  item?: CareItem;
}

/** What the page before any record may say. */
export function familyCare(items: readonly CareItem[]): FamilyCareRow[] {
  const rows: FamilyCareRow[] = [];
  const hidden = new Set<string>();
  const seen = new Set<string>();
  for (const item of items) {
    if (item.step === 'calm') continue;
    if (!item.shared) {
      hidden.add(item.memberId);
      continue;
    }
    // One visit for two checkups is one row.
    const key = item.appointment?.id ?? item.id;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ key, memberId: item.memberId, item });
  }
  return [...rows, ...[...hidden].map((memberId) => ({ key: `private:${memberId}`, memberId }))];
}

/** Everyday entries made before there was a choice, or never decided. */
export function undecidedIds(items: readonly CareItem[], everyday: (item: CareItem) => boolean): Set<string> {
  const ids = items
    .filter((i) => everyday(i) && (i.checkup ?? i.vaccine ?? i.appointment)?.shared === undefined)
    .flatMap((i) => [i.id, ...(i.appointment && i.appointment.shared === undefined ? [i.appointment.id] : [])]);
  return new Set(ids);
}

/** The next date after a visit on `date`. */
export const nextAfter = (item: CareItem, date: Date): string | undefined => {
  const months = item.checkup?.intervalMonths ?? (item.vaccine?.boosterYears ?? 0) * 12;
  return months ? dayKey(addHealthMonths(date, months)) : undefined;
};

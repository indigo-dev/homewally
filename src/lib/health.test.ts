import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import {
  boostHealthVaccine,
  buildDemoHealth,
  completeHealthCheckup,
  expandHealthEvents,
  healthSettingsStore,
  healthStore,
  parseHealthSettings,
  parseHealthState,
  pruneHealthMember,
  toggleHealthAppointmentDone,
  upsertHealthAllergy,
  upsertHealthAppointment,
  upsertHealthCheckup,
  upsertHealthCondition,
  upsertHealthProfile,
  upsertHealthVaccine,
  vaccineStatus,
  visibleHealthFeatures,
} from './health';

const TODAY = new Date(2026, 10, 23); // 2026-11-23

beforeEach(() => {
  vi.stubGlobal('localStorage', fakeStorage());
  healthStore.restore({ profiles: {}, vaccines: [], allergies: [], conditions: [], checkups: [], appointments: [] });
  healthSettingsStore.restore(parseHealthSettings({}));
});

describe('Health Wapp library (src/lib/health.ts)', () => {
  it('parses health state and modular settings defensively', () => {
    const st = parseHealthState({
      profiles: { m1: { bloodType: 'A+', gpName: 'Dr. Schneider', organDonor: 'yes' } },
      vaccines: [{ id: 'v1', memberId: 'm1', name: 'Tetanus', lastDate: '2020-05-01', validUntil: '2030-05-01', boosterYears: 10 }],
      allergies: [{ id: 'al1', memberId: 'm1', name: 'Birkenpollen', kind: 'allergy', severity: 'moderate' }],
      conditions: [{ id: 'co1', memberId: 'm1', name: 'Asthma', sinceYear: '2018' }],
      checkups: [{ id: 'ch1', memberId: 'm1', title: 'Zahnvorsorge', specialty: 'dentist', dueDate: '2026-12-05', intervalMonths: 6 }],
      appointments: [{ id: 'ap1', memberId: 'm2', title: 'U9', specialty: 'pediatric', date: '2026-12-10', time: '09:30' }],
    });
    expect(st.profiles.m1.bloodType).toBe('A+');
    expect(st.vaccines).toHaveLength(1);
    expect(st.allergies).toHaveLength(1);
    expect(st.conditions).toHaveLength(1);
    expect(st.checkups).toHaveLength(1);
    expect(st.appointments).toHaveLength(1);

    const cfg = parseHealthSettings({
      showInCalendar: false,
      featureOrder: ['appointments', 'vaccines', 'overview'],
      enabledFeatures: { overview: false, vaccines: false, appointments: true },
    });
    // Basic feature 'overview' always stays enabled
    expect(cfg.enabledFeatures.overview).toBe(true);
    expect(cfg.enabledFeatures.vaccines).toBe(false);
    expect(visibleHealthFeatures(cfg)).toEqual(['appointments', 'overview']);
  });

  it('tracks vaccine expiry status and logs boosters accurately', () => {
    const expired = upsertHealthVaccine({
      memberId: 'm1',
      name: 'FSME',
      lastDate: '2021-10-01',
      validUntil: '2026-10-01',
      boosterYears: 5,
    });
    const expiring = upsertHealthVaccine({
      memberId: 'm1',
      name: 'Tetanus',
      lastDate: '2017-01-10',
      validUntil: '2027-01-10',
      boosterYears: 10,
    });
    const permanent = upsertHealthVaccine({
      memberId: 'm2',
      name: 'MMR',
      lastDate: '2020-04-01',
    });

    expect(vaccineStatus(expired, TODAY).status).toBe('expired');
    expect(vaccineStatus(expiring, TODAY).status).toBe('soon');
    expect(vaccineStatus(permanent, TODAY).status).toBe('unscheduled');

    boostHealthVaccine(expired.id, TODAY);
    const boosted = healthStore.get().vaccines.find((v) => v.id === expired.id)!;
    expect(boosted.lastDate).toBe('2026-11-23');
    expect(boosted.validUntil).toBe('2031-11-23');
    expect(vaccineStatus(boosted, TODAY).status).toBe('valid');
  });

  it('does not infer a booster interval from a single reminder date', () => {
    const v = upsertHealthVaccine({ memberId: 'm1', name: 'A', lastDate: '2021-01-01', validUntil: '2026-12-01' });
    boostHealthVaccine(v.id, TODAY);
    expect(healthStore.get().vaccines[0].validUntil).toBeUndefined();
  });

  it('clamps a three-month follow-up to the end of February', () => {
    const c = upsertHealthCheckup({ memberId: 'm1', title: 'A', specialty: 'gp', dueDate: '2026-11-30', intervalMonths: 3 });
    completeHealthCheckup(c.id, new Date(2026, 10, 30));
    expect(healthStore.get().checkups[0].dueDate).toBe('2027-02-28');
  });

  it('advances checkups on completion, toggles appointments, and prunes removed members', () => {
    upsertHealthProfile({ memberId: 'm1', bloodType: '0-', insurance: 'TK' });
    upsertHealthAllergy({ memberId: 'm1', name: 'Laktose', kind: 'intolerance', severity: 'mild' });
    upsertHealthCondition({ memberId: 'm1', name: 'Heuschnupfen', sinceYear: '2015' });
    const chk = upsertHealthCheckup({
      memberId: 'm1',
      title: 'Zahnvorsorge',
      specialty: 'dentist',
      dueDate: '2026-11-20',
      intervalMonths: 6,
    });
    const apt = upsertHealthAppointment({
      memberId: 'm1',
      title: 'Blutbild',
      specialty: 'gp',
      date: '2026-12-01',
      time: '08:30',
    });

    completeHealthCheckup(chk.id, TODAY);
    expect(healthStore.get().checkups[0].dueDate).toBe('2027-05-23');

    toggleHealthAppointmentDone(apt.id);
    expect(healthStore.get().appointments[0].done).toBe(true);

    pruneHealthMember('m1');
    expect(healthStore.get().profiles.m1).toBeUndefined();
    expect(healthStore.get().allergies).toEqual([]);
    expect(healthStore.get().conditions).toEqual([]);
    expect(healthStore.get().checkups).toEqual([]);
    expect(healthStore.get().appointments).toEqual([]);
  });

  it('expands upcoming appointments, checkups, and due vaccines into calendar events', () => {
    const demo = buildDemoHealth(['m1', 'm2'], 'de', TODAY);
    const range = { start: new Date(2026, 10, 1), end: new Date(2027, 2, 1) };
    const participants = new Set(['m1', 'm2']);
    const settings = parseHealthSettings({ showInCalendar: true });
    const events = expandHealthEvents(demo, settings, range, participants);
    expect(events.length).toBeGreaterThan(0);
    expect(events.some((e) => e.key.startsWith('health:apt:'))).toBe(true);
    expect(events.some((e) => e.key.startsWith('health:chk:'))).toBe(true);
    for (const event of events) {
      expect(event.memberIds).toEqual([]);
      expect(event.notes).toBeUndefined();
      expect(event.location).toBeUndefined();
      expect(event.title).toBe(events[0].title);
    }
    expect(expandHealthEvents(demo, settings, range, new Set(['removed']))).toEqual([]);
    expect(expandHealthEvents(demo, parseHealthSettings({ showInCalendar: false }), range, participants)).toEqual([]);
    const vaccinesOnly = parseHealthSettings({ enabledFeatures: { appointments: false } });
    expect(expandHealthEvents(demo, vaccinesOnly, range, participants)).toEqual(events.filter((e) => e.key.startsWith('health:vac:')));
    expect(
      expandHealthEvents(demo, parseHealthSettings({ enabledFeatures: { vaccines: false, appointments: false } }), range, participants),
    ).toEqual([]);
  });
});

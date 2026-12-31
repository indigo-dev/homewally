import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import { applyBackup, buildBackup, parseBackup, protectedEntries } from './backup';
import { configStore } from './config';
import { createDomainStoreAdapters } from './familyDomainBridge';
import {
  boostHealthVaccine,
  buildDemoHealth,
  completeHealthCheckup,
  expandHealthEvents,
  healthStore,
  parseHealthSettings,
  parseHealthState,
  pruneHealthMember,
  setHealthShared,
  startsShared,
  toggleHealthAppointmentDone,
  upsertHealthAppointment,
  upsertHealthCheckup,
  upsertHealthVaccine,
  vaccineStartsShared,
} from './health';
import { careItems, familyCare, undecidedIds } from './healthCare';
import { HEALTH_PIN_RESET_MS, healthPins, healthPinStore } from './healthPin';
import '../modules/registerDayProviders';
import { getDayTaskProviders } from '../modules/dayProviders';

const TODAY = new Date(2026, 11, 31);
const settings = parseHealthSettings({});
const checkup = (id: string) => healthStore.get().checkups.find((c) => c.id === id)!;
const vaccine = (id: string) => healthStore.get().vaccines.find((v) => v.id === id)!;
const teeth = (patch = {}) =>
  upsertHealthCheckup({ memberId: 'a', title: 'Zähne', specialty: 'dentist', dueDate: '2027-01-10', intervalMonths: 6, ...patch });

beforeEach(() => {
  vi.stubGlobal('localStorage', fakeStorage());
  healthStore.restore({});
  healthPinStore.restore({});
});

describe('history and steps', () => {
  it('keeps earlier doses, also with the year only, and takes exactly one dose back', () => {
    const v = upsertHealthVaccine({
      memberId: 'a',
      name: 'FSME',
      lastDate: '2021-01-01',
      datePrecision: 'year',
      validUntil: '2026-01-01',
      boosterYears: 5,
    });
    const undo = boostHealthVaccine(v.id, TODAY);
    expect(vaccine(v.id)).toMatchObject({
      lastDate: '2026-12-31',
      validUntil: '2031-12-31',
      history: [{ date: '2021-01-01', precision: 'year', until: '2026-01-01' }],
    });
    expect(vaccine(v.id).datePrecision).toBeUndefined();
    boostHealthVaccine(v.id, new Date(2016, 0, 1), 'year');
    expect(vaccine(v.id).lastDate).toBe('2026-12-31');
    expect(vaccine(v.id).history?.map((d) => d.date)).toEqual(['2016-01-01', '2021-01-01']);
    undo();
    expect(vaccine(v.id)).toMatchObject({ lastDate: '2021-01-01', datePrecision: 'year', validUntil: '2026-01-01' });
    expect(vaccine(v.id).history?.map((d) => d.date)).toEqual(['2016-01-01']);
  });

  it('does not lose the history when an entry is edited', () => {
    const v = upsertHealthVaccine({ memberId: 'a', name: 'FSME', lastDate: '2021-01-01' });
    boostHealthVaccine(v.id, TODAY);
    upsertHealthVaccine({ id: v.id, createdAt: v.createdAt, memberId: 'a', name: 'FSME neu', lastDate: '2026-12-30' });
    expect(vaccine(v.id).history).toHaveLength(1);
    const c = teeth();
    completeHealthCheckup(c.id, TODAY);
    upsertHealthCheckup({
      id: c.id,
      createdAt: c.createdAt,
      memberId: 'a',
      title: 'Zahn',
      specialty: 'dentist',
      dueDate: '2027-08-01',
      intervalMonths: 6,
    });
    expect(checkup(c.id).visits).toHaveLength(1);
  });

  it('counts on from the visit, an older one does not move the date, undo respects a date chosen since', () => {
    const c = teeth();
    const undo = completeHealthCheckup(c.id, TODAY);
    expect(checkup(c.id).dueDate).toBe('2027-06-30');
    completeHealthCheckup(c.id, new Date(2020, 0, 1), 'year');
    expect(checkup(c.id).dueDate).toBe('2027-06-30');
    undo();
    expect(checkup(c.id)).toMatchObject({ dueDate: '2027-01-10', visits: [{ date: '2020-01-01', precision: 'year' }] });
    const again = completeHealthCheckup(c.id, TODAY);
    upsertHealthCheckup({ ...checkup(c.id), dueDate: '2027-09-01' });
    again();
    expect(checkup(c.id).dueDate).toBe('2027-09-01');
  });

  it('carries everything on that belongs to one visit, and back', () => {
    const a = teeth();
    const b = teeth({ title: 'Reinigung', intervalMonths: 12 });
    const v = upsertHealthVaccine({ memberId: 'a', name: 'Tetanus', lastDate: '2017-02-01', validUntil: '2027-02-01', boosterYears: 10 });
    const other = teeth({ memberId: 'b' });
    const before = structuredClone(healthStore.get());
    const apt = upsertHealthAppointment({
      memberId: 'a',
      title: 'Zahnarzt',
      specialty: 'dentist',
      date: '2026-12-30',
      careIds: [a.id, b.id, v.id, other.id],
    });
    toggleHealthAppointmentDone(apt.id, TODAY);
    expect(checkup(a.id).dueDate).toBe('2027-06-30');
    expect(checkup(b.id).dueDate).toBe('2027-12-30');
    expect(vaccine(v.id).lastDate).toBe('2026-12-30');
    expect(checkup(other.id).dueDate).toBe('2027-01-10');
    toggleHealthAppointmentDone(apt.id, TODAY);
    expect(healthStore.get().checkups).toEqual(before.checkups);
    expect(healthStore.get().vaccines).toEqual(before.vaccines);
  });

  it('reaches another device with history, visits and release, but without the PIN', () => {
    const c = teeth({ shared: true, phone: '030 1' });
    completeHealthCheckup(c.id, TODAY);
    const v = upsertHealthVaccine({ memberId: 'a', name: 'FSME', lastDate: '2021-01-01' });
    boostHealthVaccine(v.id, TODAY);
    healthPins.setPin('a', '2580');
    const adapter = createDomainStoreAdapters().health;
    const remote = JSON.parse(JSON.stringify(adapter.read()));
    expect(JSON.stringify(remote)).not.toContain(healthPinStore.get().a.hash);
    const here = structuredClone(healthStore.get());
    healthStore.restore({});
    adapter.apply(remote, []);
    expect(healthStore.get()).toEqual(here);
  });

  it('survives a round trip through storage', () => {
    const demo = buildDemoHealth(['a', 'b', 'c', 'd'], 'de', TODAY);
    expect(parseHealthState(JSON.parse(JSON.stringify(demo)))).toEqual(demo);
  });
});

describe('what others may see', () => {
  it('starts everyday things open and leaves entries from before private', () => {
    expect([startsShared('dentist'), startsShared('gynUro'), startsShared('specialist')]).toEqual([true, false, false]);
    expect([vaccineStartsShared('FSME (Zecken)'), vaccineStartsShared('HPV'), vaccineStartsShared('Irgendwas')]).toEqual([
      true,
      false,
      false,
    ]);
    const c = teeth();
    const items = careItems(healthStore.get(), settings, TODAY);
    expect(items[0].shared).toBe(false);
    const undecided = undecidedIds(items, () => true);
    expect([...undecided]).toEqual([c.id]);
    setHealthShared(undecided, false);
    expect(undecidedIds(careItems(healthStore.get(), settings, TODAY), () => true).size).toBe(0);
  });

  it('names private things once per person, without number, time or reason', () => {
    teeth({ title: 'Geheim 1' });
    teeth({ title: 'Geheim 2' });
    teeth({ memberId: 'b', shared: true });
    const rows = familyCare(careItems(healthStore.get(), settings, TODAY));
    expect(rows.map((r) => [r.memberId, r.item?.title])).toEqual([
      ['b', 'Zähne'],
      ['a', undefined],
    ]);
    expect(JSON.stringify(rows.at(-1))).not.toContain('Geheim');
  });

  it('keeps an open checkup private while its appointment is private', () => {
    const c = teeth({ shared: true });
    const apt = upsertHealthAppointment({
      memberId: 'a',
      title: 'X',
      specialty: 'dentist',
      date: '2027-01-06',
      careIds: [c.id],
      shared: false,
    });
    expect(familyCare(careItems(healthStore.get(), settings, TODAY))[0].item).toBeUndefined();
    upsertHealthAppointment({ ...apt, shared: true });
    expect(familyCare(careItems(healthStore.get(), settings, TODAY))[0].item?.step).toBe('booked');
  });

  it('shows one visit once, on the start page and in the calendar', () => {
    const a = teeth({ shared: true });
    const b = teeth({ shared: true, title: 'Reinigung' });
    upsertHealthAppointment({
      memberId: 'a',
      title: 'Zahnarzt',
      specialty: 'dentist',
      date: '2027-01-06',
      careIds: [a.id, b.id],
      shared: true,
    });
    expect(familyCare(careItems(healthStore.get(), settings, TODAY))).toHaveLength(1);
    const range = { start: new Date(2027, 0, 1), end: new Date(2027, 1, 1) };
    expect(expandHealthEvents(healthStore.get(), settings, range, new Set(['a'])).map((e) => e.key)).toHaveLength(1);
  });

  it('looks ahead to a journey', () => {
    teeth({ dueDate: '2027-06-01' });
    expect(careItems(healthStore.get(), settings, TODAY)[0].step).toBe('calm');
    expect(careItems(healthStore.get(), settings, TODAY, '2027-05-31')[0].step).toBe('calm');
    expect(careItems(healthStore.get(), settings, TODAY, '2027-07-01')[0].step).toBe('due');
  });

  it('hides titles in My Day once the record has a PIN', () => {
    teeth({ title: 'Geheim', dueDate: '2026-12-31', doctor: 'Dr. X' });
    teeth({ title: 'Offen', dueDate: '2026-12-31', shared: true });
    const provider = getDayTaskProviders().find((p) => p.source === 'health')!;
    const titles = () => provider.collect({ date: TODAY, ymd: '2026-12-31', todayYmd: '2026-12-31' } as never).map((i) => i.title);
    expect(titles()).toEqual(['Geheim', 'Offen']);
    healthPins.setPin('a', '2580');
    expect(titles()).toEqual(['Privater Termin', 'Offen']);
  });
});

describe('PIN', () => {
  const cfg = () => ({ ...configStore.get(), members: ['a', 'b'].map((id) => ({ id, name: id, color: '#327ac7' })) as never });

  it('is separate from the cycle PIN and never costs data', () => {
    teeth();
    healthPins.setPin('a', '2580');
    expect(healthPins.tryPin('a', '0000')).toBe('wrong');
    healthPins.requestReset('a', 1000);
    expect(healthPinStore.get().a.wipeAt).toBe(1000 + HEALTH_PIN_RESET_MS);
    healthPins.removePin('a');
    expect(healthStore.get().checkups).toHaveLength(1);
    healthPins.setPin('a', '2580');
    pruneHealthMember('a');
    expect(healthPins.hasPin('a')).toBe(false);
  });

  it('leaves protected records out of a backup and keeps them when it is restored', () => {
    teeth({ title: 'Geheim' });
    teeth({ memberId: 'b' });
    healthPins.setPin('a', '2580');
    expect(protectedEntries(cfg()).map((e) => [e.area, e.member.id])).toEqual([['health', 'a']]);
    const without = JSON.stringify(buildBackup(cfg()));
    expect(without).not.toContain('Geheim');
    expect(JSON.stringify(buildBackup(cfg(), new Set(['cycle:a'])))).not.toContain('Geheim');
    const complete = JSON.stringify(buildBackup(cfg(), new Set(['health:a'])));
    expect(complete).toContain('Geheim');
    expect(complete).not.toContain(healthPinStore.get().a.hash);
    applyBackup(parseBackup(JSON.parse(without)), () => {});
    expect(
      healthStore
        .get()
        .checkups.map((c) => c.memberId)
        .sort(),
    ).toEqual(['a', 'b']);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import {
  BASIC_MED_FEATURES,
  newMedication,
  MED_ICON_IDS,
  adherenceSummary,
  medHistory,
  visibleMedications,
  toggleMedicationActive,
  defaultMedFeature,
  groupDosesByPerson,
  dueDosesForDay,
  expandMedEvents,
  isMedFeatureEnabled,
  isMedScheduledOnDay,
  lastPrnLog,
  logPrnDose,
  lowStockMeds,
  pillboxDay,
  medColorOf,
  medIconOf,
  medShoppingItemId,
  medReminderEvents,
  medsStore,
  moveMedFeatureToIndex,
  pillUsesSecondColor,
  pruneMedsMember,
  refillMedication,
  removeMedLog,
  setMedFeatureEnabled,
  stockExpiryStatus,
  toggleDoseTaken,
  upsertMedication,
  visibleMedFeatures,
  type Medication,
} from './meds';
import { getCalendarProviders } from '../modules/calendarProviders';
import { isBuiltInMiniAppEnabled, miniAppsStore, setBuiltInMiniAppMembers } from '../modules/miniAppsStore';
import { getShoppingCatalogProviders } from '../modules/shoppingProviders';

describe('medications Mini-App logic', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage());
    miniAppsStore.restore({});
    medsStore.set({ medications: [], logs: [], settings: { showInCalendar: true, remind: true, calendarMode: 'grouped' } });
  });

  const daily: Medication = {
    id: 'daily',
    name: 'Morning',
    memberId: 'mia',
    dosage: '1',
    active: true,
    createdAt: 1,
    schedule: { kind: 'daily', slots: ['morning'] },
    stock: { remaining: 10, perDose: 1, lowThreshold: 3 },
  };
  const day = new Date(2026, 4, 10, 11, 40);

  it('intersects participants with a view or device and refreshes the providers without deleting data', () => {
    const outsider = { ...daily, id: 'other', memberId: 'lina', name: 'Hidden' };
    const unassigned = { ...daily, id: 'legacy', memberId: undefined };
    const meds = [daily, outsider, unassigned];
    meds.forEach((m) => upsertMedication(m));
    const allowed = ['mia', 'ben'];
    setBuiltInMiniAppMembers('meds', allowed);
    expect(visibleMedications(meds, allowed)).toEqual([daily]);
    expect(visibleMedications(meds, allowed, new Set(['lina']))).toEqual([]);
    expect(visibleMedications(meds, allowed, new Set(['mia', 'lina']))).toEqual([daily]);
    expect(visibleMedications(meds, [], new Set())).toEqual([]);
    const calendar = getCalendarProviders().find((p) => p.moduleId === 'meds')!;
    const catalog = getShoppingCatalogProviders().find((p) => p.moduleId === 'meds')!;
    const range = { start: new Date(2026, 4, 10), end: new Date(2026, 4, 11) };
    expect(calendar.expand(range).map((e) => e.memberIds)).toEqual([['mia']]);
    expect(catalog.getItems().map((item) => item.name)).toEqual(['Morning']);
    expect(toggleDoseTaken('other', '2026-05-10', 'morning', day.getTime())).toBe(false);
    logPrnDose('other', '2026-05-10', day.getTime());
    refillMedication('other', 20);
    toggleMedicationActive('other');
    expect(medsStore.get().logs).toHaveLength(0);
    expect(medsStore.get().medications).toEqual(meds);
    setBuiltInMiniAppMembers('meds', []);
    expect(calendar.expand(range)).toEqual([]);
    expect(catalog.getItems()).toEqual([]);
    setBuiltInMiniAppMembers('meds', undefined);
    expect(calendar.expand(range)).toHaveLength(3);
    expect(catalog.getItems()).toHaveLength(3);
  });

  it('requires a participant when restricted and allows old unassigned records to be repaired', () => {
    const legacy = { ...daily, memberId: undefined };
    upsertMedication(legacy);
    setBuiltInMiniAppMembers('meds', ['mia', 'ben']);
    upsertMedication({ ...legacy, id: 'new' });
    upsertMedication({ ...legacy, memberId: 'lina' });
    expect(medsStore.get().medications).toEqual([legacy]);
    upsertMedication(daily);
    expect(medsStore.get().medications[0].memberId).toBe('mia');
    expect(medsStore.get().medications[0].scheduleFrom).toBeDefined();
  });

  it('scores only recorded or already due doses since the plan began', () => {
    const med: Medication = {
      ...daily,
      createdAt: new Date(2026, 4, 10, 9).getTime(),
      schedule: { kind: 'daily', slots: ['morning', 'noon', 'evening'], times: { noon: '11:45' } },
    };
    expect(dueDosesForDay([med], [], new Date(2026, 4, 9))).toEqual([]);
    expect(adherenceSummary([med], [], day)).toEqual({ taken: 0, scheduled: 0, pct: null });
    const log = { id: 'l', medId: med.id, date: '2026-05-10', slot: 'morning' as const, takenAt: day.getTime() };
    expect(adherenceSummary([med], [log], day)).toEqual({ taken: 1, scheduled: 1, pct: 100 });
    const later = new Date(2026, 4, 10, 11, 45);
    expect(adherenceSummary([med], [log], later)).toEqual({ taken: 1, scheduled: 2, pct: 50 });
    const early = { ...log, id: 'early', slot: 'evening' as const };
    expect(adherenceSummary([med], [early], day)).toEqual({ taken: 1, scheduled: 1, pct: 100 });
    expect(
      medHistory([med], [log], day)
        .rows.slice(1)
        .every((row) => row.total === 0),
    ).toBe(true);
    expect(adherenceSummary([med], [{ ...log, slot: 'prn' }], day).pct).toBeNull();
  });

  it('does not project a changed or restarted plan backwards and keeps earlier confirmations', () => {
    upsertMedication(daily);
    toggleDoseTaken(daily.id, '2026-05-10', 'morning', day.getTime());
    upsertMedication({ ...daily, name: 'Renamed' });
    expect(medsStore.get().medications[0].scheduleFrom).toBeUndefined();
    const spy = vi.spyOn(Date, 'now').mockReturnValue(new Date(2026, 4, 11, 10).getTime());
    try {
      upsertMedication({ ...daily, schedule: { kind: 'daily', slots: ['evening'] } });
      medsStore.reload();
      const { medications, logs } = medsStore.get();
      expect(medications[0].scheduleFrom).toBe(Date.now());
      expect(adherenceSummary(medications, logs, new Date(Date.now()))).toEqual({ scheduled: 1, taken: 1, pct: 100 });
      toggleMedicationActive(daily.id);
      spy.mockReturnValue(new Date(2026, 4, 13, 9).getTime());
      toggleMedicationActive(daily.id);
      expect(adherenceSummary(medsStore.get().medications, logs, new Date(Date.now())).scheduled).toBe(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('starts disabled by default on fresh installs and can be enabled explicitly', () => {
    expect(isBuiltInMiniAppEnabled('meds', { builtInEnabled: {}, installed: [] }, true, true)).toBe(false);
    expect(isBuiltInMiniAppEnabled('meds', { builtInEnabled: { meds: true }, installed: [] }, true, true)).toBe(true);
  });

  it('toggles scheduled doses with exact timestamp and adjusts stock automatically', () => {
    const med: Medication = {
      id: 'm1',
      name: 'Vitamin D',
      dosage: '1 Kapsel',
      memberId: 'p1',
      active: true,
      schedule: { kind: 'daily', slots: ['morning', 'evening'] },
      stock: { remaining: 8, perDose: 1, lowThreshold: 7 },
      createdAt: 1,
    };
    upsertMedication(med);
    expect(lowStockMeds(medsStore.get().medications)).toHaveLength(0);

    const taken = toggleDoseTaken('m1', '2026-05-10', 'morning', 1_700_000_000_000);
    expect(taken).toBe(true);
    expect(medsStore.get().medications[0].stock!.remaining).toBe(7);
    expect(lowStockMeds(medsStore.get().medications)).toHaveLength(1);

    // Undo restores stock
    const undone = toggleDoseTaken('m1', '2026-05-10', 'morning');
    expect(undone).toBe(false);
    expect(medsStore.get().medications[0].stock!.remaining).toBe(8);

    // Refill increases stock
    refillMedication('m1', 30);
    expect(medsStore.get().medications[0].stock!.remaining).toBe(38);
  });

  it.each([0, 0.5, 2])('restores the actual deduction from a stock of %s after reloading', (remaining) => {
    upsertMedication({
      id: 'm',
      name: 'A',
      dosage: '',
      active: true,
      createdAt: 1,
      schedule: { kind: 'daily', slots: ['morning'] },
      stock: { remaining, perDose: 1, lowThreshold: 1 },
    });
    const when = new Date(2026, 4, 10).getTime();
    toggleDoseTaken('m', '2026-05-10', 'morning', when);
    medsStore.reload();
    const med = medsStore.get().medications[0];
    upsertMedication({ ...med, stock: { ...med.stock!, perDose: 3 } });
    toggleDoseTaken('m', '2026-05-10', 'morning', when);
    expect(medsStore.get().medications[0].stock?.remaining).toBe(remaining);
  });

  it('logs PRN doses and computes adherence across days', () => {
    upsertMedication({
      id: 'm1',
      name: 'Magnesium',
      dosage: '300 mg',
      active: true,
      schedule: { kind: 'daily', slots: ['evening'] },
      createdAt: 1,
    });
    upsertMedication({
      id: 'm2',
      name: 'Ibuprofen',
      dosage: '400 mg',
      active: true,
      schedule: { kind: 'prn', slots: [] },
      stock: { remaining: 10, perDose: 1, lowThreshold: 3 },
      createdAt: 2,
    });

    const day = new Date(2026, 4, 10, 18, 30);
    toggleDoseTaken('m1', '2026-05-10', 'evening', day.getTime());
    logPrnDose('m2', '2026-05-10', day.getTime());

    expect(dueDosesForDay(medsStore.get().medications, medsStore.get().logs, day)[0].log).toBeDefined();
    expect(medsStore.get().medications.find((m) => m.id === 'm2')!.stock!.remaining).toBe(9);
    const adh = adherenceSummary(medsStore.get().medications, medsStore.get().logs, day, 2);
    expect(adh).toEqual({ taken: 1, scheduled: 2, pct: 50 });
  });

  it('expands grouped vs individual timed calendar events with memberId binding', () => {
    const meds: Medication[] = [
      {
        id: 'm1',
        name: 'Vitamin D',
        dosage: '1x',
        memberId: 'oma',
        active: true,
        schedule: { kind: 'daily', slots: ['morning'] },
        createdAt: 1,
      },
      {
        id: 'm2',
        name: 'L-Thyroxin',
        dosage: '75 µg',
        memberId: 'oma',
        active: true,
        schedule: { kind: 'daily', slots: ['morning'] },
        createdAt: 2,
      },
    ];
    const range = { start: new Date(2026, 4, 10, 0, 0), end: new Date(2026, 4, 11, 0, 0) };

    const grouped = expandMedEvents(
      { medications: meds, logs: [], settings: { showInCalendar: true, remind: true, calendarMode: 'grouped' } },
      range,
    );
    expect(grouped).toHaveLength(1);
    expect(grouped[0].memberIds).toEqual(['oma']);
    expect(grouped[0].allDay).toBe(false);
    expect(grouped[0].sourceModuleId).toBe('meds');

    const later = { ...meds[1], schedule: { ...meds[1].schedule, times: { morning: '10:00' } } };
    const separate = expandMedEvents(
      { medications: [meds[0], later], logs: [], settings: { showInCalendar: true, remind: true, calendarMode: 'grouped' } },
      range,
    );
    expect(separate.map((event) => event.start.getHours())).toEqual([8, 10]);
    expect(new Set(separate.map((event) => event.key)).size).toBe(2);

    const individual = expandMedEvents(
      { medications: meds, logs: [], settings: { showInCalendar: true, remind: true, calendarMode: 'individual' } },
      range,
    );
    expect(individual).toHaveLength(2);

    const hidden = expandMedEvents(
      { medications: meds, logs: [], settings: { showInCalendar: false, remind: true, calendarMode: 'grouped' } },
      range,
    );
    expect(hidden).toHaveLength(0);
  });

  it('reminds of doses without showing them in the calendar', () => {
    const range = { start: new Date(2026, 8, 7), end: new Date(2026, 8, 8) };
    const state = medsStore.get();
    const quiet = { ...state, medications: [daily], settings: { ...state.settings, showInCalendar: false, remind: true } };
    expect(expandMedEvents(quiet, range)).toHaveLength(0);
    expect(medReminderEvents(quiet, range).length).toBeGreaterThan(0);
    expect(medReminderEvents({ ...quiet, settings: { ...quiet.settings, showInCalendar: true, remind: false } }, range)).toHaveLength(0);
  });

  it('starts out of the calendar but keeps what stored states did before', () => {
    const load = (raw?: unknown) => {
      medsStore.restore(raw);
      const { showInCalendar, remind } = medsStore.get().settings;
      return { showInCalendar, remind };
    };
    expect(load(undefined)).toEqual({ showInCalendar: false, remind: true });
    expect(load({ medications: [], logs: [] })).toEqual({ showInCalendar: true, remind: true });
    expect(load({ medications: [], logs: [], settings: { showInCalendar: false } })).toEqual({ showInCalendar: false, remind: false });
    expect(load({ medications: [], logs: [], settings: { showInCalendar: false, remind: true } })).toEqual({
      showInCalendar: false,
      remind: true,
    });
  });

  it('prunes deleted member references and registers standardized calendar & shopping providers', () => {
    upsertMedication({
      id: 'm1',
      name: 'Zinc',
      dosage: '1x',
      memberId: 'p1',
      active: true,
      schedule: { kind: 'daily', slots: ['morning'] },
      createdAt: 1,
    });
    pruneMedsMember('p1');
    expect(medsStore.get().medications[0].memberId).toBeUndefined();

    expect(getCalendarProviders().some((p) => p.moduleId === 'meds')).toBe(true);
    const shopProv = getShoppingCatalogProviders().find((p) => p.moduleId === 'meds');
    expect(shopProv).toBeDefined();
    expect(shopProv!.getItems()).toEqual([{ id: medShoppingItemId('m1'), name: 'Zinc', emoji: '💊', cat: 'care', sourceModuleId: 'meds' }]);
  });

  it('persists medication icon & color and infers sensible pictorial defaults for legacy meds', () => {
    expect(MED_ICON_IDS.length).toBeGreaterThanOrEqual(16);
    upsertMedication({
      id: 'm-icon',
      name: 'Nasenspray',
      dosage: '1 Hub',
      icon: 'spray',
      color: '#8b5cf6',
      active: true,
      schedule: { kind: 'daily', slots: ['morning'] },
      createdAt: 1,
    });
    medsStore.reload();
    const saved = medsStore.get().medications[0];
    expect(saved.icon).toBe('spray');
    expect(saved.color).toBe('#8b5cf6');
    expect(medIconOf(saved)).toBe('spray');
    expect(medColorOf(saved)).toBe('#8b5cf6');

    // Legacy meds without icon get smart pictorial defaults
    expect(medIconOf({ name: 'Vitamin D3', dosage: '1 Kapsel', schedule: { kind: 'daily', slots: ['morning'] } })).toBe('capsule-soft');
    expect(medIconOf({ name: 'Augentropfen', dosage: '2 Tropfen', schedule: { kind: 'daily', slots: ['morning'] } })).toBe('eyedrops');
    expect(medIconOf({ name: 'Magnesium', dosage: '300 mg', schedule: { kind: 'daily', slots: ['evening'] } })).toBe('effervescent');
    expect(medIconOf({ name: 'Hustensaft', dosage: '10 ml', schedule: { kind: 'prn', slots: [] } })).toBe('syrup');
  });

  it('persists custom pill designer shapes, textures, and two-tone colours cleanly', () => {
    expect(pillUsesSecondColor('capsule', 'plain')).toBe(true);
    expect(pillUsesSecondColor('round', 'split')).toBe(true);
    expect(pillUsesSecondColor('round', 'speckled')).toBe(true);
    expect(pillUsesSecondColor('round', 'scored')).toBe(false);

    upsertMedication({
      id: 'm-design',
      name: 'Ibuprofen',
      dosage: '400 mg',
      pillDesign: { shape: 'capsule', texture: 'split', color1: '#f8fafc', color2: '#ef4444' },
      active: true,
      schedule: { kind: 'prn', slots: [] },
      createdAt: 2,
    });
    medsStore.reload();
    expect(medsStore.get().medications[0].pillDesign).toEqual({
      shape: 'capsule',
      texture: 'split',
      color1: '#f8fafc',
      color2: '#ef4444',
    });
  });

  it('resolves past, current and preview days with all four compartments', () => {
    const today = new Date(2026, 4, 10);
    upsertMedication({
      id: 'm1',
      name: 'Vitamin D',
      dosage: '1000 IE',
      active: true,
      schedule: { kind: 'daily', slots: ['morning', 'evening'] },
      createdAt: 1,
    });
    toggleDoseTaken('m1', '2026-05-10', 'morning', today.getTime());

    const { medications, logs } = medsStore.get();
    const day = pillboxDay(medications, logs, today);
    expect(pillboxDay(medications, logs, today, -3)).toMatchObject({ ymd: '2026-05-07', offset: -3, kind: 'past' });
    expect(day).toMatchObject({ ymd: '2026-05-10', offset: 0, kind: 'today', total: 2, taken: 1 });
    expect(day.bySlot.morning).toHaveLength(1);
    expect(day.bySlot.noon).toHaveLength(0);
    expect(day.bySlot.evening).toHaveLength(1);
    expect(day.bySlot.night).toHaveLength(0);
    expect(pillboxDay(medications, logs, today, 1)).toMatchObject({ ymd: '2026-05-11', offset: 1, kind: 'future', total: 2, taken: 0 });
  });

  it('migrates the former history tab to a preference, independent of both locked views', () => {
    medsStore.restore({ settings: { featureOrder: ['history', 'today'], enabledFeatures: { history: false } } });
    const settings = () => medsStore.get().settings;
    expect(visibleMedFeatures(settings())).toEqual(['today', 'plan']);
    expect(BASIC_MED_FEATURES).toEqual(['today', 'plan']);
    expect(isMedFeatureEnabled(settings(), 'history')).toBe(false);
    setMedFeatureEnabled('plan', false);
    moveMedFeatureToIndex('plan', 0);
    setMedFeatureEnabled('history', true);
    medsStore.reload();
    expect(defaultMedFeature(settings())).toBe('plan');
    expect(visibleMedFeatures(settings())).toEqual(['plan', 'today']);
    expect(isMedFeatureEnabled(settings(), 'history')).toBe(true);
    medsStore.restore({ settings: { featureOrder: ['history'] } });
    expect(defaultMedFeature(settings())).toBe('today');
    expect(isMedFeatureEnabled(settings(), 'history')).toBe(true);
  });

  it('groups the open compartment by person, keeping the time order and unassigned doses', () => {
    const doses = ['mia', 'ben', 'mia', undefined].map((memberId, i) => ({
      med: { ...newMedication(memberId), id: String(i) },
      time: '08:0' + i,
      slot: 'morning' as const,
    }));
    expect(groupDosesByPerson(doses)).toEqual([
      { memberId: 'mia', items: [doses[0], doses[2]] },
      { memberId: 'ben', items: [doses[1]] },
      { memberId: undefined, items: [doses[3]] },
    ]);
    expect(groupDosesByPerson([])).toEqual([]);
  });

  it('supports PRN undo with exact stock restoration and cross-midnight lastPrnLog', () => {
    upsertMedication({
      id: 'fever',
      name: 'Fiebersaft',
      dosage: '5 ml',
      active: true,
      createdAt: 1,
      schedule: { kind: 'prn', slots: [] },
      stock: { remaining: 2, perDose: 5, lowThreshold: 2 },
    });
    const lateNight = new Date(2026, 4, 10, 23, 30).getTime();
    const entry = logPrnDose('fever', '2026-05-10', lateNight);
    expect(entry).toBeDefined();
    expect(medsStore.get().medications[0].stock?.remaining).toBe(0);
    // Still visible after midnight via lastPrnLog
    expect(lastPrnLog(medsStore.get().logs, 'fever')?.takenAt).toBe(lateNight);
    // Reload + undo restores exact actual deduction (2, not 5)
    medsStore.reload();
    expect(removeMedLog(entry!.id)).toBe(true);
    expect(medsStore.get().logs).toHaveLength(0);
    expect(medsStore.get().medications[0].stock?.remaining).toBe(2);
  });

  it('ends time-limited daily courses after endDate and classifies stock expiry dates', () => {
    const course: Medication = {
      id: 'abx',
      name: 'Antibiotikum',
      dosage: '1 Tablette',
      active: true,
      createdAt: new Date(2026, 4, 1).getTime(),
      schedule: { kind: 'daily', slots: ['morning', 'evening'], endDate: '2026-05-07' },
      stock: { remaining: 14, perDose: 1, lowThreshold: 3, expiresAt: '2026-05-20' },
    };
    upsertMedication(course);
    medsStore.reload();
    const loaded = medsStore.get().medications[0];
    expect(loaded.schedule.endDate).toBe('2026-05-07');
    expect(loaded.stock?.expiresAt).toBe('2026-05-20');
    expect(isMedScheduledOnDay(loaded, new Date(2026, 4, 7))).toBe(true);
    expect(isMedScheduledOnDay(loaded, new Date(2026, 4, 8))).toBe(false);
    expect(stockExpiryStatus(loaded.stock, new Date(2026, 3, 1))).toBe('ok');
    expect(stockExpiryStatus(loaded.stock, new Date(2026, 4, 1))).toBe('soon');
    expect(stockExpiryStatus(loaded.stock, new Date(2026, 4, 21))).toBe('expired');
  });
});

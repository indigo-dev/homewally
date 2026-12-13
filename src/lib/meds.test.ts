import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import {
  BASIC_MED_FEATURES,
  MED_ICON_IDS,
  adherenceSummary,
  defaultMedFeature,
  dueDosesForDay,
  expandMedEvents,
  isMedFeatureEnabled,
  logPrnDose,
  lowStockMeds,
  medCarouselDays,
  medColorOf,
  medIconOf,
  medShoppingItemId,
  medsStore,
  moveMedFeatureToIndex,
  pillUsesSecondColor,
  pruneMedsMember,
  refillMedication,
  setMedFeatureEnabled,
  toggleDoseTaken,
  upsertMedication,
  visibleMedFeatures,
  type Medication,
} from './meds';
import { getCalendarProviders } from '../modules/calendarProviders';
import { isBuiltInMiniAppEnabled } from '../modules/miniAppsStore';
import { getShoppingCatalogProviders } from '../modules/shoppingProviders';

describe('medications Mini-App logic', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage());
    medsStore.set({ medications: [], logs: [], settings: { showInCalendar: true, calendarMode: 'grouped' } });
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

    const grouped = expandMedEvents({ medications: meds, logs: [], settings: { showInCalendar: true, calendarMode: 'grouped' } }, range);
    expect(grouped).toHaveLength(1);
    expect(grouped[0].memberIds).toEqual(['oma']);
    expect(grouped[0].allDay).toBe(false);
    expect(grouped[0].sourceModuleId).toBe('meds');

    const later = { ...meds[1], schedule: { ...meds[1].schedule, times: { morning: '10:00' } } };
    const separate = expandMedEvents(
      { medications: [meds[0], later], logs: [], settings: { showInCalendar: true, calendarMode: 'grouped' } },
      range,
    );
    expect(separate.map((event) => event.start.getHours())).toEqual([8, 10]);
    expect(new Set(separate.map((event) => event.key)).size).toBe(2);

    const individual = expandMedEvents(
      { medications: meds, logs: [], settings: { showInCalendar: true, calendarMode: 'individual' } },
      range,
    );
    expect(individual).toHaveLength(2);

    const hidden = expandMedEvents({ medications: meds, logs: [], settings: { showInCalendar: false, calendarMode: 'grouped' } }, range);
    expect(hidden).toHaveLength(0);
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

  it('builds a day carousel with 3 past days, today as start card, and upcoming days split evenly across all 4 slots', () => {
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

    const days = medCarouselDays(medsStore.get().medications, medsStore.get().logs, today, 3, 5);
    expect(days).toHaveLength(9);
    expect(days[0]).toMatchObject({ ymd: '2026-05-07', offset: -3, kind: 'past' });
    expect(days[3]).toMatchObject({ ymd: '2026-05-10', offset: 0, kind: 'today', total: 2, taken: 1 });
    expect(days[3].bySlot.morning).toHaveLength(1);
    expect(days[3].bySlot.noon).toHaveLength(0);
    expect(days[3].bySlot.evening).toHaveLength(1);
    expect(days[3].bySlot.night).toHaveLength(0);
    expect(days[4]).toMatchObject({ ymd: '2026-05-11', offset: 1, kind: 'future', total: 2, taken: 0 });
  });

  it('locks basic today view and derives start view from modular feature order', () => {
    expect(BASIC_MED_FEATURES).toEqual(['today']);
    medsStore.restore({ medications: [], logs: [], settings: { showInCalendar: true, calendarMode: 'grouped' } });
    expect(visibleMedFeatures(medsStore.get().settings)).toEqual(['today', 'history']);
    expect(defaultMedFeature(medsStore.get().settings)).toBe('today');

    setMedFeatureEnabled('today', false);
    expect(isMedFeatureEnabled(medsStore.get().settings, 'today')).toBe(true);

    moveMedFeatureToIndex('history', 0);
    expect(defaultMedFeature(medsStore.get().settings)).toBe('history');

    setMedFeatureEnabled('history', false);
    expect(visibleMedFeatures(medsStore.get().settings)).toEqual(['today']);
    expect(defaultMedFeature(medsStore.get().settings)).toBe('today');
  });
});

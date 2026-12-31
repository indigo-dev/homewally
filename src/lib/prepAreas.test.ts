import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDrill, DRILL_LENGTH } from '../prepping/drill';
import { nextPrepStep, placeOfSlot, prepAfter, prepOutlook } from './prepAreas';
import {
  defaultPreppingSettings,
  defaultPreppingState,
  sanitizePreppingSettings,
  sanitizePreppingState,
  type PrepItem,
  type PreppingState,
} from './prepping';
import { BUILTIN_PREP_SLOTS, getPrepScenarios, PREP_AREA_IDS, PREP_STEP_PLACES, type PrepScenarioId } from './preppingCatalog';

const TODAY = new Date(2026, 11, 31);
const settings = defaultPreppingSettings();
const item = (patch: Partial<PrepItem>): PrepItem => ({
  id: patch.slotId ?? 'x',
  slotId: 'chk-food-cold',
  name: 'Vorrat',
  category: 'food',
  quantity: 1,
  target: 1,
  unit: '×',
  location: 'pantry',
  createdAt: 1,
  ...patch,
});
const water = (quantity: number, patch: Partial<PrepItem> = {}) =>
  item({ slotId: 'chk-water-store', category: 'water', unit: 'L', quantity, target: 80, location: 'cellar', ...patch });
const stateWith = (patch: Partial<PreppingState>): PreppingState => ({ ...defaultPreppingState(), ...patch });

beforeEach(() => {
  vi.useRealTimers();
});

describe('how long the household gets by', () => {
  it('starts empty, without a claim about days', () => {
    const outlook = prepOutlook(defaultPreppingState(), settings, 4, TODAY);
    expect(outlook).toMatchObject({ empty: true, days: 0, have: 0, part: 0, total: BUILTIN_PREP_SLOTS.length });
    expect(outlook.areas.map((a) => a.id)).toEqual(PREP_AREA_IDS);
    expect(nextPrepStep(outlook)).toEqual({ area: 'water', litres: 80 });
  });

  it('takes the shorter of water and food and rounds down', () => {
    const state = stateWith({
      items: [water(56), item({ quantity: 6, target: 8 }), item({ id: 'cans', slotId: 'chk-food-staples', quantity: 14, target: 16 })],
    });
    const outlook = prepOutlook(state, settings, 4, TODAY);
    expect(outlook).toMatchObject({ days: 7, first: 'water', waterDays: 7, foodDays: 8.1, litres: 56, persons: 4 });
    expect(nextPrepStep(outlook)).toEqual({ area: 'water', litres: 24 });
    expect(prepAfter(outlook, 5)).toEqual({ litresLeft: 16, foodLeft: 3, litresShort: 0, foodShort: 0 });
    expect(prepAfter(outlook, 7)).toEqual({ litresLeft: 0, foodLeft: 1, litresShort: 0, foodShort: 0 });
    expect(prepAfter(outlook, 10)).toEqual({ litresLeft: 0, foodLeft: 0, litresShort: 24, foodShort: 2 });
  });

  it('never counts expired food or unclear water', () => {
    const state = stateWith({
      items: [water(80, { expiresAt: '2026-12-01' }), item({ quantity: 8, target: 8, expiresAt: '2026-12-01' })],
      checkedIds: ['chk-food-staples'],
    });
    const outlook = prepOutlook(state, settings, 2, TODAY);
    expect(outlook).toMatchObject({ waterDays: 0, foodDays: 5, days: 0, first: 'water', waterReview: true });
  });

  it('trusts a tick by hand up to the target, but not beside a tracked supply', () => {
    const ticked = prepOutlook(stateWith({ checkedIds: ['chk-water-store', 'chk-food-cold', 'chk-food-staples'] }), settings, 2, TODAY);
    expect(ticked).toMatchObject({ days: 10, litres: 40, empty: false });
    expect(nextPrepStep(ticked)).toEqual({ area: 'light' });
    const tracked = prepOutlook(stateWith({ items: [water(8)], checkedIds: ['chk-water-store'] }), settings, 2, TODAY);
    expect(tracked.waterDays).toBe(2);
  });

  it('keeps own points out of the official recommendation', () => {
    const own = { id: 'own', title: 'Ersatzbrille', category: 'firstAid' as const, kind: 'gear' as const, done: true };
    const outlook = prepOutlook(stateWith({ customChecklist: [own] }), settings, 2, TODAY);
    expect(outlook).toMatchObject({ have: 0, total: BUILTIN_PREP_SLOTS.length, empty: false });
    expect(outlook.areas.find((a) => a.id === 'care')?.slots.map((s) => s.id)).toContain('own');
  });

  it('has nothing left to do when everything is there', () => {
    const outlook = prepOutlook(stateWith({ checkedIds: BUILTIN_PREP_SLOTS.map((s) => s.id) }), settings, 2, TODAY);
    expect(outlook.areas.every((a) => a.state === 'have')).toBe(true);
    expect(nextPrepStep(outlook)).toBeNull();
  });
});

describe('places and practice run', () => {
  it('points every guide step to a place that exists', () => {
    const scenarios = new Map(getPrepScenarios('de').map((s) => [s.id, s]));
    const slots = new Set(BUILTIN_PREP_SLOTS.map((s) => s.id));
    const spots = Object.keys(defaultPreppingState().plan);
    for (const [id, steps] of Object.entries(PREP_STEP_PLACES)) {
      for (const [index, places] of Object.entries(steps)) {
        expect(scenarios.get(id as PrepScenarioId)?.immediateSteps[Number(index)]).toBeTruthy();
        for (const place of places) expect('spot' in place ? spots.includes(place.spot) : slots.has(place.slot)).toBe(true);
      }
    }
  });

  it('finds a supply before a note', () => {
    const state = stateWith({
      items: [water(6), item({ slotId: 'chk-light-led', quantity: 0, location: 'car' })],
      slotNotes: { 'chk-light-led': { location: 'kitchen', note: 'Schublade' } },
    });
    expect(placeOfSlot(state, 'chk-water-store')).toEqual({ location: 'cellar' });
    expect(placeOfSlot(state, 'chk-light-led')).toEqual({ location: 'kitchen', note: 'Schublade' });
    expect(placeOfSlot(state, 'chk-grab-bag')).toBeNull();
  });

  it('asks only what is written down, and always something', () => {
    expect(buildDrill(defaultPreppingState()).map((q) => q.kind)).toEqual(['number', 'number', 'number']);
    const state = stateWith({ items: [water(6)], plan: { ...defaultPreppingState().plan, fuseBox: 'Flur' } });
    for (const random of [() => 0, () => 0.5, () => 0.999]) {
      const questions = buildDrill(state, random);
      expect(questions).toHaveLength(DRILL_LENGTH);
      expect(questions).toContainEqual({ kind: 'spot', spot: 'fuseBox', answer: 'Flur' });
      expect(questions).toContainEqual({ kind: 'place', slot: 'chk-water-store', location: 'cellar', note: undefined });
    }
  });
});

describe('stored data from before', () => {
  it('takes over the old switches and starts with the days', () => {
    const old = sanitizePreppingSettings({ features: { checklist: false }, featureOrder: ['dashboard', 'checklist'] });
    expect(old.features).toEqual({ stock: false });
    expect(old.featureOrder).toEqual(['stock', 'emergency']);
    expect(sanitizePreppingSettings({ featureOrder: ['emergency', 'stock'] }).featureOrder).toEqual(['emergency', 'stock']);
  });

  it('keeps only a real practice date', () => {
    expect(sanitizePreppingState({ drilledOn: '2026-12-01' }).drilledOn).toBe('2026-12-01');
    expect(sanitizePreppingState({ drilledOn: 'gestern' })).not.toHaveProperty('drilledOn');
  });
});

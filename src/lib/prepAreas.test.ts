import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDrill, DRILL_LENGTH } from '../prepping/drill';
import { nextPrepSlot, nextPrepStep, placeOfSlot, prepAfter, prepOutlook } from './prepAreas';
import {
  defaultPreppingSettings,
  defaultPreppingState,
  sanitizePreppingSettings,
  sanitizePreppingState,
  type PrepItem,
  type PreppingState,
} from './prepping';
import { foodSlotOf, gramsOf, parsePackGrams } from './prepFood';
import { BUILTIN_PREP_CHECKLIST_COUNT, BUILTIN_PREP_SLOTS, PREP_AREA_IDS } from './preppingCatalog';
import { roomOfPlace, roomOfSpot, roomOfText } from './prepRooms';
import { getPrepScenarios } from './prepScenarios';

const TODAY = new Date(2026, 11, 31);
const settings = defaultPreppingSettings();
const item = (patch: Partial<PrepItem>): PrepItem => ({
  id: patch.slotId ?? 'x',
  slotId: 'chk-food-meals',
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
/** Ready meals for `days` days of four people: 13.83 kg per person for ten days. */
const meals = (days: number, patch: Partial<PrepItem> = {}) => item({ unit: 'kg', quantity: 5.54 * days, ...patch });
const FOOD = ['grain', 'veg', 'fruit', 'milk', 'protein', 'fat'].map((id) => `chk-food-${id}`);
const stateWith = (patch: Partial<PreppingState>): PreppingState => ({ ...defaultPreppingState(), ...patch });

beforeEach(() => {
  vi.useRealTimers();
});

describe('how long the household gets by', () => {
  it('starts empty, without a claim about days', () => {
    const outlook = prepOutlook(defaultPreppingState(), settings, 4, TODAY);
    expect(outlook).toMatchObject({ empty: true, days: 0, have: 0, part: 0, total: BUILTIN_PREP_CHECKLIST_COUNT });
    expect(outlook.areas.map((a) => a.id)).toEqual(PREP_AREA_IDS);
    expect(nextPrepStep(outlook)).toEqual({ area: 'water', litres: 80 });
  });

  it('takes the shorter of water and food and rounds down', () => {
    const state = stateWith({
      items: [water(56), meals(8.1)],
    });
    const outlook = prepOutlook(state, settings, 4, TODAY);
    expect(outlook).toMatchObject({ days: 7, first: 'water', waterDays: 7, foodDays: 8.1, litres: 56, persons: 4 });
    expect(nextPrepStep(outlook)).toEqual({ area: 'water', litres: 24 });
    expect(nextPrepSlot(outlook)?.id).toBe('chk-water-store');
    expect(prepAfter(outlook, 5)).toEqual({ litresLeft: 16, foodLeft: 3, litresShort: 0, foodShort: 0 });
    expect(prepAfter(outlook, 7)).toEqual({ litresLeft: 0, foodLeft: 1, litresShort: 0, foodShort: 0 });
    expect(prepAfter(outlook, 10)).toEqual({ litresLeft: 0, foodLeft: 0, litresShort: 24, foodShort: 2 });
  });

  it('helps first with what runs out first', () => {
    const outlook = prepOutlook(stateWith({ items: [water(56), meals(3)] }), settings, 4, TODAY);
    expect(outlook.first).toBe('food');
    expect(nextPrepStep(outlook)).toEqual({ area: 'food' });
  });

  it('never counts expired food or unclear water', () => {
    const state = stateWith({
      items: [water(80, { expiresAt: '2026-12-01' }), meals(10, { expiresAt: '2026-12-01' }), meals(5, { id: 'fresh' })],
    });
    const outlook = prepOutlook(state, settings, 4, TODAY);
    expect(outlook).toMatchObject({ waterDays: 0, foodDays: 5, days: 0, first: 'water', waterReview: true });
  });

  it('trusts a tick by hand up to the target, but not beside a tracked supply', () => {
    const ticked = prepOutlook(stateWith({ checkedIds: ['chk-water-store', ...FOOD] }), settings, 2, TODAY);
    expect(ticked).toMatchObject({ days: 10, litres: 40, empty: false });
    expect(nextPrepStep(ticked)).toEqual({ area: 'light' });
    const tracked = prepOutlook(stateWith({ items: [water(8)], checkedIds: ['chk-water-store'] }), settings, 2, TODAY);
    expect(tracked.waterDays).toBe(2);
  });

  it('keeps own points out of the official recommendation', () => {
    const own = { id: 'own', title: 'Ersatzbrille', category: 'firstAid' as const, kind: 'gear' as const, done: true };
    const outlook = prepOutlook(stateWith({ customChecklist: [own] }), settings, 2, TODAY);
    expect(outlook).toMatchObject({ have: 0, total: BUILTIN_PREP_CHECKLIST_COUNT, empty: false });
    expect(outlook.areas.find((a) => a.id === 'care')?.slots.map((s) => s.id)).toContain('own');
  });

  it('measures food against the official amounts, group by group', () => {
    const veg = (patch: Partial<PrepItem>) => item({ slotId: 'chk-food-veg', unit: 'Dosen', ...patch });
    const slot = (state: PreppingState, id: string) =>
      prepOutlook(state, settings, 4, TODAY)
        .areas.flatMap((a) => a.slots)
        .find((s) => s.id === id);
    expect(slot(stateWith({ items: [veg({ quantity: 20, packGrams: 400 })] }), 'chk-food-veg')).toMatchObject({
      state: 'part',
      amount: { have: 8, need: 16, unit: 'kg' },
    });
    expect(slot(stateWith({ items: [veg({ quantity: 40, packGrams: 400 })] }), 'chk-food-veg')?.state).toBe('have');
    // a cellar full of one thing does not feed anybody for ten days
    expect(prepOutlook(stateWith({ items: [veg({ quantity: 900 })] }), settings, 4, TODAY).foodDays).toBe(2.9);
  });

  it('lets parts add up, and a tick say that it is complete', () => {
    const fire = (patch: Partial<PreppingState>) =>
      prepOutlook(stateWith(patch), settings, 2, TODAY)
        .areas.flatMap((a) => a.slots)
        .find((s) => s.id === 'chk-fire-safety')?.state;
    expect(fire({ checkedIds: ['chk-fire-safety:smoke'] })).toBe('part');
    expect(fire({ checkedIds: ['smoke', 'extinguisher', 'co'].map((id) => `chk-fire-safety:${id}`) })).toBe('have');
    expect(fire({ checkedIds: ['chk-fire-safety:smoke', 'chk-fire-safety'] })).toBe('have');
  });

  it('leaves out what the household does not need, unless it is there', () => {
    const skippedIds = ['chk-pet-food', 'chk-food-protein'];
    const outlook = prepOutlook(stateWith({ skippedIds, items: [meals(12)] }), settings, 4, TODAY);
    expect(outlook).toMatchObject({ total: BUILTIN_PREP_CHECKLIST_COUNT - 2, foodDays: 10 });
    const fish = item({ id: 'fish', slotId: 'chk-food-protein', name: 'Thunfisch' });
    expect(prepOutlook(stateWith({ skippedIds, items: [fish] }), settings, 4, TODAY).total).toBe(BUILTIN_PREP_CHECKLIST_COUNT - 1);
  });

  it('has nothing left to do when everything is there', () => {
    const outlook = prepOutlook(stateWith({ checkedIds: BUILTIN_PREP_SLOTS.map((s) => s.id) }), settings, 2, TODAY);
    expect(outlook.areas.every((a) => a.state === 'have')).toBe(true);
    expect(nextPrepStep(outlook)).toBeNull();
    expect(nextPrepSlot(outlook)).toBeNull();
  });
});

describe('places and practice run', () => {
  it('points every guide step to a place that exists', () => {
    const slots = new Set(BUILTIN_PREP_SLOTS.map((s) => s.id));
    const spots = Object.keys(defaultPreppingState().plan);
    for (const place of getPrepScenarios('de').flatMap((s) => s.steps.flatMap((step) => step.at)))
      expect('spot' in place ? spots.includes(place.spot) : slots.has(place.slot)).toBe(true);
  });

  it('finds the room in the words of the household, or says nothing', () => {
    expect(roomOfText('Keller links neben der Waschmaschine')).toBe('cellar');
    expect(roomOfText('Flur EG im Schrank, neben dem Bad')).toBe('hall');
    expect(roomOfText('Red emergency binder in the study')).toBe('study');
    expect(roomOfText('hinter der blauen Klappe')).toBeUndefined();
    expect(roomOfSpot('meetingPointNear', 'Spielplatz')).toBe('near');
    expect(roomOfSpot('meetingPointFar', '')).toBeUndefined();
    expect(roomOfPlace({ location: 'pantry' })).toBe('kitchen');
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

describe('food without a pair of scales', () => {
  it('knows packs, litres and what is printed on them', () => {
    expect(gramsOf(item({ quantity: 6, unit: 'Dosen', packGrams: 400 }))).toBe(2400);
    expect(gramsOf(item({ quantity: 2, unit: 'L' }))).toBe(2000);
    expect(gramsOf(item({ quantity: 2, unit: 'Pack' }))).toBe(1000);
    expect(parsePackGrams('500 g')).toBe(500);
    expect(parsePackGrams('1,5 l')).toBe(1500);
    expect(parsePackGrams('6 x 200 ml')).toBe(1200);
    expect(parsePackGrams('10 Stück')).toBeUndefined();
  });

  it('sorts old supplies by their name and leaves chosen ones alone', () => {
    const old = (name: string) => foodSlotOf({ slotId: 'chk-food-staples', name });
    expect(old('Konserven (Eintöpfe, Bohnen, Gemüse)')).toBe('chk-food-meals');
    expect(old('H-Milch & Haferdrink')).toBe('chk-food-milk');
    expect(old('Nudeln')).toBe('chk-food-grain');
    expect(old('Rapsöl')).toBe('chk-food-fat');
    expect(old('Erdnüsse')).toBe('chk-food-fruit');
    expect(old('Irgendwas')).toBe('chk-food-meals');
    expect(foodSlotOf({ slotId: 'chk-food-veg', name: 'Nudelsalat' })).toBe('chk-food-veg');
  });
});

describe('stored data from before', () => {
  it('turns ticks on the two old food points into the groups they covered', () => {
    expect(sanitizePreppingState({ checkedIds: ['chk-food-cold', 'chk-grab-bag'] }).checkedIds).toEqual([
      'chk-food-veg',
      'chk-food-fruit',
      'chk-food-milk',
      'chk-grab-bag',
    ]);
    const beside = { items: [item({ slotId: 'chk-food-cold' })], checkedIds: ['chk-food-cold'] };
    expect(sanitizePreppingState(beside).checkedIds).toEqual([]);
  });

  it('takes over the old switches and starts with the days', () => {
    const old = sanitizePreppingSettings({ features: { checklist: false }, featureOrder: ['dashboard', 'checklist'] });
    expect(old.features).toEqual({ stock: false, list: false });
    expect(old.featureOrder).toEqual(['stock', 'list', 'emergency']);
    expect(sanitizePreppingSettings({ featureOrder: ['emergency', 'stock'] }).featureOrder).toEqual(['emergency', 'stock', 'list']);
  });

  it('keeps only a real practice date', () => {
    expect(sanitizePreppingState({ drilledOn: '2026-12-01' }).drilledOn).toBe('2026-12-01');
    expect(sanitizePreppingState({ drilledOn: 'gestern' })).not.toHaveProperty('drilledOn');
  });
});

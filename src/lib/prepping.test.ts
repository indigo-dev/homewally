import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import { BUILTIN_PREP_CHECKLIST_COUNT, getPrepGuideChecklist, getPrepScenarios } from './preppingCatalog';

async function load() {
  vi.stubGlobal('localStorage', fakeStorage());
  vi.resetModules();
  return import('./prepping');
}

const TODAY = new Date(2026, 11, 10); // 2026-12-10

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe('prepping store & calculations', () => {
  it('computes recommended water, stocked litres (L & mL), slot evaluations and unified readiness', async () => {
    const p = await load();
    expect(p.recommendedWaterLitres(4, 10)).toBe(80);
    expect(p.recommendedWaterLitres(0, 10)).toBe(20);

    const items = [
      {
        id: 'w1',
        slotId: 'chk-water-store',
        name: 'Wasser Kisten',
        category: 'water' as const,
        quantity: 40,
        target: 80,
        unit: 'L',
        location: 'cellar' as const,
        expiresAt: '2026-12-20', // soon (10 days)
        createdAt: 1,
      },
      {
        id: 'w2',
        slotId: 'chk-water-store',
        name: 'Not-Beutel',
        category: 'water' as const,
        quantity: 2000,
        target: 2000,
        unit: 'ml',
        location: 'backpack' as const,
        expiresAt: '2026-12-01', // expired (-9 days)
        createdAt: 2,
      },
      {
        id: 'f1',
        slotId: 'chk-food-staples',
        name: 'Konserven',
        category: 'food' as const,
        quantity: 12,
        target: 12,
        unit: 'Dosen',
        location: 'pantry' as const,
        expiresAt: '2028-06-01', // fresh
        createdAt: 3,
      },
    ];

    expect(p.stockedWaterLitres(items, TODAY)).toBe(40);
    expect(
      p.stockedWaterLitres(
        [
          { ...items[0], unit: 'Flaschen' },
          { ...items[1], expiresAt: undefined },
        ],
        TODAY,
      ),
    ).toBe(2);
    expect(p.expiryStatusOf(items[0], TODAY, 30)).toBe('soon');
    expect(p.expiryStatusOf(items[1], TODAY, 30)).toBe('expired');
    expect(p.expiryStatusOf(items[2], TODAY, 30)).toBe('ok');
    expect(p.daysUntilExpiry('2026-12-20', TODAY)).toBe(10);
    expect(p.daysUntilExpiry('2026-12-01', TODAY)).toBe(-9);

    // Slot evaluation: water slot not OK (40/80 L + expired item), staples slot OK (12/12, fresh)
    const waterEv = p.evaluatePrepSlot(
      { id: 'chk-water-store', category: 'water', kind: 'supply' },
      items.slice(0, 2),
      false,
      80,
      TODAY,
      30,
    );
    expect(waterEv.ok).toBe(false);
    expect(waterEv.pct).toBe(50);
    expect(waterEv.expiredCount).toBe(1);
    expect(waterEv.soonCount).toBe(1);

    const foodEv = p.evaluatePrepSlot({ id: 'chk-food-staples', category: 'food', kind: 'supply' }, [items[2]], false, 80, TODAY, 30);
    expect(foodEv.ok).toBe(true);
    expect(foodEv.pct).toBe(100);

    // Unified readiness counts both auto-fulfilled item slots (chk-food-staples) and manual checked slots (chk-radio-crank)
    const state = { ...p.defaultPreppingState(), items, checkedIds: ['chk-radio-crank'] };
    const summary = p.computeReadiness(state, p.defaultPreppingSettings(), 4, TODAY);
    expect(summary.waterLitres).toBe(40);
    expect(summary.waterTargetLitres).toBe(80);
    expect(summary.waterDays).toBe(5);
    expect(summary.expiredCount).toBe(1);
    expect(summary.soonCount).toBe(1);
    expect(summary.lowCount).toBe(1);
    expect(summary.checklistDone).toBe(2);
    expect(summary.checklistTotal).toBe(BUILTIN_PREP_CHECKLIST_COUNT);
    const exp = p.expiringItems(items, TODAY, 30);
    expect(exp.map((i) => i.id)).toEqual(['w2', 'w1']);
  });

  it('manages slot notes, custom slots with sub-items and cascading deletion', async () => {
    const p = await load();
    p.setPrepSlotNote('chk-light-led', { location: 'kitchen', note: 'Flurschrank oben' });
    expect(p.preppingStore.get().slotNotes?.['chk-light-led']).toEqual({
      location: 'kitchen',
      note: 'Flurschrank oben',
    });

    // Clearing both fields removes the slotNotes entry completely
    p.setPrepSlotNote('chk-light-led', { location: undefined, note: '' });
    expect(p.preppingStore.get().slotNotes).toBeUndefined();

    const customId = p.addCustomCheck('Tierfutter-Vorrat', 'food', 'supply', 'Trockenfutter 10 Tage');
    expect(customId).toBeTruthy();
    const item = p.newPrepItem('food', customId!);
    item.name = 'Hundefutter';
    item.quantity = 2;
    item.target = 4;
    p.upsertPrepItem(item);

    p.adjustPrepItemQuantity(item.id, 2);
    expect(p.preppingStore.get().items.find((i) => i.id === item.id)?.quantity).toBe(4);

    // Removing the custom slot also removes its linked items and slotNotes
    p.setPrepSlotNote(customId!, { location: 'garage' });
    p.removeCustomCheck(customId!);
    expect(p.preppingStore.get().customChecklist).toHaveLength(0);
    expect(p.preppingStore.get().items).toHaveLength(0);
    expect(p.preppingStore.get().slotNotes).toBeUndefined();
  });

  it('expands expiring items into calendar events when showInCalendar and checklist are enabled', async () => {
    const p = await load();
    p.upsertPrepItem({
      id: 'exp-1',
      slotId: 'chk-food-cold',
      name: 'H-Milch',
      category: 'food',
      quantity: 4,
      target: 6,
      unit: 'L',
      location: 'pantry',
      expiresAt: '2026-12-15',
      createdAt: 1,
    });
    const range = { start: new Date(2026, 11, 1), end: new Date(2026, 11, 31) };
    const events = p.expandPreppingEvents(p.preppingStore.get(), { ...p.defaultPreppingSettings(), showInCalendar: true }, range);
    expect(events).toHaveLength(1);
    const hiddenChecklist = p.defaultPreppingSettings();
    hiddenChecklist.features.checklist = false;
    expect(p.expandPreppingEvents(p.preppingStore.get(), hiddenChecklist, range)).toEqual([]);
    expect(events[0].allDay).toBe(true);
    expect(events[0].sourceModuleId).toBe('prepping');
    expect(events[0].title).toContain('H-Milch');

    const disabled = p.expandPreppingEvents(p.preppingStore.get(), { ...p.defaultPreppingSettings(), showInCalendar: false }, range);
    expect(disabled).toEqual([]);
  });

  it('sanitizes malformed stored payloads gracefully', async () => {
    const p = await load();
    p.preppingStore.restore({
      items: [{ id: 'ok', name: 'Wasser', category: 'bogus', quantity: -5, target: 0, location: 'mars' }, { bad: true }],
      checkedIds: ['chk-water-store', 42],
      slotNotes: { 'chk-light-led': { location: 'kitchen', note: '  Regal  ' }, empty: { note: '   ' } },
      plan: { meetingPointNear: 'Park', contacts: [{ id: 'c1', name: 'Oma', phone: '123' }, { invalid: true }] },
    });
    const st = p.preppingStore.get();
    expect(st.items).toHaveLength(1);
    expect(st.items[0].category).toBe('food');
    expect(st.items[0].slotId).toBe('chk-food-staples');
    expect(st.items[0].location).toBe('pantry');
    expect(st.items[0].quantity).toBe(0);
    expect(st.items[0].target).toBe(1);
    expect(st.checkedIds).toEqual(['chk-water-store']);
    expect(st.slotNotes).toEqual({ 'chk-light-led': { location: 'kitchen', note: 'Regal' } });
    expect(st.plan.meetingPointNear).toBe('Park');
    expect(st.plan.contacts).toHaveLength(1);

    p.preppingSettingsStore.restore({ targetDays: 99, householdOverride: -3, expiryWarnDays: 5, showInCalendar: 'yes' });
    expect(p.preppingSettingsStore.get()).toEqual({
      targetDays: 30,
      householdOverride: 0,
      expiryWarnDays: 7,
      showInCalendar: true,
      features: { checklist: true },
      featureOrder: ['dashboard', 'checklist'],
    });

    p.preppingSettingsStore.restore({ targetDays: 'bad', householdOverride: 'bad', expiryWarnDays: null });
    expect(p.preppingSettingsStore.get()).toEqual(p.defaultPreppingSettings());

    // Feature order & toggles sanitize cleanly and dashboard stays Basic
    p.preppingSettingsStore.restore({
      features: { checklist: true },
      featureOrder: ['checklist', 'bogus'],
    });
    const custom = p.preppingSettingsStore.get();
    expect(custom.featureOrder).toEqual(['checklist', 'dashboard']);
    expect(p.enabledPreppingFeatures(custom)).toEqual(['checklist', 'dashboard']);
    expect(p.defaultPreppingFeature(custom)).toBe('checklist');
  });

  it('provides complete bilingual scenarios and 18 BBK checklist slots across 5 G5 groups', () => {
    const deScenarios = getPrepScenarios('de');
    const enScenarios = getPrepScenarios('en');
    expect(deScenarios.map((s) => s.id)).toEqual(enScenarios.map((s) => s.id));
    expect(deScenarios[0].id).toBe('blackout');
    for (const sc of [...deScenarios, ...enScenarios]) {
      expect(sc.immediateSteps.length).toBeGreaterThanOrEqual(4);
      expect(sc.tricks.length).toBeGreaterThanOrEqual(2);
      expect(sc.warnings.length).toBeGreaterThanOrEqual(2);
    }

    const deChecks = getPrepGuideChecklist('de');
    const enChecks = getPrepGuideChecklist('en');
    expect(deChecks.length).toBe(BUILTIN_PREP_CHECKLIST_COUNT);
    expect(deChecks.length).toBe(18);
    expect(enChecks.map((c) => c.id)).toEqual(deChecks.map((c) => c.id));
    expect(enChecks.map((c) => c.kind)).toEqual(deChecks.map((c) => c.kind));
  });

  it('groups supply items into 5 G5 groups, by room and by status with stable ordering', async () => {
    const p = await load();
    expect(p.groupOfCategory('water')).toBe('foodWater');
    expect(p.groupOfCategory('food')).toBe('foodWater');
    expect(p.groupOfCategory('light')).toBe('lightPower');
    expect(p.groupOfCategory('radio')).toBe('lightPower');
    expect(p.groupOfCategory('power')).toBe('lightPower');
    expect(p.groupOfCategory('cooking')).toBe('heatTools');
    expect(p.groupOfCategory('tools')).toBe('heatTools');
    expect(p.groupOfCategory('firstAid')).toBe('careHealth');
    expect(p.groupOfCategory('familyCare')).toBe('careHealth');
    expect(p.groupOfCategory('hygiene')).toBe('careHealth');
    expect(p.groupOfCategory('documents')).toBe('docsGrab');
    expect(p.groupOfCategory('grabBag')).toBe('docsGrab');

    const items = [
      {
        id: '1',
        slotId: 'chk-water-store',
        name: 'Wasser',
        category: 'water' as const,
        quantity: 20,
        target: 40,
        unit: 'L',
        location: 'cellar' as const,
        createdAt: 1,
      },
      {
        id: '2',
        slotId: 'chk-food-staples',
        name: 'Konserven',
        category: 'food' as const,
        quantity: 8,
        target: 8,
        unit: 'x',
        location: 'pantry' as const,
        expiresAt: '2026-12-15',
        createdAt: 2,
      },
      {
        id: '3',
        slotId: 'chk-power-bank',
        name: 'Powerbank',
        category: 'power' as const,
        quantity: 2,
        target: 2,
        unit: 'x',
        location: 'kitchen' as const,
        createdAt: 3,
      },
      {
        id: '4',
        slotId: 'chk-cooking-stove',
        name: 'Gaskocher',
        category: 'cooking' as const,
        quantity: 1,
        target: 1,
        unit: 'x',
        location: 'cellar' as const,
        createdAt: 4,
      },
      {
        id: '5',
        slotId: 'chk-firstaid-kit',
        name: 'Verbandkasten',
        category: 'firstAid' as const,
        quantity: 1,
        target: 1,
        unit: 'x',
        location: 'backpack' as const,
        createdAt: 5,
      },
      {
        id: '6',
        slotId: 'chk-hygiene-kit',
        name: 'Seife',
        category: 'hygiene' as const,
        quantity: 1,
        target: 2,
        unit: 'x',
        location: 'pantry' as const,
        createdAt: 6,
      },
    ];

    const byGroup = p.groupPrepItemsByGroup(items, 'de');
    expect(byGroup.map((g) => g.group)).toEqual(['foodWater', 'lightPower', 'heatTools', 'careHealth']);
    expect(byGroup[0].items.map((i) => i.id)).toEqual(['2', '1']);
    expect(byGroup[1].items.map((i) => i.id)).toEqual(['3']);
    expect(byGroup[2].items.map((i) => i.id)).toEqual(['4']);
    expect(byGroup[3].items.map((i) => i.id)).toEqual(['6', '5']);

    const byLoc = p.groupPrepItemsByLocation(items, 'de');
    expect(byLoc.map((g) => g.location)).toEqual(['pantry', 'cellar', 'kitchen', 'backpack']);

    const byStatus = p.groupPrepItemsByStatus(items, TODAY, 30, 'de');
    expect(byStatus.map((g) => g.status)).toEqual(['expiring', 'low', 'ok']);
    expect(byStatus[0].items.map((i) => i.id)).toEqual(['2']);
    expect(byStatus[1].items.map((i) => i.id)).toEqual(['6', '1']);
    expect(byStatus[2].items.map((i) => i.id)).toEqual(['4', '3', '5']);
  });

  it('links prepping supplies to shopping, tracks bought check-offs, and restocks stock cleanly', async () => {
    const p = await load();
    const { registerShoppingSink } = await import('../modules/shoppingProviders');
    const list = new Map<string, number>();
    const checkedCbs = new Set<(id: string, qty: number) => void>();
    const restoredCbs = new Set<(id: string, qty: number) => void>();

    registerShoppingSink({
      moduleId: 'shopping',
      acceptsExternal: () => true,
      addItem: (id, qty = 1) => {
        list.set(id, (list.get(id) ?? 0) + qty);
        return true;
      },
      removeItem: (id) => {
        list.delete(id);
        return true;
      },
      isOnList: (id) => list.has(id),
      resolveItemId: (name) => (name.toLowerCase().includes('milch') ? 'milk' : null),
      onItemChecked: (cb) => {
        checkedCbs.add(cb);
        return () => checkedCbs.delete(cb);
      },
      onItemRestored: (cb) => {
        restoredCbs.add(cb);
        return () => restoredCbs.delete(cb);
      },
    });

    const milk = {
      id: 'p-milk',
      slotId: 'chk-food-cold',
      name: 'H-Milch / Pflanzendrink',
      category: 'food' as const,
      quantity: 2,
      target: 8,
      unit: 'L',
      location: 'pantry' as const,
      createdAt: 1,
    };
    const radio = {
      id: 'p-radio',
      slotId: 'chk-radio-crank',
      name: 'Notfallradio',
      category: 'radio' as const,
      quantity: 0,
      target: 1,
      unit: '×',
      location: 'backpack' as const,
      createdAt: 2,
    };
    p.upsertPrepItem(milk);
    p.upsertPrepItem(radio);

    expect(p.suggestedRestockQty(milk)).toBe(6);
    expect(p.itemsNeedingRestock([milk, radio], TODAY, 30, 'de').map((i) => i.id)).toEqual(['p-milk', 'p-radio']);

    const addedMilk = p.addPrepItemToShopping(milk);
    expect(addedMilk).toEqual({ shoppingItemId: 'milk', qty: 6 });
    expect(p.isPrepItemOnShoppingList(milk)).toBe(true);

    const addedRadio = p.addPrepItemToShopping(radio);
    expect(addedRadio).toEqual({ shoppingItemId: 'ext:prepping:p-radio', qty: 1 });
    expect(p.isPrepItemOnShoppingList(radio)).toBe(true);

    // Simulate checking off milk in Shopping -> pending restock recorded
    list.delete('milk');
    checkedCbs.forEach((cb) => cb('milk', 6));
    expect(p.preppingStore.get().shoppingLinks?.['p-milk']?.boughtQty).toBe(6);
    expect(p.preppingStore.get().shoppingLinks?.['p-milk']?.boughtAt).toBeTypeOf('number');

    // Undo in Shopping clears bought status
    list.set('milk', 6);
    restoredCbs.forEach((cb) => cb('milk', 6));
    expect(p.preppingStore.get().shoppingLinks?.['p-milk']?.boughtAt).toBeUndefined();

    // Check off again and apply restock to stock -> quantity becomes 2 + 6 = 8
    list.delete('milk');
    checkedCbs.forEach((cb) => cb('milk', 6));
    expect(p.applyBoughtRestock('p-milk')).toBe(true);
    expect(p.preppingStore.get().items.find((i) => i.id === 'p-milk')?.quantity).toBe(8);
    expect(p.preppingStore.get().shoppingLinks?.['p-milk']).toBeUndefined();

    // Removing radio from shopping clears link and omits empty shoppingLinks
    expect(p.removePrepItemFromShopping(radio)).toBe(true);
    expect(p.isPrepItemOnShoppingList(radio)).toBe(false);
    expect(p.preppingStore.get().shoppingLinks).toBeUndefined();
  });
});

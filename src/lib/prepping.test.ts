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
  it('computes recommended water, stocked litres (L & mL), supply gaps and expiry status', async () => {
    const p = await load();
    expect(p.recommendedWaterLitres(4, 10)).toBe(80);
    expect(p.recommendedWaterLitres(0, 10)).toBe(20);

    const items = [
      {
        id: 'w1',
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

    const state = { ...p.defaultPreppingState(), items, checkedIds: ['chk-water', 'chk-radio'] };
    const summary = p.computeReadiness(state, p.defaultPreppingSettings(), 4, BUILTIN_PREP_CHECKLIST_COUNT, TODAY);
    expect(summary.waterLitres).toBe(40);
    expect(summary.waterTargetLitres).toBe(80);
    expect(summary.waterDays).toBe(5);
    expect(summary.expiredCount).toBe(1);
    expect(summary.soonCount).toBe(1);
    expect(summary.lowCount).toBe(1);
    const exp = p.expiringItems(items, TODAY, 30);
    expect(exp.map((i) => i.id)).toEqual(['w2', 'w1']);
  });

  it('adds targets without imaginary stock or dates, adjusts quantities and prunes removed members', async () => {
    const p = await load();
    p.addStarterSupplyKit(3, 10, 'de');
    const items = p.preppingStore.get().items;
    expect(items.length).toBeGreaterThanOrEqual(8);
    const water = items.find((i) => i.category === 'water')!;
    expect(water.target).toBe(60); // 3 persons × 10 days × 2 L

    expect(items.every((item) => item.quantity === 0 && !item.expiresAt)).toBe(true);
    const prevQty = water.quantity;
    p.adjustPrepItemQuantity(water.id, 6);
    expect(p.preppingStore.get().items.find((i) => i.id === water.id)?.quantity).toBe(prevQty + 6);

    // Checklist assignment & member pruning
    p.assignBuiltInCheck('chk-water', 'm1');
    p.addCustomCheck('Ersatzschlüssel prüfen', 'tools', 'm1');
    expect(p.preppingStore.get().checklistAssignees['chk-water']).toBe('m1');
    expect(p.preppingStore.get().customChecklist[0].memberId).toBe('m1');

    p.prunePreppingMember('m1');
    expect(p.preppingStore.get().checklistAssignees['chk-water']).toBeUndefined();
    expect(p.preppingStore.get().customChecklist[0].memberId).toBeUndefined();
  });

  it('expands expiring items into calendar events when showInCalendar is enabled', async () => {
    const p = await load();
    p.upsertPrepItem({
      id: 'exp-1',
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
    const hiddenInventory = p.defaultPreppingSettings();
    hiddenInventory.features.inventory = false;
    expect(p.expandPreppingEvents(p.preppingStore.get(), hiddenInventory, range)).toEqual([]);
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
      checkedIds: ['chk-water', 42],
      plan: { meetingPointNear: 'Park', contacts: [{ id: 'c1', name: 'Oma', phone: '123' }, { invalid: true }] },
    });
    const st = p.preppingStore.get();
    expect(st.items).toHaveLength(1);
    expect(st.items[0].category).toBe('food');
    expect(st.items[0].location).toBe('pantry');
    expect(st.items[0].quantity).toBe(0);
    expect(st.items[0].target).toBe(1);
    expect(st.checkedIds).toEqual(['chk-water']);
    expect(st.plan.meetingPointNear).toBe('Park');
    expect(st.plan.contacts).toHaveLength(1);

    p.preppingSettingsStore.restore({ targetDays: 99, householdOverride: -3, expiryWarnDays: 5, showInCalendar: 'yes' });
    expect(p.preppingSettingsStore.get()).toEqual({
      targetDays: 30,
      householdOverride: 0,
      expiryWarnDays: 7,
      showInCalendar: true,
      features: { inventory: true, checklist: true },
      featureOrder: ['dashboard', 'inventory', 'checklist'],
    });

    p.preppingSettingsStore.restore({ targetDays: 'bad', householdOverride: 'bad', expiryWarnDays: null });
    expect(p.preppingSettingsStore.get()).toEqual(p.defaultPreppingSettings());

    // Feature order & toggles sanitize cleanly and dashboard stays Basic
    p.preppingSettingsStore.restore({
      features: { inventory: false, checklist: true },
      featureOrder: ['inventory', 'checklist', 'bogus'],
    });
    const custom = p.preppingSettingsStore.get();
    expect(custom.featureOrder).toEqual(['inventory', 'checklist', 'dashboard']);
    expect(p.enabledPreppingFeatures(custom)).toEqual(['checklist', 'dashboard']);
    expect(p.defaultPreppingFeature(custom)).toBe('checklist');
  });

  it('provides complete bilingual scenarios and BBK checklist items', () => {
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
    expect(enChecks.map((c) => c.id)).toEqual(deChecks.map((c) => c.id));
  });

  it('groups supply items by canonical category and keeps order stable when quantities change', async () => {
    const p = await load();
    const items = [
      { id: 'f2', name: 'Nudeln', category: 'food' as const, quantity: 1, target: 4, unit: 'x', location: 'pantry' as const, createdAt: 1 },
      {
        id: 'w1',
        name: 'Trinkwasser',
        category: 'water' as const,
        quantity: 6,
        target: 20,
        unit: 'L',
        location: 'cellar' as const,
        createdAt: 2,
      },
      {
        id: 'f1',
        name: 'Haferflocken',
        category: 'food' as const,
        quantity: 4,
        target: 4,
        unit: 'x',
        location: 'pantry' as const,
        createdAt: 3,
      },
    ];
    const before = p.groupPrepItemsByCategory(items, 'de');
    expect(before.map((g) => g.category)).toEqual(['water', 'food']);
    expect(before[1].items.map((i) => i.id)).toEqual(['f1', 'f2']);

    // Increasing/decreasing quantity must NOT move items around
    const after = p.groupPrepItemsByCategory(
      items.map((i) => (i.id === 'f2' ? { ...i, quantity: 10 } : i.id === 'f1' ? { ...i, quantity: 0 } : i)),
      'de',
    );
    expect(after.map((g) => g.category)).toEqual(['water', 'food']);
    expect(after[1].items.map((i) => i.id)).toEqual(['f1', 'f2']);
  });

  it('consolidates supply categories into 4 type groups and groups by room and status', async () => {
    const p = await load();
    expect(p.typeGroupOfCategory('water')).toBe('foodWater');
    expect(p.typeGroupOfCategory('food')).toBe('foodWater');
    expect(p.typeGroupOfCategory('power')).toBe('techTools');
    expect(p.typeGroupOfCategory('light')).toBe('techTools');
    expect(p.typeGroupOfCategory('radio')).toBe('techTools');
    expect(p.typeGroupOfCategory('cooking')).toBe('techTools');
    expect(p.typeGroupOfCategory('tools')).toBe('techTools');
    expect(p.typeGroupOfCategory('firstAid')).toBe('careHealth');
    expect(p.typeGroupOfCategory('familyCare')).toBe('careHealth');
    expect(p.typeGroupOfCategory('hygiene')).toBe('careHealth');
    expect(p.typeGroupOfCategory('documents')).toBe('docsGrab');
    expect(p.typeGroupOfCategory('grabBag')).toBe('docsGrab');

    const items = [
      {
        id: '1',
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
        name: 'Seife',
        category: 'hygiene' as const,
        quantity: 1,
        target: 2,
        unit: 'x',
        location: 'pantry' as const,
        createdAt: 6,
      },
    ];

    const byType = p.groupPrepItemsByTypeGroup(items, 'de');
    expect(byType.map((g) => g.group)).toEqual(['foodWater', 'techTools', 'careHealth']);
    expect(byType[0].items.map((i) => i.id)).toEqual(['2', '1']);
    expect(byType[1].items.map((i) => i.id)).toEqual(['4', '3']);
    expect(byType[2].items.map((i) => i.id)).toEqual(['6', '5']);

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

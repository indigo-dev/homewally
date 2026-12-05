import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import {
  SUPPLY_PRESETS,
  addSchoolExam,
  addSchoolSupply,
  expandSchoolExams,
  packHintsForSubjects,
  pruneSchoolExtrasMember,
  schoolExtrasStore,
  schoolShoppingItemId,
  setPackHint,
  setSyncSuppliesToShopping,
  toggleSchoolSupply,
} from './schoolExtras';
import { shopping } from './shopping';
import { getCalendarProviders } from '../modules/calendarProviders';
import { getShoppingCatalogProviders } from '../modules/shoppingProviders';

describe('school extras (supplies, exams & packing hints)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage());
    schoolExtrasStore.set({ supplies: [], exams: [], packHints: {} });
  });

  it('includes vocabulary notebooks in supply presets and exposes needed supplies to Shopping', () => {
    expect(SUPPLY_PRESETS).toContain('vocabA5');
    expect(SUPPLY_PRESETS).toContain('vocabA4');

    const s = addSchoolSupply({ name: 'Vokabelheft A5', detail: 'Englisch', memberId: 'k1', subjectId: 'en' });
    const shopProv = getShoppingCatalogProviders().find((p) => p.moduleId === 'timetable');
    expect(shopProv).toBeDefined();
    expect(shopProv!.getCategories?.().map((c) => c.id)).toEqual(['school']);
    expect(shopProv!.getItems()).toEqual([
      { id: schoolShoppingItemId(s.id), name: 'Vokabelheft A5 (Englisch)', emoji: '📙', cat: 'school', sourceModuleId: 'timetable' },
    ]);

    // Enabling auto-sync pushes needed supplies straight into the Shopping list
    shopping.set({ list: [], custom: [], hidden: [], bought: {} });
    setSyncSuppliesToShopping(true);
    expect(shopping.get().list.some((e) => e.itemId === schoolShoppingItemId(s.id))).toBe(true);

    // Marking as available removes it from both the dynamic Shopping pantry and the synced Shopping list
    toggleSchoolSupply(s.id);
    expect(shopProv!.getItems()).toEqual([]);
    expect(shopping.get().list.some((e) => e.itemId === schoolShoppingItemId(s.id))).toBe(false);
  });

  it('expands exams into Calendar events and prunes deleted members', () => {
    addSchoolExam({ title: 'Mathe: Bruchrechnen', date: '2026-06-12', memberId: 'k1', subjectId: 'math' });
    const events = expandSchoolExams(schoolExtrasStore.get().exams, { start: new Date(2026, 5, 1), end: new Date(2026, 6, 1) });
    expect(events).toHaveLength(1);
    expect(events[0].memberIds).toEqual(['k1']);
    expect(events[0].sourceModuleId).toBe('timetable');
    expect(getCalendarProviders().some((p) => p.moduleId === 'timetable')).toBe(true);

    pruneSchoolExtrasMember('k1');
    expect(schoolExtrasStore.get().exams[0].memberId).toBeUndefined();
  });

  it('collects unique packing hints for a school day', () => {
    setPackHint('sport', 'Hallenschuhe & Trinkflasche');
    setPackHint('math', 'Geodreieck');
    expect(packHintsForSubjects(['math', 'math', 'sport', null], schoolExtrasStore.get().packHints)).toEqual([
      'Geodreieck',
      'Hallenschuhe & Trinkflasche',
    ]);
  });
});

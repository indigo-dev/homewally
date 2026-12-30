import { describe, expect, it, vi } from 'vitest';
import { gamesSettingsStore } from '../games/store';
import { TOGGLEABLE_BUILTIN_IDS, miniAppsStore } from '../modules/miniAppsStore';
import { bundledCatalog } from '../wapps/catalog';
import { SIZES, addDashboardPage, addWidget, pagesOf, removeDashboardPage, widgetDef } from './dashboard';
import { packScreens } from '../dashboard/pack';
import { PERSONAS, applyPersona, getPersona } from './personas';

describe('persona templates', () => {
  it('defines 8 curated personas with valid widget sizes (18 cells, or empty for From Scratch)', () => {
    expect(PERSONAS).toHaveLength(8);
    for (const p of PERSONAS) {
      let cells = 0;
      for (const [type, size] of p.layout) {
        const def = widgetDef(type);
        expect(def.sizes, `${p.id}: ${type} should allow size ${size}`).toContain(size);
        cells += SIZES[size].w * SIZES[size].h;
      }
      expect(cells, `${p.id} should fill 18 cells (or 0 for scratch)`).toBe(p.id === 'scratch' ? 0 : 18);
    }
  });

  it('keeps template dashboards calm: aligned columns, few widgets, no duplicates', () => {
    for (const p of PERSONAS.filter((x) => x.layout.length > 0)) {
      expect(p.layout.length, `${p.id} should stay at 7 widgets or fewer`).toBeLessThanOrEqual(7);
      expect(new Set(p.layout.map(([type]) => type)).size, `${p.id} repeats a widget`).toBe(p.layout.length);
      expect(
        p.layout.slice(0, 2).map(([type]) => type),
        p.id,
      ).toEqual(['clock', 'weather']);
      // Every widget starts on one of three shared column lines and the grid has no holes.
      const boxes = p.layout.map(([, size]) => SIZES[size]);
      const [screen, ...more] = packScreens(boxes, 6, 3);
      expect(more, `${p.id} should fit one tablet screen`).toHaveLength(0);
      for (const { index, cell } of screen.entries) {
        expect(boxes[index].w, `${p.id}: ${p.layout[index][0]} breaks the column width`).toBe(2);
        expect(cell.x % 2, `${p.id}: ${p.layout[index][0]} breaks the column grid`).toBe(0);
      }
    }
  });

  it('applies content only (mini-app flags, games flag, dashboard layout) without overwriting the user style or theme', () => {
    const updateSettings = vi.fn();
    applyPersona('study', updateSettings);

    expect(updateSettings).toHaveBeenCalledWith({
      schoolEnabled: false,
    });
    expect(miniAppsStore.get().builtInEnabled.study).toBe(true);
    expect(miniAppsStore.get().builtInEnabled.departures).toBe(true);
    expect(miniAppsStore.get().builtInEnabled.cycle).toBe(false);
    expect(gamesSettingsStore.get().enabled).toBe(false);
    expect(pagesOf()[0].widgets.some((w) => w.type === 'study')).toBe(true);
  });

  it('supports All In (every built-in & bundled Wapp enabled) and From Scratch (core only, zero widgets)', () => {
    const updateSettings = vi.fn();
    applyPersona('allIn', updateSettings);

    expect(updateSettings).toHaveBeenCalledWith({ schoolEnabled: true });
    expect(gamesSettingsStore.get().enabled).toBe(true);
    for (const id of TOGGLEABLE_BUILTIN_IDS) {
      expect(miniAppsStore.get().builtInEnabled[id], `allIn should enable ${id}`).toBe(true);
    }
    expect(miniAppsStore.get().installed.map((m) => m.manifest.id)).toEqual(bundledCatalog.map((c) => c.manifest.id));
    expect(pagesOf()[0].widgets.length).toBeGreaterThan(0);

    updateSettings.mockClear();
    applyPersona('scratch', updateSettings);

    expect(updateSettings).toHaveBeenCalledWith({ schoolEnabled: false });
    expect(gamesSettingsStore.get().enabled).toBe(false);
    for (const id of TOGGLEABLE_BUILTIN_IDS) {
      expect(miniAppsStore.get().builtInEnabled[id], `scratch should disable ${id}`).toBe(false);
    }
    expect(TOGGLEABLE_BUILTIN_IDS).not.toContain('apps');
    expect(miniAppsStore.get().installed).toEqual([]);
    expect(pagesOf()[0].widgets).toEqual([]);
  });

  it('keeps additional dashboard pages intact when applying a template', () => {
    const id = addDashboardPage('Kitchen')!;
    addWidget('timer', 'm', id);
    const kitchen = pagesOf()[1];
    applyPersona('family', vi.fn());
    expect(pagesOf()[1]).toEqual(kitchen);
    expect(pagesOf()[0].widgets.length).toBeGreaterThan(0);
    removeDashboardPage(id);
  });

  it('returns the unified family icon for the default persona', () => {
    expect(getPersona('family').icon).toBe('🧸');
  });
});

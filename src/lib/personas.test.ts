import { describe, expect, it, vi } from 'vitest';
import { gamesSettingsStore } from '../games/store';
import { TOGGLEABLE_BUILTIN_IDS, miniAppsStore } from '../modules/miniAppsStore';
import { bundledCatalog } from '../wapps/catalog';
import { DEFAULT_ROBOT_ACCENT } from './colors';
import { SIZES, addDashboardPage, addWidget, pagesOf, removeDashboardPage, widgetDef } from './dashboard';
import { PERSONAS, applyPersona, getPersona, personaAccent } from './personas';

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

  it('applies style, mini-app flags, games flag, and dashboard layout without overwriting light/dark theme', () => {
    const updateSettings = vi.fn();
    applyPersona('study', updateSettings);

    expect(updateSettings).toHaveBeenCalledWith({
      style: 'clear',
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

    expect(updateSettings).toHaveBeenCalledWith({ style: 'wally', schoolEnabled: true });
    expect(gamesSettingsStore.get().enabled).toBe(true);
    for (const id of TOGGLEABLE_BUILTIN_IDS) {
      expect(miniAppsStore.get().builtInEnabled[id], `allIn should enable ${id}`).toBe(true);
    }
    expect(miniAppsStore.get().installed.map((m) => m.manifest.id)).toEqual(bundledCatalog.map((c) => c.manifest.id));
    expect(pagesOf()[0].widgets.length).toBeGreaterThan(0);

    updateSettings.mockClear();
    applyPersona('scratch', updateSettings);

    expect(updateSettings).toHaveBeenCalledWith({ style: 'minimal', schoolEnabled: false });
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

  it('matches brand colors, unified family icon, and inherits active robotAccent for the Sport persona', () => {
    const family = getPersona('family');
    const focus = getPersona('focus');
    const sport = getPersona('sport');

    expect(family.icon).toBe('🧸');
    expect(family.accent).toBe('#8b5cf6');
    expect(focus.accent).toBe('#9ca3af');
    expect(sport.style).toBe('robot');
    expect(personaAccent(sport)).toBe(DEFAULT_ROBOT_ACCENT);
    expect(personaAccent(sport, { robotAccent: '#22d3ee' })).toBe('#22d3ee');
    expect(personaAccent(family, { robotAccent: '#22d3ee' })).toBe('#8b5cf6');
  });
});

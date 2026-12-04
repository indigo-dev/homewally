import { describe, expect, it, vi } from 'vitest';
import { gamesSettingsStore } from '../games/store';
import { miniAppsStore } from '../modules/miniAppsStore';
import { SIZES, dashboardLayout, widgetDef } from './dashboard';
import { PERSONAS, applyPersona } from './personas';

describe('persona templates', () => {
  it('defines 6 curated personas with valid widget sizes that pack cleanly into 18 cells', () => {
    expect(PERSONAS).toHaveLength(6);
    for (const p of PERSONAS) {
      let cells = 0;
      for (const [type, size] of p.layout) {
        const def = widgetDef(type);
        expect(def.sizes, `${p.id}: ${type} should allow size ${size}`).toContain(size);
        cells += SIZES[size].w * SIZES[size].h;
      }
      expect(cells, `${p.id} should fill 18 cells (6x3)`).toBe(18);
    }
  });

  it('applies style, theme, mini-app flags, games flag, and dashboard layout', () => {
    const updateSettings = vi.fn();
    applyPersona('study', updateSettings);

    expect(updateSettings).toHaveBeenCalledWith({
      style: 'clear',
      theme: 'auto',
      schoolEnabled: false,
    });
    expect(miniAppsStore.get().builtInEnabled.study).toBe(true);
    expect(miniAppsStore.get().builtInEnabled.departures).toBe(true);
    expect(miniAppsStore.get().builtInEnabled.cycle).toBe(false);
    expect(gamesSettingsStore.get().enabled).toBe(false);
    expect(dashboardLayout.get().some((w) => w.type === 'study')).toBe(true);
  });
});

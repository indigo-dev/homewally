import { describe, expect, it, vi } from 'vitest';
import { gamesSettingsStore } from '../games/store';
import { miniAppsStore } from '../modules/miniAppsStore';
import { DEFAULT_ROBOT_ACCENT } from './colors';
import { SIZES, dashboardLayout, widgetDef } from './dashboard';
import { PERSONAS, applyPersona, getPersona, personaAccent } from './personas';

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
    expect(dashboardLayout.get().some((w) => w.type === 'study')).toBe(true);
  });

  it('matches brand colors and inherits active robotAccent for the Sport persona', () => {
    const family = getPersona('family');
    const focus = getPersona('focus');
    const sport = getPersona('sport');

    expect(family.accent).toBe('#8b5cf6');
    expect(focus.accent).toBe('#9ca3af');
    expect(sport.style).toBe('robot');
    expect(personaAccent(sport)).toBe(DEFAULT_ROBOT_ACCENT);
    expect(personaAccent(sport, { robotAccent: '#22d3ee' })).toBe('#22d3ee');
    expect(personaAccent(family, { robotAccent: '#22d3ee' })).toBe('#8b5cf6');
  });
});

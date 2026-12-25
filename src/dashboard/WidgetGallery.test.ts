import { describe, expect, it } from 'vitest';
import { WIDGETS } from '../lib/dashboard';
import type { MiniAppsState } from '../modules/miniAppsStore';
import { buildGallerySections } from './WidgetGallery';

const EMPTY_MINI_APPS: MiniAppsState = {
  builtInEnabled: {},
  installed: [],
};

describe('buildGallerySections', () => {
  it('places Core sections first and follows the exact Mini-Apps order afterwards', () => {
    const sections = buildGallerySections({
      order: ['weather', 'shopping', 'birthdays', 'pinboard', 'games', 'frame', 'timetable'],
      schoolEnabled: true,
      gamesEnabled: true,
      miniApps: EMPTY_MINI_APPS,
      lang: 'de',
      hasBattery: false,
    });

    expect(sections.map((s) => s.id)).toEqual([
      'core-general',
      'core-calendar',
      'core-myday',
      'mod-weather',
      'mod-shopping',
      'mod-birthdays',
      'mod-pinboard',
      'mod-games',
      'mod-frame',
      'mod-timetable',
    ]);
    expect(sections.map((s) => s.iconName)).toEqual([
      'home',
      'calendar',
      'myday',
      'weather',
      'shopping',
      'birthdays',
      'pinboard',
      'games',
      'frame',
      'timetable',
    ]);
  });

  it('lists every size of every weather cockpit widget individually', () => {
    const sections = buildGallerySections({
      order: ['weather'],
      schoolEnabled: true,
      gamesEnabled: true,
      miniApps: EMPTY_MINI_APPS,
      lang: 'de',
      hasBattery: false,
    });

    const weatherSec = sections.find((s) => s.id === 'mod-weather');
    expect(weatherSec).toBeDefined();
    expect(weatherSec!.items.map((i) => i.key)).toEqual([
      'weather:s',
      'weather:m',
      'weather:l',
      'weather:xl',
      'wxHourly:m',
      'wxHourly:l',
      'wxHourly:xl',
      'wxWeek:m',
      'wxWeek:l',
      'wxWeek:xl',
      'wxWind:s',
      'wxPrecip:s',
      'wxAir:s',
      'wxSun:s',
      'wxUv:s',
      'wxQuality:s',
    ]);
    expect(WIDGETS.some((w) => (w.type as string) === 'pollen')).toBe(false);
  });

  it('omits disabled Mini-Apps and includes installed external Mini-Apps with widgets in order', () => {
    const miniApps: MiniAppsState = {
      ...EMPTY_MINI_APPS,
      builtInEnabled: { pinboard: false, frame: false, birthdays: false },
      installed: [
        {
          enabled: true,
          installedAt: 1,
          source: 'bundled',
          grantedPermissions: [],
          manifest: {
            schemaVersion: 1,
            id: 'demo-app',
            name: { de: 'Demo App', en: 'Demo App' },
            icon: '🧪',
            version: '1.0.0',
            entry: 'index.html',
            permissions: [],
            allowedHosts: [],
            widget: {
              title: { de: 'Demo Widget', en: 'Demo Widget' },
              sizes: ['s', 'm'],
            },
          },
        },
      ],
    };

    const sections = buildGallerySections({
      order: ['miniapp:demo-app', 'weather', 'pinboard', 'shopping', 'frame'],
      schoolEnabled: false,
      gamesEnabled: false,
      miniApps,
      lang: 'de',
      hasBattery: false,
    });

    expect(sections.map((s) => s.id)).toEqual([
      'core-general',
      'core-calendar',
      'core-myday',
      'mod-demo-app',
      'mod-weather',
      'mod-shopping',
    ]);
    const demoSec = sections.find((s) => s.id === 'mod-demo-app');
    expect(demoSec!.items.map((i) => i.key)).toEqual(['miniapp:demo-app:s', 'miniapp:demo-app:m']);
  });
});

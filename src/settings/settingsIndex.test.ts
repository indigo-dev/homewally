import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage, t } from '../i18n';
import { SETTINGS_INDEX, searchSettings } from './settingsIndex';
import type { PanelTab } from './settingsTabs';

const files = import.meta.glob<string>(['./*.tsx', './wappPlugins/*.tsx', '../timetable/TimetableSettingsModal.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Rows nobody looks for by name: parts of a login form, repeated Wapp names, or shown only during a connection. */
const NOT_SEARCHABLE = new Set([
  'settings.calendars.davUserLabel',
  'settings.calendars.davPassLabel',
  'miniApps.appSettings',
  'myday.settings.choosePerson',
  'settings.voice.wakeTest.title',
  'titles.reminders',
  'titles.waste',
  'titles.meds',
  'titles.birthdays',
  'titles.training',
]);

const allPages = (tab: PanelTab) =>
  t(tab.startsWith('miniapp:') ? (`nav.${tab.slice(8)}` as 'nav.meds') : (`settings.tabs.${tab}` as 'settings.tabs.device'));
const labels = (query: string, pageName: (tab: PanelTab) => string | undefined = allPages) =>
  searchSettings(query, pageName).map((e) => t(e.label));

afterEach(() => setLanguage('de'));

describe('settings search', () => {
  it('lists every row of the settings pages', () => {
    const indexed = new Set<string>(SETTINGS_INDEX.map((e) => e.label));
    const missing: string[] = [];
    expect(Object.keys(files).length).toBeGreaterThan(10);
    for (const [file, source] of Object.entries(files)) {
      if (file.endsWith('FamilyConnection.tsx')) continue; // its steps depend on the connection
      for (const [, key] of source.matchAll(/<(?:Row|CalendarGroup)\s+label=\{t\('([^']+)'\)\}/g)) {
        if (!indexed.has(key) && !NOT_SEARCHABLE.has(key)) missing.push(key);
      }
    }
    expect(missing, 'Add new settings rows to settingsIndex.ts').toEqual([]);
  });

  it('leads hidden rows to a switch on the same page', () => {
    for (const e of SETTINGS_INDEX) {
      expect(t(e.label), e.label).not.toBe(e.label);
      if (!e.under || e.under === 'prepping.features.stock.title') continue;
      expect(
        SETTINGS_INDEX.some((o) => o.tab === e.tab && o.label === e.under) || ['schoolExtras.tabGrades'].includes(e.under),
        `${e.label} → ${e.under}`,
      ).toBe(true);
    }
  });

  it('finds settings by label, explanation and page', () => {
    setLanguage('de');
    expect(labels('Lautstärke')).toEqual(['Lautstärke']);
    expect(labels('bundesland')[0]).toBe('Bundesland');
    expect(labels('Überraschung')).toContain('Kleine Überraschungen');
    expect(labels('nextcloud').length).toBeGreaterThan(0);
    expect(labels('putzplan kalender')).toEqual(['Im Kalender anzeigen']);
    expect(labels('x')).toEqual([]);
    setLanguage('en');
    expect(labels('volume')).toEqual(['Volume']);
  });

  it('puts hits in the label first and skips pages and platforms that are not there', () => {
    setLanguage('de');
    expect(labels('ruhe').slice(0, 3)).toEqual(['Ruhezeit', 'Ruhe ab', 'Ruhe bis']);
    expect(labels('putzplan kalender', (tab) => (tab === 'miniapp:cleaning' ? undefined : allPages(tab)))).toEqual([]);
    expect(labels('Health Connect')).toEqual([]);
  });
});

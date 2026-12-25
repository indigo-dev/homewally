import { describe, expect, it } from 'vitest';
import { BUILTIN_MINI_APP_DEFS } from '../src/modules/registry';
import { getLanguage, setLanguage } from '../src/i18n';
import { allowed, effective, ids, initialId, matches, newRow, progress, rowsFor, specs, title } from '../docs/wapp-layout/model';
import { groups, highlights, lists, tiles, week } from '../docs/wapp-layout/examples';

describe('Wapp layout examples', () => {
  it('covers the built-in Wapps exactly once in the picker and assigns their layouts', () => {
    // The browser registry omits the native-only launcher. The design includes both platforms.
    const expected = [...new Set([...BUILTIN_MINI_APP_DEFS.map((m) => m.id), 'apps'])].sort();
    expect([...ids].sort()).toEqual(expected);
    expect(
      groups()
        .flatMap(([, items]) => items)
        .sort(),
    ).toEqual(expected);
    for (const [layout, examples] of Object.entries({ list: lists(0), focus: highlights(), gallery: tiles() })) {
      expect(Object.keys(examples).sort()).toEqual(ids.filter((id) => matches(id, layout)).sort());
    }
    expect(ids.filter((id) => matches(id, 'record'))).toEqual(['health', 'cycle', 'pets']);
    expect(initialId('#weather')).toBe('weather');
    expect(initialId('#constructor')).toBe('pinboard');
  });

  it('restricts profiles and does not carry a selection into private records', () => {
    expect(allowed('shopping')).toEqual([]);
    expect(allowed('timetable')).toEqual(['Lina', 'Finn']);
    expect(effective('timetable', 'Mia')).toBe('all');
    expect(effective('timetable', 'Finn')).toBe('Finn');
    expect(effective('health', 'Mia')).toBe('all');
    expect(effective('cycle', 'Mia')).toBe('all');
    expect(effective('weather', 'Mia')).toBe('all');
    expect(effective('pinboard', 'Mia')).toBe('Mia');
  });

  it('keeps household entries visible and counts only the filtered rows', () => {
    expect(newRow('    ', 'all')).toBeUndefined();
    const all = newRow('  Milk ', 'all'),
      a = newRow('Milk', 'Mia'),
      b = newRow('Milk', 'Ben');
    expect(all.label).toBe('Milk');
    const visible = rowsFor([a, b, all], 'Mia');
    expect(visible).toEqual([a, all]);
    expect(progress(visible, new Set([b, all]))).toEqual({ count: 1, total: 2, percent: 50 });
    expect(progress([], new Set())).toEqual({ count: 0, total: 0, percent: 0 });
  });

  it('has a full calendar week and localized examples for both languages', () => {
    const previous = getLanguage();
    try {
      for (const lang of ['en', 'de']) {
        setLanguage(lang);
        for (const id of ids) {
          expect(title(id)).not.toContain('nav.');
          if (specs[id].layout === 'week') {
            const days = week(id);
            expect(days).toHaveLength(7);
            expect(days[2].length).toBeGreaterThan(0);
            for (const row of days.flat()) if (row.owner) expect(allowed(id)).toContain(row.owner);
          }
        }
        expect(lists(0).pinboard.rows[0].label).toBe(lang === 'de' ? 'Blumen gießen' : 'Water the plants');
        expect(highlights().weather.rows[0].meta).toBe(lang === 'de' ? 'Leicht bewölkt' : 'Partly cloudy');
      }
    } finally {
      setLanguage(previous);
    }
  });
});

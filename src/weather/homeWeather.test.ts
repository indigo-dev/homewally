import { beforeAll, expect, it, vi } from 'vitest';
import { buildPreviewWeather } from '../dashboard/previewData';
import { toHomeWeather } from './homeWeather';

// the symbols get absolute addresses, which need the address of the page
beforeAll(() => void vi.stubGlobal('document', { baseURI: 'http://localhost/' }));

const at = new Date(2026, 5, 10, 12, 0);
const data = () => ({ ...buildPreviewWeather(at, 'de').data, fetchedAt: at.getTime() });
const later = (min: number) => new Date(at.getTime() + min * 60_000);

it('offers the current weather and the days ahead', () => {
  const w = toHomeWeather(data(), 'mc-fill', at)!;
  expect(w.now!.temp).toBe(data().current.temp);
  expect(w.days[0]).toMatchObject({ date: '2026-06-10', max: data().days[0].max, min: data().days[0].min });
  expect(w.days[0].icon).toMatchObject({ mask: false, padded: true });
  expect(toHomeWeather(data(), 'material', at)!.days[0].icon.mask).toBe(true);
});

it('keeps the forecast of the day but not an old temperature', () => {
  expect(toHomeWeather(data(), 'mc-fill', later(25))!.now).not.toBeNull();
  const old = toHomeWeather(data(), 'mc-fill', later(120))!;
  expect(old.now).toBeNull();
  expect(old.days.length).toBeGreaterThan(0);
});

it('offers nothing without data for today', () => {
  expect(toHomeWeather(null, 'mc-fill', at)).toBeNull();
  expect(toHomeWeather(data(), 'mc-fill', new Date(2026, 7, 1))).toBeNull();
});

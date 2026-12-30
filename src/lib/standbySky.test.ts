import { expect, it } from 'vitest';
import { standbySky } from './standbySky';

const rgb = (c: string) => c.match(/\d+/g)!.map(Number);
const luminance = (c: string) => {
  const [r, g, b] = rgb(c).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

it('keeps white text readable at every minute', () => {
  for (let m = 0; m < 1440; m++)
    for (const c of Object.values(standbySky(m))) expect(1.05 / (luminance(c) + 0.05), `${m} ${c}`).toBeGreaterThan(4.5);
});

it('blends without jumps, also over midnight', () => {
  for (let m = 0; m < 1440; m++) {
    const a = standbySky(m);
    const b = standbySky(m + 1);
    for (const k of ['top', 'bottom'] as const) rgb(a[k]).forEach((v, i) => expect(Math.abs(v - rgb(b[k])[i])).toBeLessThanOrEqual(3));
  }
});

it('is almost black at night', () => {
  for (const h of [23, 0, 2, 4]) expect(luminance(standbySky(h * 60).bottom)).toBeLessThan(0.01);
});

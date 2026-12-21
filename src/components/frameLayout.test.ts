import { describe, expect, it } from 'vitest';
import { menuInset, tabScrollLeft } from './frameLayout';

describe('Wapp frame', () => {
  it('reveals either end of a resized strip without moving a visible selection', () => {
    expect(tabScrollLeft(0, 160, 400, 280, 120)).toBe(240);
    expect(tabScrollLeft(240, 160, 400, 0, 110)).toBe(0);
    expect(tabScrollLeft(60, 160, 400, 80, 110)).toBe(60);
    expect(tabScrollLeft(60, 160, 400, 100, 140)).toBe(90);
    expect(tabScrollLeft(180, 600, 400, 280, 120)).toBe(0);
  });
  it('keeps the start of an oversized label readable', () => {
    expect(tabScrollLeft(0, 90, 400, 100, 170)).toBe(100);
  });
  it('moves a menu inside either viewport edge and preserves alignment when it fits', () => {
    expect(menuInset(198, 224, 360)).toBe(-38);
    expect(menuInset(358, 224, 360)).toBe(10);
    expect(menuInset(310, 224, 360)).toBe(0);
  });
});

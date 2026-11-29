import { describe, expect, it } from 'vitest';
import { computeClockDrift, resolveFramePresentation } from './frame';

describe('resolveFramePresentation', () => {
  it('honours clockLayout even when no photos are selected', () => {
    expect(resolveFramePresentation({ clockFace: 'a-classic', clockLayout: 'corner' }, 0)).toEqual({
      noPhotos: true,
      layout: 'corner',
      face: 'a-classic',
    });
    expect(resolveFramePresentation({ clockFace: 'a-minimal', clockLayout: 'center' }, 0)).toEqual({
      noPhotos: true,
      layout: 'center',
      face: 'a-minimal',
    });
    expect(resolveFramePresentation({ clockFace: 'd-bold', clockLayout: 'solo' }, 0)).toEqual({
      noPhotos: true,
      layout: 'solo',
      face: 'd-bold',
    });
  });

  it('falls back to d-light when no photos are shown and clockFace is none', () => {
    expect(resolveFramePresentation({ clockFace: 'none', clockLayout: 'corner' }, 0)).toEqual({
      noPhotos: true,
      layout: 'corner',
      face: 'd-light',
    });
    expect(resolveFramePresentation({ clockFace: 'none', clockLayout: 'solo' }, 5)).toEqual({
      noPhotos: true,
      layout: 'solo',
      face: 'd-light',
    });
  });

  it('shows photos with the chosen layout when photos are selected and layout is not solo', () => {
    expect(resolveFramePresentation({ clockFace: 'a-dots', clockLayout: 'corner' }, 3)).toEqual({
      noPhotos: false,
      layout: 'corner',
      face: 'a-dots',
    });
    expect(resolveFramePresentation({ clockFace: 'none', clockLayout: 'center' }, 2)).toEqual({
      noPhotos: false,
      layout: 'center',
      face: 'none',
    });
  });
});

describe('computeClockDrift', () => {
  it('returns null when photos are displayed', () => {
    expect(computeClockDrift('corner', false, 600)).toBeNull();
    expect(computeClockDrift('center', false, 600)).toBeNull();
  });

  it('drifts strictly inward (right and up) in corner mode so the clock never gets closer to screen edges', () => {
    for (let m = 0; m < 120; m++) {
      const d = computeClockDrift('corner', true, m);
      expect(d).not.toBeNull();
      expect(d!.x).toBeGreaterThanOrEqual(0);
      expect(d!.y).toBeLessThanOrEqual(0);
    }
  });

  it('keeps centered drift within safe bounds', () => {
    for (let m = 0; m < 120; m++) {
      const d = computeClockDrift('solo', true, m);
      expect(d).not.toBeNull();
      expect(d!.x).toBeGreaterThanOrEqual(-4);
      expect(d!.x).toBeLessThanOrEqual(4);
      expect(d!.y).toBeGreaterThanOrEqual(-3);
      expect(d!.y).toBeLessThanOrEqual(3);
    }
  });
});

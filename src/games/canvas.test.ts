import { describe, expect, it } from 'vitest';
import { MAX_CANVAS_DPR, MAX_CANVAS_PIXELS, canvasScale, releaseCanvas } from './canvas';

describe('canvas helpers', () => {
  it('returns zero dimensions for non-positive sizes', () => {
    expect(canvasScale(0, 500, 2)).toEqual({ dpr: 1, cw: 0, ch: 0 });
    expect(canvasScale(500, -10, 2)).toEqual({ dpr: 1, cw: 0, ch: 0 });
  });

  it('clamps dpr to [1, MAX_CANVAS_DPR] on moderate canvases', () => {
    expect(canvasScale(600, 400, 0.5)).toEqual({ dpr: 1, cw: 600, ch: 400 });
    expect(canvasScale(600, 400, 3)).toEqual({
      dpr: MAX_CANVAS_DPR,
      cw: 600 * MAX_CANVAS_DPR,
      ch: 400 * MAX_CANVAS_DPR,
    });
  });

  it('caps total backing pixels on large high-DPI tablets (e.g. 2960x1848)', () => {
    const res = canvasScale(1400, 820, 2);
    expect(res.dpr).toBeGreaterThanOrEqual(1);
    expect(res.dpr).toBeLessThan(2);
    expect(res.cw * res.ch).toBeLessThanOrEqual(MAX_CANVAS_PIXELS + 4000);
  });

  it('also limits large CSS viewports at device scale one', () => {
    const { cw, ch } = canvasScale(2960, 1848, 1);
    expect(cw * ch).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);
  });

  it('releases backing store memory cleanly and ignores null', () => {
    const fake = { width: 1920, height: 1080 } as HTMLCanvasElement;
    releaseCanvas(fake);
    expect(fake.width).toBe(0);
    expect(fake.height).toBe(0);
    expect(() => releaseCanvas(null)).not.toThrow();
  });
});

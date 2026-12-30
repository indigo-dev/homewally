import { describe, expect, it } from 'vitest';
import { glideAt, glideMs, glidePath, THROW_SPEED, tiltOf, wavePower, waveReach } from './motion';

const bounds = { minX: 0, maxX: 800, minY: 0, maxY: 400 };

describe('throwing a note', () => {
  it('stays exactly where it was put down slowly', () => {
    expect(glidePath({ x: 100, y: 100 }, { x: THROW_SPEED * 0.9, y: 0 }, bounds)).toEqual([]);
    expect(glidePath({ x: 100, y: 100 }, { x: NaN, y: 0 }, bounds)).toEqual([]);
  });

  it('glides on in the direction of the throw and comes to rest', () => {
    const path = glidePath({ x: 100, y: 100 }, { x: 1, y: 0 }, bounds);
    const end = path.at(-1)!;
    expect(end.x).toBeGreaterThan(250);
    expect(end.x).toBeLessThan(400);
    expect(end.y).toBe(100);
    expect(glideMs(path)).toBeLessThan(1500);
  });

  it('never leaves the board, however hard it is thrown', () => {
    for (const v of [
      { x: 50, y: 30 },
      { x: -50, y: -30 },
    ]) {
      const path = glidePath({ x: 400, y: 200 }, v, bounds);
      expect(path.every((p) => p.x >= 0 && p.x <= 800 && p.y >= 0 && p.y <= 400)).toBe(true);
    }
    const back = glidePath({ x: 700, y: 200 }, { x: 2, y: 0 }, bounds);
    expect(back.at(-1)!.x).toBeLessThan(800);
  });

  it('can be caught anywhere on its way', () => {
    const path = glidePath({ x: 100, y: 100 }, { x: 1, y: 0 }, bounds);
    expect(glideAt(path, 0)).toEqual({ x: 100, y: 100 });
    expect(glideAt(path, 24)!.x).toBeCloseTo((path[1].x + path[2].x) / 2);
    expect(glideAt(path, glideMs(path))).toBeNull();
  });

  it('tilts only a little', () => {
    expect(tiltOf(0.2)).toBeGreaterThan(0);
    expect(Math.abs(tiltOf(-9))).toBe(6);
  });
});

describe('the wave', () => {
  it('reaches near notes earlier and stronger, far ones not at all', () => {
    const near = waveReach(0.75, 150);
    const far = waveReach(0.75, 400);
    expect(near.delay).toBeLessThan(far.delay);
    expect(near.power).toBeGreaterThan(far.power);
    expect(waveReach(0.75, 2000).power).toBe(0);
    expect(wavePower(1, 5000)).toBe(0);
  });
});

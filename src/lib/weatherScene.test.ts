import { describe, expect, it } from 'vitest';
import { mixScene, moodOf, sceneAt, sceneOf } from './weatherScene';

const day = { sunrise: '2026-12-30T08:00', sunset: '2026-12-30T16:00' };
const at = (hhmm: string) => Date.parse(`2026-12-30T${hhmm}`);
const dry = { temp: 12, code: 0, wind: 10, windDir: 270, cloud: 0, dewPoint: 4, visibility: 20_000, rain: 0 };

describe('sceneOf', () => {
  it('shows nothing on the pane in dry, clear weather', () => {
    const s = sceneOf(dry, day, at('12:00'));
    expect(s).toMatchObject({ light: 1, rain: 0, snow: 0, fog: 0, mist: 0, frost: 0, storm: 0, cloud: 0 });
    expect(s.sun).toBeCloseTo(0.5);
  });

  it('rains harder with more millimetres and never snows with it', () => {
    const light = sceneOf({ ...dry, code: 61, rain: 0.2 }, day, at('12:00'));
    const heavy = sceneOf({ ...dry, code: 65, rain: 4 }, day, at('12:00'));
    expect(light.rain).toBeGreaterThan(0);
    expect(heavy.rain).toBeGreaterThan(light.rain);
    expect(heavy.snow).toBe(0);
  });

  it('snows without rain, although snow counts as precipitation', () => {
    const s = sceneOf({ ...dry, code: 73, rain: 1, temp: -3, dewPoint: -5 }, day, at('12:00'));
    expect(s.snow).toBeGreaterThan(0);
    expect(s.rain).toBe(0);
    expect(s.frost).toBeGreaterThan(0.3);
  });

  it('mists up in fog and in damp cold, not in warm damp air', () => {
    expect(sceneOf({ ...dry, code: 45 }, day, at('09:00')).mist).toBe(1);
    expect(sceneOf({ ...dry, temp: 5, dewPoint: 4.5 }, day, at('09:00')).mist).toBe(0.5);
    expect(sceneOf({ ...dry, temp: 20, dewPoint: 19.5 }, day, at('09:00')).mist).toBe(0);
  });

  it('lets a west wind blow to the right and an east wind to the left', () => {
    expect(sceneOf(dry, day, at('12:00')).drift).toBeCloseTo(10);
    expect(sceneOf({ ...dry, windDir: 90 }, day, at('12:00')).drift).toBeCloseTo(-10);
  });

  it('carries the moon through midnight without a jump', () => {
    const late = sceneOf(dry, day, at('23:59'));
    const early = sceneOf(dry, day, at('00:01'));
    expect(late.light).toBe(0);
    expect(Math.abs(late.moon - early.moon)).toBeLessThan(0.01);
  });
});

describe('sceneAt', () => {
  const a = sceneOf(dry, day, at('12:00'));
  const b = sceneOf({ ...dry, code: 65, rain: 4 }, day, at('13:00'));
  it('blends between two hours and stays inside the list', () => {
    expect(sceneAt([a, b], 0.5)?.rain).toBeCloseTo(b.rain / 2);
    expect(sceneAt([a, b], -3)).toEqual(a);
    expect(sceneAt([a, b], 9)).toEqual(b);
    expect(sceneAt([], 0)).toBeNull();
    expect(mixScene(a, b, 1).rain).toBeCloseTo(b.rain);
  });
});

describe('moodOf', () => {
  it('glows around sunset only under an open sky', () => {
    expect(moodOf(dry, true, day, at('15:40'))).toBe('dusk');
    expect(moodOf(dry, true, day, at('12:00'))).toBe('clear');
    expect(moodOf({ code: 63, cloud: 100 }, true, day, at('15:40'))).toBe('rain');
    expect(moodOf({ code: 73, cloud: 100 }, false, day, at('21:00'))).toBe('night');
  });
});

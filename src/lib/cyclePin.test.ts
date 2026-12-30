import { beforeEach, describe, expect, it } from 'vitest';
import { WIPE_DELAY_MS, cyclePinStore, hasPin, pinPause, removePin, requestWipe, sanitizePins, setPin, tryPin } from './cyclePin';

const NOW = 1_800_000_000_000;
beforeEach(() => cyclePinStore.set({}));

describe('cycle PIN', () => {
  it('opens with the right PIN only and never stores it in the clear', () => {
    setPin('mia', '2580');
    expect(tryPin('mia', '2581', NOW)).toBe('wrong');
    expect(tryPin('mia', '2580', NOW)).toBe('ok');
    expect(JSON.stringify(cyclePinStore.get())).not.toContain('2580"');
    expect(hasPin('lena')).toBe(false);
    expect(tryPin('lena', '', NOW)).toBe('ok');
  });

  it('gives two people with the same PIN different entries', () => {
    setPin('mia', '1111');
    setPin('lena', '1111');
    expect(cyclePinStore.get().mia.hash).not.toBe(cyclePinStore.get().lena.hash);
  });

  it('pauses after five wrong entries, longer each time, even for the right PIN', () => {
    setPin('mia', '2580');
    for (let i = 0; i < 4; i++) expect(tryPin('mia', '0000', NOW)).toBe('wrong');
    expect(tryPin('mia', '0000', NOW)).toBe('paused');
    expect(pinPause('mia', NOW)).toBe(30_000);
    expect(tryPin('mia', '2580', NOW + 29_000)).toBe('paused');
    expect(tryPin('mia', '0000', NOW + 30_000)).toBe('paused');
    expect(pinPause('mia', NOW + 30_000)).toBe(60_000);
    expect(tryPin('mia', '2580', NOW + 90_000)).toBe('ok');
    expect(tryPin('mia', '0000', NOW + 90_000)).toBe('wrong');
  });

  it('keeps the pause after a restart and limits it when the clock was set back', () => {
    setPin('mia', '2580');
    for (let i = 0; i < 5; i++) tryPin('mia', '0000', NOW);
    cyclePinStore.reload();
    expect(pinPause('mia', NOW)).toBe(30_000);
    expect(pinPause('mia', NOW - 10 * 24 * 3600_000)).toBe(15 * 60_000);
  });

  it('stops a requested deletion with the right PIN and does not restart the day', () => {
    setPin('mia', '2580');
    requestWipe('mia', NOW);
    requestWipe('mia', NOW + 5000);
    expect(cyclePinStore.get().mia.wipeAt).toBe(NOW + WIPE_DELAY_MS);
    expect(tryPin('mia', '2580', NOW + 6000)).toBe('stopped-wipe');
    expect(cyclePinStore.get().mia.wipeAt).toBeUndefined();
  });

  it('drops damaged entries and removes a PIN', () => {
    expect(sanitizePins({ mia: { salt: 'a', hash: 'x' }, lena: 3 })).toEqual({});
    setPin('mia', '2580');
    removePin('mia');
    expect(cyclePinStore.get()).toEqual({});
  });
});

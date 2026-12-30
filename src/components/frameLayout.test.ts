import { describe, expect, it } from 'vitest';
import {
  menuInset,
  navSwipeSteps,
  PHONE_HEADROOM_LOCK_MS,
  pushTrail,
  steppedWapp,
  stepPhoneHeadroom,
  tabScrollLeft,
  type PhoneHeadroomState,
} from './frameLayout';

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

  it('auto-hides the phone topbar on downward scroll with overflow slack and reveals on upward scroll without bounce', () => {
    const start: PhoneHeadroomState = { hidden: false, lastTop: 0, accum: 0, lockedUntil: 0 };

    // Short container (< 96px overflow) must never hide to prevent resize bounce
    expect(stepPhoneHeadroom(start, 45, 60, 100).hidden).toBe(false);

    // Downward scroll past threshold hides and locks briefly
    const hidden = stepPhoneHeadroom(start, 44, 320, 100);
    expect(hidden.hidden).toBe(true);
    expect(hidden.lockedUntil).toBe(100 + PHONE_HEADROOM_LOCK_MS);

    // Resize feedback during lock window does not flip back
    const duringLock = stepPhoneHeadroom(hidden, 5, 320, 200);
    expect(duringLock.hidden).toBe(true);

    // After lock expires, modest upward scroll reveals topbar again
    const downMore = stepPhoneHeadroom(hidden, 160, 320, 500);
    expect(downMore.hidden).toBe(true);
    const smallUp = stepPhoneHeadroom(downMore, 152, 320, 520);
    expect(smallUp.hidden).toBe(true);
    const revealed = stepPhoneHeadroom(smallUp, 140, 320, 540);
    expect(revealed.hidden).toBe(false);

    // Returning near top also reveals immediately once unlocked
    const reHidden = stepPhoneHeadroom(revealed, 190, 320, 900);
    expect(reHidden.hidden).toBe(true);
    expect(stepPhoneHeadroom(reHidden, 4, 320, 1300).hidden).toBe(false);
  });
});

describe('phone bar swipe and back trail', () => {
  const ids = ['a', 'b', 'c'];

  it('needs a deliberate swipe and moves on with further travel', () => {
    expect([0, 35, -35].map((dx) => navSwipeSteps(dx) + 0)).toEqual([0, 0, 0]);
    expect([-36, -91, -92, 40, 148].map(navSwipeSteps)).toEqual([1, 1, 2, -1, -3]);
  });

  it('steps through the Wapps, wraps around and first returns to the last used one from a core view', () => {
    expect(steppedWapp(ids, 'a', 1, false)).toBe('b');
    expect(steppedWapp(ids, 'a', -1, false)).toBe('c');
    expect(steppedWapp(ids, 'b', 1, true)).toBe('b');
    expect(steppedWapp(ids, 'b', -2, true)).toBe('a');
    expect(steppedWapp([], 'a', 1, false)).toBeUndefined();
  });

  it('keeps every view once and starts over at the overview', () => {
    expect(pushTrail([], 'home', 'a', 'home')).toEqual([]);
    expect(pushTrail([], 'a', 'b', 'home')).toEqual(['a']);
    expect(pushTrail(['a', 'b'], 'c', 'a', 'home')).toEqual(['b', 'c']);
    expect(pushTrail(['a'], 'b', 'home', 'home')).toEqual([]);
  });
});

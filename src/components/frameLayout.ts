/** Move the strip just enough to expose the selected tab, leaving space for the edge fades. */
export function tabScrollLeft(current: number, viewport: number, total: number, left: number, width: number) {
  const edge = Math.min(10, Math.max(0, (viewport - width) / 2));
  const next = Math.min(left - edge, Math.max(current, left + width + edge - viewport));
  return Math.max(0, Math.min(next, total - viewport));
}

/** Right offset for a right-aligned popup whose anchor can be anywhere in the header. */
export function menuInset(anchorRight: number, width: number, viewport: number) {
  const right = Math.min(viewport - 12, Math.max(width + 12, anchorRight));
  return anchorRight - right;
}

/** First step after 36 px of finger travel, every further 56 px moves one Wapp on. Left = forward. */
export function navSwipeSteps(dx: number) {
  const travel = Math.abs(dx);
  if (travel < 36) return 0;
  const steps = 1 + Math.floor((travel - 36) / 56);
  return dx < 0 ? steps : -steps;
}

/** Wapp reached by swiping. From a core view the first step returns to the last used Wapp. */
export function steppedWapp<T>(ids: readonly T[], current: T, steps: number, fromCore: boolean): T | undefined {
  if (!ids.length || !steps) return undefined;
  const offset = fromCore ? steps - Math.sign(steps) : steps;
  const index = Math.max(0, ids.indexOf(current)) + offset;
  return ids[((index % ids.length) + ids.length) % ids.length];
}

/** Adds the view being left to the phone's back trail. Each view appears once; the overview is the root. */
export function pushTrail<T>(trail: readonly T[], from: T, to: T, root: T): T[] {
  if (to === root) return [];
  return [...trail.filter((id) => id !== from && id !== to), ...(from === root ? [] : [from])];
}

export interface PhoneHeadroomState {
  hidden: boolean;
  lastTop: number;
  /** Accumulated delta in the current vertical scroll direction (+ down, - up). */
  accum: number;
  /** Timestamp (ms) until which transitions are ignored to prevent layout-resize feedback loops. */
  lockedUntil: number;
}

export const PHONE_HEADROOM_MIN_OVERFLOW = 96;
export const PHONE_HEADROOM_HIDE_TOP = 36;
export const PHONE_HEADROOM_HIDE_DELTA = 24;
export const PHONE_HEADROOM_SHOW_TOP = 10;
export const PHONE_HEADROOM_SHOW_DELTA = 16;
export const PHONE_HEADROOM_LOCK_MS = 320;

/**
 * Pure state step for auto-hiding the phone `.topbar` while scrolling down and revealing it on upward scroll.
 * Requires enough overflow slack to prevent jitter on short containers and ignores resize feedback during transition.
 */
export function stepPhoneHeadroom(state: PhoneHeadroomState, scrollTop: number, maxScroll: number, nowMs: number): PhoneHeadroomState {
  const top = Math.max(0, scrollTop);
  const delta = top - state.lastTop;
  if (Math.abs(delta) < 0.5) return state;

  if (nowMs < state.lockedUntil) {
    return { ...state, lastTop: top, accum: 0 };
  }

  if (top <= PHONE_HEADROOM_SHOW_TOP) {
    if (!state.hidden) return { hidden: false, lastTop: top, accum: 0, lockedUntil: state.lockedUntil };
    return { hidden: false, lastTop: top, accum: 0, lockedUntil: nowMs + PHONE_HEADROOM_LOCK_MS };
  }

  const sameDir = (delta > 0 && state.accum >= 0) || (delta < 0 && state.accum <= 0);
  const accum = sameDir ? state.accum + delta : delta;

  if (!state.hidden && maxScroll >= PHONE_HEADROOM_MIN_OVERFLOW && top >= PHONE_HEADROOM_HIDE_TOP && accum >= PHONE_HEADROOM_HIDE_DELTA) {
    return { hidden: true, lastTop: top, accum: 0, lockedUntil: nowMs + PHONE_HEADROOM_LOCK_MS };
  }
  if (state.hidden && accum <= -PHONE_HEADROOM_SHOW_DELTA) {
    return { hidden: false, lastTop: top, accum: 0, lockedUntil: nowMs + PHONE_HEADROOM_LOCK_MS };
  }
  return { ...state, lastTop: top, accum };
}

import { createPins } from './pins';

/** Nobody can delete a protected history in passing: it takes a day, and the right PIN stops it. */
export const WIPE_DELAY_MS = 24 * 60 * 60_000;

/** Optional PIN per person for the cycle Wapp. */
export const cyclePins = createPins('fc.cycle.pins', WIPE_DELAY_MS);
export const { store: cyclePinStore, hasPin, setPin, removePin, pinPause, tryPin, requestReset: requestWipe } = cyclePins;
export { sanitizePins } from './pins';

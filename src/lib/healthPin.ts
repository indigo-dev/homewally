import { createPins } from './pins';

/**
 * Health records grow over years and are shared in the family, so a forgotten PIN never costs data.
 * It can be lifted after three days, announced to everyone in the meantime. The right PIN stops it.
 */
export const HEALTH_PIN_RESET_MS = 3 * 24 * 60 * 60_000;

/** Optional PIN per person for the health Wapp, on this device only. */
export const healthPins = createPins('fc.health.pins', HEALTH_PIN_RESET_MS);
export const healthPinStore = healthPins.store;

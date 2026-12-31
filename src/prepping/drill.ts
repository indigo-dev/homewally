import { placeOfSlot } from '../lib/prepAreas';
import type { PrepLocation, PreppingState } from '../lib/prepping';
import type { PrepSpotId } from '../lib/preppingCatalog';

export const DRILL_NUMBERS = ['112', '110', '116117'] as const;
export type DrillNumber = (typeof DRILL_NUMBERS)[number];
const SLOTS = [
  'chk-light-led',
  'chk-radio-crank',
  'chk-water-store',
  'chk-firstaid-kit',
  'chk-power-batteries',
  'chk-power-bank',
  'chk-cooking-stove',
  'chk-grab-bag',
] as const;
export type DrillSlot = (typeof SLOTS)[number];
const SPOTS = [
  'fuseBox',
  'waterShutoff',
  'gasShutoff',
  'fireExtinguisher',
  'documentsLocation',
  'meetingPointNear',
  'firstAidLocation',
] as const satisfies readonly PrepSpotId[];
export type DrillSpot = (typeof SPOTS)[number];

export type DrillQuestion =
  | { kind: 'place'; slot: DrillSlot; location: PrepLocation; note?: string }
  | { kind: 'spot'; spot: DrillSpot; answer: string }
  | { kind: 'number'; number: DrillNumber };

function shuffle<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const DRILL_LENGTH = 4;

/** A short practice run about this home. It only asks what somebody has written down, so every question has an answer. */
export function buildDrill(state: PreppingState, random: () => number = Math.random): DrillQuestion[] {
  const places = SLOTS.flatMap((slot): DrillQuestion[] => {
    const place = placeOfSlot(state, slot);
    return place?.location ? [{ kind: 'place', slot, location: place.location, note: place.note }] : [];
  });
  const hasKit = places.some((q) => q.kind === 'place' && q.slot === 'chk-firstaid-kit');
  const spots = SPOTS.flatMap((spot): DrillQuestion[] => {
    const answer = state.plan[spot];
    return answer && !(spot === 'firstAidLocation' && hasKit) ? [{ kind: 'spot', spot, answer }] : [];
  });
  const numbers = shuffle(DRILL_NUMBERS, random).map((number): DrillQuestion => ({ kind: 'number', number }));
  const home = shuffle([...shuffle(places, random).slice(0, 2), ...shuffle(spots, random).slice(0, 2)], random);
  return [...home, ...numbers].slice(0, home.length > 0 ? DRILL_LENGTH : numbers.length);
}

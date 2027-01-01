import type { PrepLocation } from './prepping';
import type { PrepSpotId } from './preppingCatalog';

/** Where a symbol can stand in the drawn house. */
export const PREP_ROOMS = ['attic', 'bath', 'study', 'bedroom', 'kitchen', 'hall', 'living', 'cellar', 'garage', 'near', 'far'] as const;
export type PrepRoom = (typeof PREP_ROOMS)[number];

const WORDS: readonly (readonly [PrepRoom, RegExp])[] = [
  ['attic', /dachboden|speicher|dachgescho|\battic|\bloft/i],
  ['cellar', /keller|untergescho|waschk(ü|ue)che|heizungsraum|basement|cellar|utility|boiler room|laundry/i],
  ['garage', /garage|carport|schuppen|\bauto\b|kofferraum|\bcar\b|\bshed/i],
  ['bath', /badezimmer|\bbad\b|\bwc\b|toilette|bathroom|toilet/i],
  ['study', /arbeitszimmer|b(ü|ue)ro|\bstudy|office/i],
  ['bedroom', /schlafzimmer|kinderzimmer|bedroom|nursery/i],
  ['living', /wohnzimmer|esszimmer|living|dining/i],
  ['kitchen', /k(ü|ue)che|speisekammer|vorratskammer|kitchen|pantry/i],
  ['hall', /flur|diele|eingang|garderobe|treppenhaus|hausanschluss|\bhall|entrance|corridor|stair/i],
];

/** The room a household wrote down in its own words; the one named first counts. Unknown stays unknown. */
export function roomOfText(text: string): PrepRoom | undefined {
  let first: PrepRoom | undefined;
  let at = Infinity;
  for (const [room, word] of WORDS) {
    const found = text.search(word);
    if (found >= 0 && found < at) [first, at] = [room, found];
  }
  return first;
}

export const roomOfSpot = (id: PrepSpotId, text: string): PrepRoom | undefined =>
  !text || id === 'radioStation' ? undefined : id === 'meetingPointNear' ? 'near' : id === 'meetingPointFar' ? 'far' : roomOfText(text);

const LOCATION_ROOM: Partial<Record<PrepLocation, PrepRoom>> = {
  kitchen: 'kitchen',
  pantry: 'kitchen',
  cellar: 'cellar',
  garage: 'garage',
  car: 'garage',
};
export const roomOfPlace = (place: { location?: PrepLocation; note?: string } | null): PrepRoom | undefined =>
  place ? ((place.location && LOCATION_ROOM[place.location]) ?? roomOfText(place.note ?? '')) : undefined;

export type TransitProduct = 'suburban' | 'subway' | 'tram' | 'bus' | 'regional' | 'express' | 'ferry';

export interface DepartureStop {
  /** Unique board ID (equals the Transitous stop ID for the first board, or a generated uid when the same station is added twice). */
  id: string;
  /** Transitous stop ID when `id` is a generated board ID (for multiple filtered boards of the same station). */
  stopId?: string;
  /** Official stop name */
  name: string;
  /** Optional custom short label (e.g. "Schulbus") */
  label?: string;
  /** Walking time from front door in minutes */
  walkMin: number;
  /** Enabled transit products */
  products: TransitProduct[];
  /** Optional case-insensitive substring filter for destination/direction */
  directionFilter?: string;
  /** Optional comma-separated line names (e.g. "S1, 12") */
  lineFilter?: string;
  /** Optional assigned family members */
  memberIds: string[];
}

export type RouteMode = 'transit' | 'car' | 'bike';

export type TrafficProvider = 'valhalla' | 'tomtom' | 'google';

export const MAP_STYLE_IDS = [
  'auto',
  'ofm-bright',
  'ofm-positron',
  'ofm-liberty',
  'ofm-dark',
  'ofm-fiord',
  'osm-standard',
  'osm-de',
  'osm-hot',
  'cyclosm',
  'opentopomap',
] as const;

export type MapStyleId = (typeof MAP_STYLE_IDS)[number];

export interface RoutePlace {
  /** Provider stop ID if selected place is a transit stop. */
  id?: string;
  /** Human-readable place / stop / address name */
  name: string;
  lat: number;
  lon: number;
}

export interface SavedRoute {
  id: string;
  /** Short user label (e.g. "Arbeit", "Schule", "Uni") */
  label: string;
  /** Emoji icon */
  icon: string;
  mode: RouteMode;
  from: RoutePlace;
  to: RoutePlace;
  /** Optional target arrival time HH:MM (e.g. "08:30") */
  arriveBy?: string;
  /** Assigned family members */
  memberIds: string[];
}

export interface DeparturesState {
  stops: DepartureStop[];
  routes: SavedRoute[];
  /** Optional Master-Toggle for commute routes, live traffic & map styles (off by default unless routes exist) */
  commuteRoutesEnabled?: boolean;
  /** Optional saved Home origin reused as default start for new routes */
  home?: RoutePlace;
  /** Selected routing/traffic provider for car & bike routes */
  trafficProvider?: TrafficProvider;
  /** Preferred map style for route cards, widgets & map modal */
  mapStyle?: MapStyleId;
}

export interface StopSearchResult {
  id: string;
  name: string;
  products: TransitProduct[];
  distanceM?: number;
  lat?: number;
  lon?: number;
}

export interface PlaceSearchResult {
  id?: string;
  name: string;
  /** Optional formatted address / city / postcode line for disambiguation */
  subtitle?: string;
  /** Full display label saved when picked (falls back to `name`) */
  fullName?: string;
  kind: 'stop' | 'address' | 'poi';
  lat: number;
  lon: number;
  products?: TransitProduct[];
  distanceM?: number;
}

export interface LiveDeparture {
  realtime?: boolean;
  tripId: string;
  line: string;
  product: TransitProduct;
  direction: string;
  /** Effective ISO departure timestamp (real-time if available, else planned) */
  when: string;
  /** Planned ISO departure timestamp */
  plannedWhen: string;
  /** Delay in minutes (0 = on time, >0 = late, <0 = early) */
  delayMin: number;
  platform?: string;
  cancelled: boolean;
  remark?: string;
}

export interface JourneyLeg {
  realtime?: boolean;
  walking: boolean;
  line?: string;
  product?: TransitProduct;
  direction?: string;
  originName: string;
  destinationName: string;
  originLat?: number;
  originLon?: number;
  destLat?: number;
  destLon?: number;
  departure: string;
  plannedDeparture: string;
  arrival: string;
  plannedArrival: string;
  departureDelayMin: number;
  arrivalDelayMin: number;
  departurePlatform?: string;
  cancelled: boolean;
  distanceM?: number;
  /** [lat, lon][] polyline coordinates for map rendering */
  coords: [number, number][];
}

export interface LiveJourney {
  id: string;
  departure: string;
  arrival: string;
  durationMin: number;
  delayMin: number;
  transfers: number;
  cancelled: boolean;
  legs: JourneyLeg[];
}

export type WalkStatus = 'cancelled' | 'missed' | 'goNow' | 'ok';

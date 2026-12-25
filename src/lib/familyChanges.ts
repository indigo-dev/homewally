/** Local invalidation hints only. Inclusion here never grants permission to share a record. */
const domains = {
  'fc.pinboard': 'pinboard',
  'fc.pinboard.facts': 'pinboard',
  'fc.shopping': 'shopping',
  'fc.localEvents': 'localEvents',
  'fc.meals': 'meals',
  'fc.birthdays': 'birthdays',
  'fc.schoolExtras': 'school',
} as const;

export type FamilyDomain = (typeof domains)[keyof typeof domains];
export interface FamilyChange {
  readonly source: 'local' | 'restore';
  readonly domains: readonly FamilyDomain[];
}

type Listener = (change: FamilyChange) => void;
const listeners = new Set<Listener>();

/** No data, identifiers, network, or persistent queue. Reports writes from this instance only. */
export function onFamilyChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifyFamilyWrites(keys: Iterable<string>, source: FamilyChange['source']): void {
  if (!listeners.size) return;
  const newKeys = new Set(keys);
  const changed: FamilyDomain[] = [];
  for (const [key, domain] of Object.entries(domains)) {
    if (newKeys.has(key) && !changed.includes(domain)) changed.push(domain);
  }
  if (!changed.length) return;
  const event = Object.freeze({ source, domains: Object.freeze(changed) });
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // A subscriber must never turn a committed edit into a failed save or import.
      console.warn('Family change listener failed');
    }
  }
}

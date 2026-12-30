import { isRecord } from './persisted';

/**
 * Shared pure helpers for modular Wapp feature ordering (`FeatureOrderList`).
 * Guarantees every known feature appears exactly once, basic features stay enabled,
 * and move-by / move-to operations return a new ordered array or `null` when unchanged.
 */
export function normalizeFeatureOrder<T extends string>(raw: unknown, all: readonly T[]): T[] {
  const allowed = new Set<string>(all);
  const seen = new Set<T>();
  const out: T[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && allowed.has(item)) {
        const id = item as T;
        if (!seen.has(id)) {
          seen.add(id);
          out.push(id);
        }
      }
    }
  }
  for (const id of all) {
    if (!seen.has(id)) out.push(id);
  }
  return out;
}

export function normalizeFeatureEnabled<T extends string>(
  raw: unknown,
  all: readonly T[],
  defaults: Readonly<Record<T, boolean>>,
  isBasic: (id: T) => boolean,
): Record<T, boolean> {
  const rec = isRecord(raw) ? raw : {};
  const next = { ...defaults } as Record<T, boolean>;
  for (const id of all) {
    if (isBasic(id)) next[id] = true;
    else if (typeof rec[id] === 'boolean') next[id] = rec[id];
  }
  return next;
}

/** Sorts by a saved order of ids; whatever it does not know yet keeps its place behind. */
export function inSavedOrder<T extends { id: string }>(items: readonly T[], order: readonly string[]): T[] {
  const rank = new Map(order.map((id, i) => [id, i]));
  const of = (item: T) => rank.get(item.id) ?? order.length;
  return [...items].sort((a, b) => of(a) - of(b));
}

export function reorderFeatureBy<T extends string>(order: readonly T[], id: T, by: -1 | 1): T[] | null {
  const idx = order.indexOf(id);
  const target = idx + by;
  if (idx < 0 || target < 0 || target >= order.length) return null;
  const next = [...order];
  [next[idx], next[target]] = [next[target], next[idx]];
  return next;
}

export function reorderFeatureToIndex<T extends string>(order: readonly T[], id: T, toIndex: number): T[] | null {
  const from = order.indexOf(id);
  const clamped = Math.max(0, Math.min(order.length - 1, Math.round(toIndex)));
  if (from < 0 || from === clamped) return null;
  const next = [...order];
  next.splice(from, 1);
  next.splice(clamped, 0, id);
  return next;
}

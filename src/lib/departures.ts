import { useCallback, useEffect, useState } from 'react';
import { isRecord, persisted, usePersisted } from './persisted';

export type TransitProduct = 'suburban' | 'subway' | 'tram' | 'bus' | 'regional' | 'express' | 'ferry';

export const TRANSIT_PRODUCTS: readonly TransitProduct[] = ['suburban', 'subway', 'tram', 'bus', 'regional', 'express', 'ferry'];

export const PRODUCT_META: Record<TransitProduct, { short: string; color: string; icon: string }> = {
  suburban: { short: 'S', color: '#16a34a', icon: '🚆' },
  subway: { short: 'U', color: '#2563eb', icon: '🚇' },
  tram: { short: 'Tram', color: '#dc2626', icon: '🚊' },
  bus: { short: 'Bus', color: '#9333ea', icon: '🚌' },
  regional: { short: 'RE', color: '#b91c1c', icon: '🚆' },
  express: { short: 'ICE', color: '#475569', icon: '🚄' },
  ferry: { short: 'F', color: '#0284c7', icon: '⛴️' },
};

export interface DepartureStop {
  /** HAFAS / EVA stop ID (e.g. "8000105") */
  id: string;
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

export interface DeparturesState {
  stops: DepartureStop[];
}

export interface StopSearchResult {
  id: string;
  name: string;
  products: TransitProduct[];
  distanceM?: number;
}

export interface LiveDeparture {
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

export type WalkStatus = 'cancelled' | 'missed' | 'goNow' | 'ok';

const PRODUCT_SET = new Set<string>(TRANSIT_PRODUCTS);
const DEFAULT_PRODUCTS: TransitProduct[] = ['suburban', 'subway', 'tram', 'bus', 'regional'];

export const TRANSPORT_API_BASE = 'https://v6.db.transport.rest';

export function defaultDeparturesState(): DeparturesState {
  return { stops: [] };
}

function sanitizeStop(v: unknown): DepartureStop | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.name !== 'string') return null;
  const id = v.id.trim();
  const name = v.name.trim();
  if (!id || !name) return null;
  const walkMin = typeof v.walkMin === 'number' && Number.isFinite(v.walkMin) ? Math.max(0, Math.min(60, Math.round(v.walkMin))) : 5;
  const products = Array.isArray(v.products)
    ? [...new Set(v.products.filter((p): p is TransitProduct => typeof p === 'string' && PRODUCT_SET.has(p)))]
    : DEFAULT_PRODUCTS;
  const memberIds = Array.isArray(v.memberIds)
    ? [...new Set(v.memberIds.filter((m): m is string => typeof m === 'string' && m.length > 0))]
    : [];
  return {
    id,
    name,
    label: typeof v.label === 'string' && v.label.trim() ? v.label.trim() : undefined,
    walkMin,
    products: products.length ? products : DEFAULT_PRODUCTS,
    directionFilter: typeof v.directionFilter === 'string' && v.directionFilter.trim() ? v.directionFilter.trim() : undefined,
    lineFilter: typeof v.lineFilter === 'string' && v.lineFilter.trim() ? v.lineFilter.trim() : undefined,
    memberIds,
  };
}

export function sanitizeDeparturesState(raw: unknown): DeparturesState {
  if (!isRecord(raw) || !Array.isArray(raw.stops)) return defaultDeparturesState();
  const stops = raw.stops.map(sanitizeStop).filter((x): x is DepartureStop => Boolean(x));
  return { stops };
}

export const departuresStore = persisted<DeparturesState>('fc.departures', sanitizeDeparturesState);

export function pruneDeparturesMember(memberId: string): void {
  departuresStore.set((cur) => {
    if (!cur.stops.some((s) => s.memberIds.includes(memberId))) return cur;
    return {
      stops: cur.stops.map((s) => ({ ...s, memberIds: s.memberIds.filter((id) => id !== memberId) })),
    };
  });
}

/* --------------------------------------------------- Status & filtering logic */

export function minutesUntilDeparture(whenIso: string, now = new Date()): number {
  const ts = Date.parse(whenIso);
  if (!Number.isFinite(ts)) return 0;
  return Math.round((ts - now.getTime()) / 60_000);
}

export function evaluateWalkStatus(dep: LiveDeparture, walkMin: number, now = new Date()): { mins: number; status: WalkStatus } {
  const mins = minutesUntilDeparture(dep.when, now);
  if (dep.cancelled) return { mins, status: 'cancelled' };
  if (mins < walkMin) return { mins, status: 'missed' };
  if (mins <= walkMin + 3) return { mins, status: 'goNow' };
  return { mins, status: 'ok' };
}

export function filterDeparturesForStop(departures: LiveDeparture[], stop: DepartureStop): LiveDeparture[] {
  const allowedProducts = new Set(stop.products);
  const dirNeedle = stop.directionFilter?.trim().toLowerCase() ?? '';
  const lineTokens = (stop.lineFilter ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  return departures.filter((d) => {
    if (!allowedProducts.has(d.product)) return false;
    if (dirNeedle && !d.direction.toLowerCase().includes(dirNeedle)) return false;
    if (lineTokens.length > 0) {
      const lineLow = d.line.toLowerCase();
      if (!lineTokens.some((tok) => lineLow === tok || lineLow.endsWith(` ${tok}`))) return false;
    }
    return true;
  });
}

/* ----------------------------------------------------- HAFAS API normalization */

function mapApiProduct(raw: unknown): TransitProduct {
  switch (raw) {
    case 'suburban':
      return 'suburban';
    case 'subway':
      return 'subway';
    case 'tram':
      return 'tram';
    case 'bus':
      return 'bus';
    case 'regional':
    case 'regionalExpress':
      return 'regional';
    case 'national':
    case 'nationalExpress':
    case 'express':
      return 'express';
    case 'ferry':
      return 'ferry';
    default:
      return 'bus';
  }
}

function extractProductsMap(raw: unknown): TransitProduct[] {
  if (!isRecord(raw)) return DEFAULT_PRODUCTS;
  const out: TransitProduct[] = [];
  if (raw.suburban) out.push('suburban');
  if (raw.subway) out.push('subway');
  if (raw.tram) out.push('tram');
  if (raw.bus) out.push('bus');
  if (raw.regional || raw.regionalExpress) out.push('regional');
  if (raw.national || raw.nationalExpress) out.push('express');
  if (raw.ferry) out.push('ferry');
  return out.length ? out : DEFAULT_PRODUCTS;
}

export function parseApiDepartures(raw: unknown): LiveDeparture[] {
  const list = isRecord(raw) && Array.isArray(raw.departures) ? raw.departures : Array.isArray(raw) ? raw : [];
  const out: LiveDeparture[] = [];
  for (const item of list) {
    if (!isRecord(item)) continue;
    const lineObj = isRecord(item.line) ? item.line : {};
    const line = typeof lineObj.name === 'string' && lineObj.name.trim() ? lineObj.name.trim() : '?';
    const product = mapApiProduct(lineObj.product);
    const direction = typeof item.direction === 'string' ? item.direction.trim() : '';
    const plannedWhen = typeof item.plannedWhen === 'string' ? item.plannedWhen : typeof item.when === 'string' ? item.when : '';
    const when = typeof item.when === 'string' ? item.when : plannedWhen;
    if (!when) continue;
    const delaySec = typeof item.delay === 'number' && Number.isFinite(item.delay) ? item.delay : 0;
    const platform =
      typeof item.platform === 'string' && item.platform.trim()
        ? item.platform.trim()
        : typeof item.plannedPlatform === 'string' && item.plannedPlatform.trim()
          ? item.plannedPlatform.trim()
          : undefined;
    let remark: string | undefined;
    if (Array.isArray(item.remarks)) {
      const warn = item.remarks.find((r) => isRecord(r) && (r.type === 'warning' || r.type === 'status') && typeof r.text === 'string');
      if (isRecord(warn) && typeof warn.text === 'string') remark = warn.text.trim();
    }
    out.push({
      tripId: typeof item.tripId === 'string' ? item.tripId : `${line}:${plannedWhen}:${direction}`,
      line,
      product,
      direction,
      when,
      plannedWhen,
      delayMin: Math.round(delaySec / 60),
      platform,
      cancelled: item.cancelled === true,
      remark,
    });
  }
  return out.sort((a, b) => Date.parse(a.when) - Date.parse(b.when));
}

export async function searchTransitStops(query: string): Promise<StopSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `${TRANSPORT_API_BASE}/locations?query=${encodeURIComponent(q)}&results=8&stops=true&addresses=false&poi=false`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) return [];
  return data
    .filter((x): x is Record<string, unknown> => isRecord(x) && typeof x.id === 'string' && typeof x.name === 'string')
    .map((x) => ({
      id: String(x.id),
      name: String(x.name),
      products: extractProductsMap(x.products),
    }));
}

export async function nearbyTransitStops(lat: number, lon: number): Promise<StopSearchResult[]> {
  const url = `${TRANSPORT_API_BASE}/locations/nearby?latitude=${lat}&longitude=${lon}&results=6&stops=true&poi=false`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) return [];
  return data
    .filter((x): x is Record<string, unknown> => isRecord(x) && typeof x.id === 'string' && typeof x.name === 'string')
    .map((x) => ({
      id: String(x.id),
      name: String(x.name),
      products: extractProductsMap(x.products),
      distanceM: typeof x.distance === 'number' ? Math.round(x.distance) : undefined,
    }));
}

const depCache = new Map<string, { fetchedAt: number; data: LiveDeparture[] }>();
const CACHE_TTL_MS = 45_000;

export async function fetchStopDepartures(stopId: string, force = false): Promise<LiveDeparture[]> {
  const cached = depCache.get(stopId);
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }
  const url = `${TRANSPORT_API_BASE}/stops/${encodeURIComponent(stopId)}/departures?duration=90&results=24&remarks=true`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json: unknown = await res.json();
  const parsed = parseApiDepartures(json);
  depCache.set(stopId, { fetchedAt: Date.now(), data: parsed });
  return parsed;
}

/* ---------------------------------------------------------------- React hooks */

export function useDeparturesStore() {
  const state = usePersisted(departuresStore);

  const upsertStop = useCallback((stop: DepartureStop) => {
    departuresStore.set((cur) => {
      const clean = sanitizeStop(stop);
      if (!clean) return cur;
      const idx = cur.stops.findIndex((s) => s.id === clean.id);
      const stops = idx >= 0 ? cur.stops.map((s, i) => (i === idx ? clean : s)) : [...cur.stops, clean];
      return { stops };
    });
  }, []);

  const removeStop = useCallback((id: string) => {
    departuresStore.set((cur) => ({ stops: cur.stops.filter((s) => s.id !== id) }));
  }, []);

  const moveStop = useCallback((id: string, dir: -1 | 1) => {
    departuresStore.set((cur) => {
      const i = cur.stops.findIndex((s) => s.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= cur.stops.length) return cur;
      const stops = [...cur.stops];
      [stops[i], stops[j]] = [stops[j], stops[i]];
      return { stops };
    });
  }, []);

  return { stops: state.stops, upsertStop, removeStop, moveStop };
}

/** Live-polling hook for one or more stops (auto-refreshes every 60s while tab is visible). */
export function useLiveDepartures(stops: DepartureStop[]) {
  const [byStop, setByStop] = useState<Record<string, LiveDeparture[]>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const stopKey = stops.map((s) => s.id).join(',');

  const refresh = useCallback(
    async (force = false) => {
      if (stops.length === 0) return;
      setLoading(true);
      try {
        const entries = await Promise.all(stops.map(async (s) => [s.id, await fetchStopDepartures(s.id, force)] as const));
        setByStop(Object.fromEntries(entries));
        setError(null);
        setUpdatedAt(new Date());
      } catch {
        setError('network');
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stopKey],
  );

  useEffect(() => {
    const initial = window.setTimeout(() => {
      void refresh(false);
    }, 0);
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(true);
    }, 60_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(id);
    };
  }, [refresh]);

  return { byStop, loading, error, updatedAt, refresh };
}

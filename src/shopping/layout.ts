export type ListDensity = 'normal' | 'medium' | 'compact' | 'xcompact';
export type FullscreenDensity = 'normal' | 'compact' | 'xcompact';
export type PantrySize = 'normal' | 'compact' | 'dense';
export const PANTRY_SIZES: readonly PantrySize[] = ['normal', 'compact', 'dense'];

/** Steps pantry tile size: `dir = -1` shrinks tiles (more fit), `dir = +1` enlarges tiles. */
export function stepPantrySize(cur: PantrySize, dir: -1 | 1): PantrySize {
  const idx = PANTRY_SIZES.indexOf(cur);
  // index 0 is largest ('normal'), index 2 is smallest ('dense')
  const next = Math.max(0, Math.min(PANTRY_SIZES.length - 1, idx - dir));
  return PANTRY_SIZES[next];
}

interface ListTierSpec {
  density: ListDensity;
  minTileW: number;
  tileH: number;
  gap: number;
  headH: number;
  groupGap: number;
  hintH: number;
}

const LIST_TIERS: readonly ListTierSpec[] = [
  { density: 'normal', minTileW: 124, tileH: 118, gap: 10, headH: 24, groupGap: 10, hintH: 22 },
  { density: 'medium', minTileW: 92, tileH: 86, gap: 8, headH: 22, groupGap: 8, hintH: 20 },
  { density: 'compact', minTileW: 76, tileH: 68, gap: 6, headH: 20, groupGap: 7, hintH: 18 },
  { density: 'xcompact', minTileW: 62, tileH: 56, gap: 5, headH: 18, groupGap: 6, hintH: 16 },
];

/** Estimates pixel height of the grouped tile list for a given inner content width and density tier. */
export function estimateListHeight(groupSizes: readonly number[], containerW: number, spec: ListTierSpec): number {
  if (groupSizes.length === 0) return 0;
  // `useSize` observes `entry.contentRect`, which already excludes horizontal padding on `.shop-scroll`
  const innerW = Math.max(120, containerW);
  const cols = Math.max(1, Math.floor((innerW + spec.gap) / (spec.minTileW + spec.gap)));
  let total = spec.hintH;
  for (let i = 0; i < groupSizes.length; i++) {
    if (i > 0) total += spec.groupGap;
    const rows = Math.max(1, Math.ceil(groupSizes[i] / cols));
    total += spec.headH + rows * spec.tileH + Math.max(0, rows - 1) * spec.gap;
  }
  return total;
}

/**
 * Picks the largest discrete density step whose estimated vertical height fits inside the
 * visible scroll viewport (considering both number of categories and items per category).
 */
export function pickListDensity(groupSizes: readonly number[], width: number, height: number): ListDensity {
  if (groupSizes.length === 0 || width <= 0 || height <= 0) return 'normal';
  // Allow the bottom padding cushion of `.shop-scroll` before shrinking tiles down a tier
  const availH = Math.max(120, height + 16);
  for (const tier of LIST_TIERS) {
    if (estimateListHeight(groupSizes, width, tier) <= availH) return tier.density;
  }
  return 'xcompact';
}

interface FsTierSpec {
  density: FullscreenDensity;
  minColW: number;
  maxCols: number;
  colGap: number;
  groupChromeH: number;
  rowH: number;
  rowGap: number;
  groupGap: number;
}

const FS_TIERS: readonly FsTierSpec[] = [
  { density: 'normal', minColW: 250, maxCols: 4, colGap: 16, groupChromeH: 62, rowH: 24, rowGap: 6, groupGap: 14 },
  { density: 'compact', minColW: 215, maxCols: 4, colGap: 14, groupChromeH: 54, rowH: 21, rowGap: 4, groupGap: 11 },
  { density: 'xcompact', minColW: 185, maxCols: 5, colGap: 12, groupChromeH: 48, rowH: 18, rowGap: 3, groupGap: 9 },
];

export interface FullscreenPlan<T> {
  density: FullscreenDensity;
  cols: T[][];
}

function estimateGroupH(itemCount: number, spec: FsTierSpec): number {
  return spec.groupChromeH + itemCount * spec.rowH + Math.max(0, itemCount - 1) * spec.rowGap;
}

/** Distributes category cards sequentially into whichever column is currently shortest. */
export function packColumns<T>(
  items: readonly T[],
  countOf: (item: T) => number,
  colCount: number,
  spec: FsTierSpec,
): {
  columns: T[][];
  maxHeight: number;
} {
  const n = Math.max(1, colCount);
  const columns: T[][] = Array.from({ length: n }, () => []);
  const heights = new Array<number>(n).fill(0);

  for (const item of items) {
    let best = 0;
    for (let i = 1; i < n; i++) {
      if (heights[i] < heights[best]) best = i;
    }
    const h = estimateGroupH(countOf(item), spec);
    if (columns[best].length > 0) heights[best] += spec.groupGap;
    heights[best] += h;
    columns[best].push(item);
  }

  return { columns: columns.filter((col) => col.length > 0), maxHeight: Math.max(0, ...heights) };
}

/**
 * Chooses the largest readable fullscreen density tier and balanced multi-column layout
 * that fits the dialog body without wasting vertical or horizontal space.
 */
export function planFullscreenLayout<T>(
  groups: readonly T[],
  countOf: (group: T) => number,
  width: number,
  height: number,
): FullscreenPlan<T> {
  if (groups.length === 0) return { density: 'normal', cols: [] };
  const w = width > 0 ? width : 960;
  const h = height > 0 ? height : 680;
  const innerW = Math.max(220, w - 40);
  const availH = Math.max(160, h - 38);

  for (const tier of FS_TIERS) {
    const maxByWidth = Math.max(1, Math.min(tier.maxCols, Math.floor((innerW + tier.colGap) / (tier.minColW + tier.colGap))));
    const cap = Math.min(groups.length, maxByWidth);
    // Start with balanced column count when many items exist, or fewer wider columns if everything fits easily.
    for (let cols = 1; cols <= cap; cols++) {
      const packed = packColumns(groups, countOf, cols, tier);
      if (packed.maxHeight <= availH) {
        // If multiple groups fit effortlessly, prefer at least min(cap, 3) cols only when 1-2 cols are very tall;
        // using up to `cap` when packed <= availH keeps cards wide yet spread cleanly if > 1 col helps.
        const balancedCols =
          groups.length >= 2 && cols === 1 && cap >= 2
            ? packColumns(groups, countOf, Math.min(cap, groups.length >= 4 ? 3 : 2), tier).columns
            : packed.columns;
        return { density: tier.density, cols: balancedCols };
      }
    }
  }

  const last = FS_TIERS[FS_TIERS.length - 1];
  const maxByWidth = Math.max(1, Math.min(last.maxCols, Math.floor((innerW + last.colGap) / (last.minColW + last.colGap))));
  return {
    density: last.density,
    cols: packColumns(groups, countOf, Math.min(groups.length, maxByWidth), last).columns,
  };
}

/**
 * The department in front of the reader. The reading line sits in the upper quarter and sinks towards the end, so that
 * the last departments are reached although they can never scroll to the top. `null` above the first one.
 */
export function departmentAt(
  shelves: readonly { id: string; top: number }[],
  scrollTop: number,
  height: number,
  scrollHeight: number,
): string | null {
  if (height <= 0) return null;
  // Filtered down to one department: that is the one.
  if (shelves.length === 1) return shelves[0].id;
  const rest = Math.max(0, scrollHeight - height - scrollTop) / height;
  // Only what was scrolled can sink the line: a short pantry at rest stays at its top.
  const sink = Math.min(1, scrollTop / height) * Math.max(0, 1 - rest);
  const line = scrollTop + height * (0.25 + 0.75 * sink);
  return shelves.filter((s) => s.top <= line).at(-1)?.id ?? null;
}

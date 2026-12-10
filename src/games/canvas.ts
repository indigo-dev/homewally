/**
 * Memory-safe Canvas sizing & cleanup helpers for wall tablets.
 *
 * On high-DPI Android tablets (e.g. 2960×1848) with a 32-bit WebView renderer,
 * an uncapped full-viewport 2D canvas + triple-buffered compositor tiles can consume
 * 40–60 MB of virtual address space. Capping the backing store to ~1080p equivalent
 * keeps graphics razor-sharp while cutting GPU/compositor memory in half.
 */

export const MAX_CANVAS_PIXELS = 2_073_600; // 1920 × 1080
export const MAX_CANVAS_DPR = 2;

export function canvasScale(
  width: number,
  height: number,
  rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
  maxPixels = MAX_CANVAS_PIXELS,
): { dpr: number; cw: number; ch: number } {
  if (width <= 0 || height <= 0) return { dpr: 1, cw: 0, ch: 0 };
  const baseDpr = Math.max(1, Math.min(MAX_CANVAS_DPR, Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1));
  const area = width * height;
  const maxDprForArea = area > 0 && maxPixels > 0 ? Math.sqrt(maxPixels / area) : baseDpr;
  const dpr = Math.max(1, Math.min(baseDpr, maxDprForArea));
  return {
    dpr,
    cw: Math.max(1, Math.round(width * dpr)),
    ch: Math.max(1, Math.round(height * dpr)),
  };
}

/** Immediately releases a canvas backing store so WebView frees GPU memory on unmount. */
export function releaseCanvas(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

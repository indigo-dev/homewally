/** Move the strip just enough to expose the selected tab, leaving space for the edge fades. */
export function tabScrollLeft(current: number, viewport: number, total: number, left: number, width: number) {
  const edge = Math.min(10, Math.max(0, (viewport - width) / 2));
  const next = Math.min(left - edge, Math.max(current, left + width + edge - viewport));
  return Math.max(0, Math.min(next, total - viewport));
}

/** Right offset for a right-aligned popup whose anchor can be anywhere in the header. */
export function menuInset(anchorRight: number, width: number, viewport: number) {
  const right = Math.min(viewport - 12, Math.max(width + 12, anchorRight));
  return anchorRight - right;
}

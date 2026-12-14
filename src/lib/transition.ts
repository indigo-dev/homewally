import { flushSync } from 'react-dom';
import { platform } from '../native/platform';
/** The app always cross-fades – between the areas and inside them ("Bewegung reduzieren" switches it off). */

interface VT {
  ready: Promise<void>;
  updateCallbackDone: Promise<void>;
  finished: Promise<void>;
  skipTransition?: () => void;
}
type VTDocument = Document & { startViewTransition?: (cb: () => Promise<void> | void) => VT };
let current: VT | null = null;

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' && current) {
      current.skipTransition?.();
    }
  });
}

/**
 * What moves:
 * - 'module'  the whole area (switching between calendar, weather, …)
 * - 'section' the element marked `data-vt-section` (another calendar view, another day, a filter)
 * - 'items'   single elements marked `vt-item` with a `--vtn` name (a to-do is ticked off: it leaves,
 *             the others glide to their new places)
 */
type Scope = 'module' | 'section' | 'items';

interface Options {
  scope: Scope;
  dir?: 1 | -1;
  /** direction of 'slide': down the rail (y, default) or sideways (x, e.g. the next week) */
  axis?: 'x' | 'y';
}

function run(update: () => void, { scope, dir = 1, axis = 'y' }: Options): boolean {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const doc = document as VTDocument;
  // On Android WebView (especially 32-bit renderers on high-DPI tablets), ViewTransition
  // allocates full-viewport GPU snapshot textures on every switch; use lightweight CSS/WAAPI fades instead.
  if (platform === 'android') return false;
  // hidden page (screen off, other tab): nobody sees it, and the browser would stall the transition.
  // A transition that is still running is not interrupted by a small one inside the area.
  if (reduce || document.visibilityState !== 'visible' || !doc.startViewTransition) return false;
  if (current) {
    if (scope !== 'module') return false;
    current.skipTransition?.();
  }
  const root = document.documentElement;
  root.dataset.vt = 'fade';
  root.dataset.vtDir = dir > 0 ? 'fwd' : 'back';
  root.dataset.vtAxis = axis;
  if (scope === 'module') delete root.dataset.vtScope;
  else root.dataset.vtScope = scope;
  const vt = doc.startViewTransition(() => {
    flushSync(update);
  });
  // a quick second tap skips the running transition – that is fine, not an error
  vt.ready.catch(() => {});
  vt.updateCallbackDone.catch(() => {});
  vt.finished
    .catch(() => {})
    .finally(() => {
      // a newer transition may already have set its own kind
      if (current === vt) {
        current = null;
        delete root.dataset.vt;
        delete root.dataset.vtDir;
        delete root.dataset.vtAxis;
        delete root.dataset.vtScope;
      }
    });
  current = vt;
  return true;
}

/**
 * Runs `update` (the module switch) with the chosen animation when the target module is ready.
 * If the lazy chunk is still fetching, switches immediately without freezing the current view so
 * the nav responds on the first frame.
 */
export function switchModule(update: () => void, dir: 1 | -1, opts: { ready?: boolean } = {}) {
  if (opts.ready === false) {
    update();
    return;
  }
  if (run(update, { scope: 'module', dir })) return;
  update();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const app = document.querySelector<HTMLElement>('.shell > .app');
  app?.animate?.([{ opacity: 0 }, { opacity: 1 }], {
    duration: 220,
    easing: 'cubic-bezier(.2,.8,.2,1)',
  });
}

/**
 * A change inside an area with the chosen animation: the part marked `data-vt-section` (default) or
 * the single elements marked `vt-item` (`items: true`). Without support it simply happens.
 */
export function softly(update: () => void, opts: { items?: boolean; dir?: 1 | -1; axis?: 'x' | 'y' } = {}) {
  if (run(update, { scope: opts.items ? 'items' : 'section', dir: opts.dir, axis: opts.axis })) return;
  update();
  if (opts.items || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const section = document.querySelector<HTMLElement>('[data-vt-section]');
  section?.animate?.([{ opacity: 0.72 }, { opacity: 1 }], {
    duration: 180,
    easing: 'cubic-bezier(.2,.8,.2,1)',
  });
}

/** style for an element that animates on its own in `softly(…, { items: true })` (name must be unique) */
export const vtItem = (name: string) => ({ ['--vtn' as string]: `vt-${name.replace(/[^a-zA-Z0-9_-]/g, '-')}` });

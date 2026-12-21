import { pageTitle, pagesOf } from './dashboard';
import { writeSessionTab } from './hooks';

const listeners = new Set<(id: string) => void>();
type ScreenStep = 'previous' | 'next';
let stepScreen: ((direction: ScreenStep) => boolean) | undefined;

/** Automatic screens exist only on the visible dashboard, depending on the current viewport. */
export function onDashboardScreenRequest(step: (direction: ScreenStep) => boolean) {
  stepScreen = step;
  return () => {
    if (stepScreen === step) stepScreen = undefined;
  };
}
export function requestDashboardScreen(direction: ScreenStep) {
  return stepScreen?.(direction) ?? false;
}

export function requestDashboardPage(query: string) {
  const key = query.trim().toLocaleLowerCase();
  const pages = pagesOf();
  const page = pages.find((p) => pageTitle(p).toLocaleLowerCase() === key) ?? (/^[1-9]\d*$/.test(key) ? pages[Number(key) - 1] : undefined);
  if (!page) return false;
  writeSessionTab('dashboardPages', page.id);
  listeners.forEach((fn) => fn(page.id));
  return true;
}
export function onDashboardPageRequest(fn: (id: string) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';

// the layout is a persisted module store – load it fresh for every test
async function load(stored?: unknown) {
  vi.stubGlobal('localStorage', fakeStorage());
  if (stored !== undefined) localStorage.setItem('fc.dashboard', JSON.stringify(stored));
  vi.resetModules();
  return import('./dashboard');
}
const layoutOf = () => JSON.parse(localStorage.getItem('fc.dashboard')!) as { id: string; type: string; size: string }[];

beforeEach(() => vi.unstubAllGlobals());

describe('dashboard layout', () => {
  it('drops unknown widgets and sizes a widget does not support', async () => {
    const d = await load([
      { id: 'a', type: 'clock', size: 's' },
      { id: 'b', type: 'gone', size: 's' },
      { id: 'c', type: 'clock', size: 'xl' },
    ]);
    d.addWidget('pinboard', 't');
    expect(
      layoutOf()
        .map((w) => w.id)
        .slice(0, 1),
    ).toEqual(['a']);
    expect(layoutOf().map((w) => w.type)).toEqual(['clock', 'pinboard']);
  });

  it('keeps automatic order and manual positions independent across rotations and phone edits', async () => {
    const d = await load([
      { id: 'a', type: 'clock', size: 'm' },
      { id: 'b', type: 'timer', size: 'm' },
    ]);
    d.setPositions('6x3', { a: { x: 4, y: 2 }, b: { x: 0, y: 0 } });
    d.setPositions('4x5', { a: { x: 0, y: 0 }, b: { x: 0, y: 1 } });
    d.setPositions(2, { a: { x: 0, y: 1 }, b: { x: 0, y: 0 } });
    d.dashboardLayout.reload();
    expect(d.pagesOf()[0].widgets.map((w) => w.id)).toEqual(['a', 'b']);
    expect(d.pagesOf()[0].widgets[0].pos).toEqual({ '6x3': { x: 4, y: 2 }, '4x5': { x: 0, y: 0 }, 2: { x: 0, y: 1 } });
  });

  it('moves, resizes and removes widgets', async () => {
    const d = await load([
      { id: 'a', type: 'clock', size: 's' },
      { id: 'b', type: 'weather', size: 'm' },
      { id: 'c', type: 'pinboard', size: 't' },
    ]);
    d.moveWidget('c', 'a');
    expect(layoutOf().map((w) => w.id)).toEqual(['c', 'a', 'b']);
    d.resizeWidget('b', 'l');
    expect(layoutOf().find((w) => w.id === 'b')?.size).toBe('l');
    d.removeWidget('a');
    expect(layoutOf().map((w) => w.id)).toEqual(['c', 'b']);
  });

  it('keeps an existing layout on page one and scopes edits, transfers and resets to their page', async () => {
    const widget = { id: 'a', type: 'clock', size: 's', pos: { '6': { x: 2, y: 0 } } };
    const d = await load([widget]);
    const home = d.pagesOf()[0].id;
    const other = d.addDashboardPage(' Home office ')!;
    expect(d.addDashboardPage('home office')).toBeUndefined();
    expect(d.addDashboardPage(' ')).toBeUndefined();
    d.addWidget('meds', 'm', other);
    const meds = d.pagesOf()[1].widgets[0];
    d.resizeWidget(meds.id, 'l', other);
    d.setPositions(4, { [meds.id]: { x: 1, y: 2 } }, other);
    expect(d.pagesOf()[0].widgets).toEqual([widget]);
    expect(d.pagesOf()[1].widgets[0]).toMatchObject({ size: 'l', pos: { 4: { x: 1, y: 2 } } });
    d.transferWidget('a', home, 'unknown');
    expect(d.pagesOf()[0].widgets).toEqual([widget]);
    d.transferWidget('a', home, other);
    d.dashboardLayout.reload();
    expect(d.pagesOf()[0].widgets).toEqual([]);
    expect(d.pagesOf()[1].widgets[1]).toEqual({ id: 'a', type: 'clock', size: 's' });
    d.renameDashboardPage(other, 'Work');
    d.moveDashboardPage(other, -1);
    expect(d.pagesOf()[0].name).toBe('Work');
    d.resetLayout(home);
    expect(d.pagesOf()[0].widgets).toHaveLength(2);
    expect(d.pagesOf()[1].widgets.length).toBeGreaterThan(2);
    d.removeDashboardPage(home);
    d.removeDashboardPage(other);
    expect(d.pagesOf().map((p) => p.name)).toEqual(['Work']);
  });

  it('ignores malformed pages and retains valid empty pages and widget dimensions', async () => {
    const d = await load({
      pages: [
        null,
        {},
        { id: 'x', name: 4, widgets: [] },
        { id: 'x', name: 'duplicate', widgets: [] },
        { id: 'y', name: 'Y', widgets: [{ id: 'd', type: 'meds', size: 'xl' }] },
      ],
    });
    expect(d.pagesOf()).toEqual([
      { id: 'x', name: '', widgets: [] },
      { id: 'y', name: 'Y', widgets: [] },
    ]);
    d.dashboardLayout.restore({ pages: [] });
    expect(d.pagesOf()).toHaveLength(1);
  });

  it('starts with the default layout on a new device', async () => {
    const d = await load();
    d.resetLayout();
    expect(layoutOf().length).toBeGreaterThan(5);
    expect(layoutOf()[0].type).toBe('clock');
  });
});

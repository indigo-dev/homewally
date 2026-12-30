import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { miniAppsStore } from '../modules/miniAppsStore';
import { fetchIcs } from './icsFetch';
import { defaultWasteSettings, defaultWasteState, wasteSettingsStore, wasteStore } from './waste';
import { refreshWasteIcsIfDue, startWasteIcsRefresh } from './wasteIcsRefresh';

vi.mock('./icsFetch', async (original) => ({ ...(await original<typeof import('./events')>()), fetchIcs: vi.fn() }));

const fetchMock = vi.mocked(fetchIcs);
const HOUR = 60 * 60_000;
const ICS = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT',
  'UID:p1',
  'DTSTART;VALUE=DATE:20260807',
  'SUMMARY:Altpapier',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');
const dates = () => wasteStore.get().bins[0].schedule.customDates;
const enableWapp = (waste: boolean) => miniAppsStore.set((cur) => ({ ...cur, builtInEnabled: { ...cur.builtInEnabled, waste } }));
let caseNo = 0;
let url = '';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 6, 1, 8) });
  fetchMock.mockReset().mockResolvedValue(ICS);
  url = `https://example.org/waste-${++caseNo}.ics`;
  wasteStore.set({
    ...defaultWasteState(),
    bins: [
      {
        id: 'p',
        kind: 'paper',
        name: 'Altpapier',
        color: '#3b82f6',
        active: true,
        schedule: { kind: 'dates', customDates: ['2026-07-10'] },
      },
    ],
  });
  wasteSettingsStore.set({ ...defaultWasteSettings(), icsUrl: url });
  enableWapp(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('waste subscription refresh', () => {
  it('imports new dates and waits 12 hours before loading again', async () => {
    await refreshWasteIcsIfDue();
    expect(dates()).toEqual(['2026-07-10', '2026-08-07']);
    expect(wasteSettingsStore.get().icsLastSyncedAt).toBe(Date.now());

    vi.advanceTimersByTime(11 * HOUR);
    await refreshWasteIcsIfDue();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(HOUR);
    await refreshWasteIcsIfDue();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps the dates after a failure and retries after 30 minutes', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await refreshWasteIcsIfDue();
    expect(dates()).toEqual(['2026-07-10']);
    expect(wasteSettingsStore.get().icsLastSyncedAt).toBeUndefined();
    vi.advanceTimersByTime(HOUR / 2 - 1);
    await refreshWasteIcsIfDue();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await refreshWasteIcsIfDue();
    expect(dates()).toEqual(['2026-07-10', '2026-08-07']);
  });

  it('discards a response whose subscription was removed meanwhile', async () => {
    fetchMock.mockImplementationOnce(async () => {
      wasteSettingsStore.set(defaultWasteSettings());
      return ICS;
    });
    await refreshWasteIcsIfDue();
    expect(dates()).toEqual(['2026-07-10']);
    expect(wasteSettingsStore.get().icsLastSyncedAt).toBeUndefined();
  });

  it('does not load without a subscription or while the Wapp is off', async () => {
    enableWapp(false);
    await refreshWasteIcsIfDue();
    enableWapp(true);
    wasteSettingsStore.set(defaultWasteSettings());
    await refreshWasteIcsIfDue();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps checking on the app clock and stops cleanly', async () => {
    vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
    const stop = startWasteIcsRefresh();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(12 * HOUR + 2 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    stop();
    await vi.advanceTimersByTimeAsync(24 * HOUR);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeCloud } from './family-cloud.mjs';

/** Every phone is its own copy of the app with its own stores, all against one family project. */
const running = [];
const D = 'sharedCalendars';
async function phone(cloud, uid, role = 'editor') {
  vi.resetModules();
  const store = await import('../src/lib/sharedCalendarStore');
  const { createDomainSyncCoordinator } = await import('../backends/firebase/domain-bridge.mjs');
  const adapter = store.createSharedCalendarsAdapter();
  const storage = new IDBFactory();
  let status;
  let sync;
  const connect = async () => {
    sync = createDomainSyncCoordinator({
      device: cloud.device(uid, role),
      domains: { [D]: adapter },
      storage,
      debounceMs: 0,
      retryMs: 20,
      random: () => 0,
      onStatus: (next) => (status = next),
    });
    running.push(sync);
    await sync.reconcile([D], role, { adoptLocal: false });
  };
  await connect();
  return {
    store,
    status: () => status,
    flush: () => sync.flush(),
    writtenBy: (other) => sync.writtenBy(D, other),
    async restart() {
      sync.stop();
      await connect();
    },
    ids: () => Object.keys(store.sharedCalendars.get()).sort(),
    share(key, name = key) {
      const id = store.startSharing(key);
      store.sharedCalendars.set({
        ...store.sharedCalendars.get(),
        [`cal:${id}`]: { kind: 'calendar', source: 'ics', name, memberIds: ['a'], status: 'ok', loadedAt: 1 },
        [`mon:${id}:2027-01`]: {
          kind: 'month',
          events: [{ id: 'e', title: 'Grillen', allDay: true, start: '2027-01-20', end: '2027-01-21' }],
        },
      });
      return id;
    },
  };
}
const active = (cloud) =>
  Object.entries(cloud.rows[D] ?? {})
    .filter(([, row]) => row.state === 'active')
    .map(([id]) => id)
    .sort();
const until = (check) => vi.waitFor(check, { timeout: 2000 });
afterEach(() => running.splice(0).forEach((sync) => sync.stop()));

describe('shared calendars between devices', () => {
  it('reach all devices and disappear everywhere when sharing ends', async () => {
    const cloud = makeCloud();
    const tablet = await phone(cloud, 'tablet');
    const reader = await phone(cloud, 'reader', 'reader');
    const id = tablet.share('ics:1');
    await until(() => expect(reader.ids()).toEqual([`cal:${id}`, `mon:${id}:2027-01`]));
    expect(await tablet.writtenBy('tablet')).toContain(`cal:${id}`);

    tablet.store.stopSharing('ics:1');
    await until(() => expect(reader.ids()).toEqual([]));
    await until(() => expect(tablet.store.calendarShares.get().removing).toEqual({}));
    expect(active(cloud)).toEqual([]);
    // What stays behind tells nothing about the calendar
    expect(JSON.stringify(cloud.rows[D])).not.toMatch(/Grillen|ics:1/);
  });

  it('ending offline is caught up after a restart and only then confirmed', async () => {
    const cloud = makeCloud();
    const tablet = await phone(cloud, 'tablet');
    const id = tablet.share('ics:1');
    await until(() => expect(active(cloud)).toHaveLength(2));
    cloud.net.offline = true;
    tablet.store.stopSharing('ics:1');
    await tablet.flush();
    await tablet.restart();
    expect(tablet.store.calendarShares.get().removing).toEqual({ [id]: 'ics:1' });
    cloud.net.offline = false;
    await tablet.restart();
    await until(() => expect(active(cloud)).toEqual([]));
    await until(() => expect(tablet.store.calendarShares.get().removing).toEqual({}));
  });

  it('removed by another device it does not come back', async () => {
    const cloud = makeCloud();
    const tablet = await phone(cloud, 'tablet');
    const other = await phone(cloud, 'other');
    const id = tablet.share('ics:1');
    await until(() => expect(other.ids()).toHaveLength(2));
    other.store.removeShared([id]);
    await until(() => expect(active(cloud)).toEqual([]));
    await until(() => expect(tablet.store.calendarShares.get().ended).toEqual(['ics:1']));
    await tablet.flush();
    await other.flush();
    expect(tablet.ids()).toEqual([]);
    expect(active(cloud)).toEqual([]);
  });

  it('survives an update by the sharing device while another one removes it, without asking anybody', async () => {
    const cloud = makeCloud();
    const tablet = await phone(cloud, 'tablet');
    const other = await phone(cloud, 'other');
    const id = tablet.share('ics:1');
    await until(() => expect(other.ids()).toHaveLength(2));
    const all = tablet.store.sharedCalendars.get();
    tablet.store.sharedCalendars.set({ ...all, [`cal:${id}`]: { ...all[`cal:${id}`], loadedAt: 2 } });
    other.store.removeShared([id]);
    await until(() => expect(active(cloud)).toEqual([]));
    await until(() => expect(tablet.ids()).toEqual([]));
    expect(tablet.status().conflicts).toEqual([]);
    expect(other.status().conflicts).toEqual([]);
  });

  it('switching quickly leaves exactly the last state', async () => {
    const cloud = makeCloud();
    const tablet = await phone(cloud, 'tablet');
    const other = await phone(cloud, 'other');
    let id;
    for (let i = 0; i < 5; i++) {
      id = tablet.share('ics:1');
      await Promise.resolve();
      if (i < 4) tablet.store.stopSharing('ics:1');
    }
    await until(() => expect(active(cloud)).toEqual([`cal:${id}`, `mon:${id}:2027-01`]));
    await until(() => expect(other.ids()).toEqual(active(cloud)));
    await until(() => expect(tablet.store.calendarShares.get().removing).toEqual({}));
  });

  it('a device that lost its storage removes nothing of the others', async () => {
    const cloud = makeCloud();
    const tablet = await phone(cloud, 'tablet');
    const other = await phone(cloud, 'other');
    tablet.share('ics:1');
    await until(() => expect(other.ids()).toHaveLength(2));
    other.store.sharedCalendars.set({});
    await other.flush();
    await until(() => expect(other.ids()).toHaveLength(2));
    expect(active(cloud)).toHaveLength(2);
  });

  it('waits for the family before it reports that everything ended', async () => {
    const cloud = makeCloud();
    const tablet = await phone(cloud, 'tablet');
    tablet.share('ics:1');
    await until(() => expect(active(cloud)).toHaveLength(2));
    expect(await tablet.store.stopSharingAll()).toBe(true);
    expect(active(cloud)).toEqual([]);
    tablet.share('ics:1');
    await until(() => expect(active(cloud)).toHaveLength(2));
    cloud.net.offline = true;
    expect(await tablet.store.stopSharingAll(50)).toBe(false);
  });
});

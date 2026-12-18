import { afterEach, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { startSync } from '../backends/firebase/restart.mjs';

afterEach(() => vi.useRealTimers());
const error = (code) => Object.assign(Error(code), { code });
function fixture() {
  const storage = new IDBFactory(),
    events = new EventTarget();
  const snapshot = { role: 'editor', rows: {} };
  const device = {
    uid: 'a',
    epoch: 1,
    projectId: 'demo-one',
    shoppingSnapshot: vi.fn(async () => structuredClone(snapshot)),
    applyShopping: vi.fn(),
  };
  let online = true;
  const statuses = [];
  const options = { storage, events, online: () => online, random: () => 0, report: (value) => statuses.push(value) };
  const start = () => startSync(device, options);
  const network = (enabled) => {
    online = enabled;
    events.dispatchEvent(new Event(enabled ? 'online' : 'offline'));
  };
  const wait = async (value) => {
    for (let i = 0; i < 1000; i++) {
      if (statuses.at(-1) === value) return;
      await new Promise((resolve) => setImmediate(resolve));
    }
    throw Error('Expected ' + value + ', saw ' + statuses.join(','));
  };
  return { start, device, events, network, wait, statuses, snapshot };
}

it('backs off after transient errors, resets after success and avoids retries on denied access', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const { start, device, wait, events } = fixture();
  device.shoppingSnapshot.mockRejectedValueOnce(error('unavailable')).mockRejectedValueOnce(error('deadline-exceeded'));
  const session = await start();
  await wait('retry');
  vi.advanceTimersByTime(999);
  expect(device.shoppingSnapshot).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1);
  for (let i = 0; i < 1000 && !vi.getTimerCount(); i++) await new Promise((r) => setImmediate(r));
  vi.advanceTimersByTime(1999);
  expect(device.shoppingSnapshot).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(1);
  await wait('synced');
  device.shoppingSnapshot.mockRejectedValueOnce(error('unavailable')).mockRejectedValueOnce(error('permission-denied'));
  events.dispatchEvent(new Event('focus'));
  await wait('retry');
  vi.advanceTimersByTime(1000);
  await wait('blocked');
  events.dispatchEvent(new Event('online'));
  expect(device.shoppingSnapshot).toHaveBeenCalledTimes(5);
  expect(vi.getTimerCount()).toBe(0);
  await session.close();
});

it('pauses quota retries for at least one minute and cancels pending timers on close', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const { start, device, wait, events } = fixture();
  device.shoppingSnapshot.mockRejectedValueOnce(error('resource-exhausted'));
  const session = await start();
  await wait('quota');
  events.dispatchEvent(new Event('focus'));
  vi.advanceTimersByTime(59999);
  expect(device.shoppingSnapshot).toHaveBeenCalledTimes(1);
  await session.close();
  expect(vi.getTimerCount()).toBe(0);
});

it('ignores a delayed server response after account change without sending queued data', async () => {
  const { start, device, network, wait } = fixture();
  let changed;
  device.watchIdentity = (stop) => {
    changed = stop;
    return () => {};
  };
  const session = await start();
  await wait('synced');
  network(false);
  await session.enqueue('add');
  const request = Promise.withResolvers(),
    entered = Promise.withResolvers();
  device.shoppingSnapshot.mockImplementationOnce(() => {
    entered.resolve();
    return request.promise;
  });
  network(true);
  await entered.promise;
  changed();
  request.resolve({ role: 'editor', rows: {} });
  await wait('binding-changed');
  await session.close();
  expect(device.applyShopping).not.toHaveBeenCalled();
});

it.each(['projectId', 'epoch', 'uid'])('stops the old sender on changed %s', async (key) => {
  const { start, device, network, wait } = fixture();
  const session = await start();
  await wait('synced');
  network(false);
  await session.enqueue('add');
  device[key] = key === 'epoch' ? 2 : 'other';
  network(true);
  await wait('binding-changed');
  await expect(session.enqueue('add')).rejects.toThrow('Inactive');
  expect(device.applyShopping).not.toHaveBeenCalled();
  await session.close();
});

it('keeps offline changes until membership is checked on reconnect and clears them after revocation', async () => {
  const { start, network, wait, snapshot, device } = fixture();
  const session = await start();
  await wait('synced');
  network(false);
  await session.enqueue('add', 'bread');
  expect(device.shoppingSnapshot).toHaveBeenCalledTimes(1);
  snapshot.revoked = true;
  network(true);
  await wait('revoked');
  expect((await session.view()).pending).toBe(0);
  expect(device.applyShopping).not.toHaveBeenCalled();
  await session.close();
});

it('stops cleanly with epoch-changed when the backend advances the data epoch', async () => {
  const { start, device, wait } = fixture();
  device.shoppingSnapshot.mockRejectedValueOnce(error('epoch-changed'));
  const session = await start();
  await wait('epoch-changed');
  expect(device.applyShopping).not.toHaveBeenCalled();
  await session.close();
});

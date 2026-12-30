import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
// @ts-expect-error plain JavaScript module of the sync runtime
import { openDomainJournal } from '../../backends/firebase/domain-sync.mjs';
// @ts-expect-error plain JavaScript module of the sync runtime
import { openJournal } from '../../backends/firebase/journal.mjs';
import { dropDomainJournals, dropUnboundJournals } from './familyJournals';

const demo = vi.hoisted(() => ({ on: false }));
vi.mock('./publicDemo', async (original) => ({
  ...(await original<typeof import('./publicDemo')>()),
  get publicDemo() {
    return demo.on;
  },
}));

const device = (uid: string, epoch = 1) => ({
  uid,
  projectId: 'demo',
  epoch,
  shoppingSnapshot: async () => ({ role: 'editor', rows: {} }),
  domainSnapshot: async () => ({ role: 'editor', rows: {} }),
});
const databases = async () => (await indexedDB.databases()).map((db) => db.name).sort();

async function fill() {
  const open = [];
  for (const uid of ['now', 'earlier']) {
    const shopping = await openJournal(device(uid));
    const health = await openDomainJournal(device(uid), 'health');
    await health.saveBaseline({ a: { payload: { text: 'Befund' }, revision: 1, generation: 'g' } });
    open.push(shopping, health);
  }
  return open;
}

beforeEach(() => {
  demo.on = false;
  vi.stubGlobal('indexedDB', new IDBFactory());
  localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('deletes all journals of a disconnected device, even while another tab has them open', async () => {
  const [, health] = await fill();
  expect(await databases()).toEqual(['fc.family.domains', 'fc.family.pilot']);
  await dropUnboundJournals();
  expect(await databases()).toEqual([]);
  // The other tab cannot bring its content back.
  await expect(health.saveBaseline({})).rejects.toThrow();
  expect(await databases()).toEqual([]);
});

it('keeps the journals of a connected device and never acts from the demo', async () => {
  await fill();
  localStorage.setItem('fc.family.pilot.binding', '{}');
  await dropUnboundJournals();
  expect(await databases()).toHaveLength(2);
  localStorage.clear();
  demo.on = true;
  await dropUnboundJournals();
  expect(await databases()).toHaveLength(2);
});

it('deletes only the area journals after a revocation', async () => {
  const [shopping] = await fill();
  localStorage.setItem('fc.family.pilot.binding', '{}');
  await dropDomainJournals();
  expect(await databases()).toEqual(['fc.family.pilot']);
  expect((await shopping.view()).pending).toBe(0);
});

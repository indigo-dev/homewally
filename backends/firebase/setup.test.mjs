import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { connectDevice, verifyEmulators } from './pilot.mjs';
import { inspectEmulator, setupEmulator } from './setup-emulator.mjs';
import { inventory, prepare } from './template.mjs';
import { ownerRequest } from './owner.mjs';

test('preflight, anonymous access checks, idempotent first owner and foreign data', async (t) => {
  verifyEmulators(process.env);
  const dir = await mkdtemp(join(tmpdir(), 'homewally-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await assert.rejects(inspectEmulator(dir), /incomplete/);
  const initial = await inventory(dir);
  for (const name of initial.missing) {
    const steps = [];
    await assert.rejects(
      prepare(dir, (step) => {
        steps.push(step);
        throw Error('interrupted');
      }),
      /interrupted/,
    );
    assert.deepEqual(steps, [name]);
  }
  assert.deepEqual((await prepare(dir, () => assert.fail('replayed completed step'))).missing, []);
  assert.equal(await setupEmulator(dir), 'waiting');
  assert.equal((await inspectEmulator(dir)).accounts.size, 0);
  const device = await connectDevice('first');
  t.after(device.disconnect);
  await assert.rejects(setupEmulator(dir, 'missing'), /admin/);
  assert.equal(await setupEmulator(dir, device.uid), 'created');
  const first = await ownerRequest('/config/family');
  assert.equal(await setupEmulator(dir, device.uid), 'ready');
  assert.deepEqual(await ownerRequest('/config/family'), first);
  assert.equal((await device.shoppingSnapshot()).role, 'admin');
  const other = await connectDevice('second');
  t.after(other.disconnect);
  await assert.rejects(setupEmulator(dir, other.uid), /admin/);
  // A completed project with an incompatible schema must not be repaired in place.
  const replaceConfig = async (fields) =>
    ownerRequest(':commit', { writes: [{ update: { name: first.name, fields }, currentDocument: { exists: true } }] });
  await replaceConfig({ ...first.fields, schema: { integerValue: '2' } });
  await assert.rejects(setupEmulator(dir, device.uid), /version/);
  assert.equal((await ownerRequest('/config/family')).fields.schema.integerValue, '2');
  await replaceConfig(first.fields);
  const restored = await ownerRequest('/config/family');
  const name = first.name.replace('/config/family', '/other/example');
  await ownerRequest(':commit', {
    writes: [{ update: { name, fields: { test: { booleanValue: true } } }, currentDocument: { exists: false } }],
  });
  await assert.rejects(setupEmulator(dir, device.uid), /data/);
  assert.deepEqual(await ownerRequest('/config/family'), restored);
});

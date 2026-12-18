import { expectedDevice } from '../backends/firebase/device-binding.mjs';
import { it, expect, vi } from 'vitest';
import { grantFirst, targetFor } from '../backends/firebase/cloud-device.mjs';
const target = targetFor('private-household', '123456', '1:123456:web:abcdef');
const uid = 'test_device';
const account = { localId: uid, lastLoginAt: '123' };
function mock({ users = [account], list = {}, status = 'partial' } = {}) {
  const call = vi
    .fn()
    .mockResolvedValueOnce({ users })
    .mockResolvedValueOnce(list)
    .mockResolvedValueOnce({ writeResults: [{}, {}] });
  return { call, verify: vi.fn(async () => ({ call, status })) };
}
it('pins the project, app, number and Frankfurt before any calls', () => {
  expect(target.region).toBe('europe-west3');
  expect(Object.isFrozen(target)).toBe(true);
  for (const id of ['demo-homewally', 'a/b', 'localhost:8080']) expect(() => targetFor(id, target.number, target.appId)).toThrow();
  for (const app of [undefined, '1:123456:android:abc', '1:987:web:abc', '1:123456:web:abc/config'])
    expect(() => targetFor(target.project, target.number, app)).toThrow();
});
it('grants only a confirmed UID in an empty verified installation, atomically', async () => {
  const { verify, call } = mock();
  await grantFirst(target, uid, verify);
  expect(verify).toHaveBeenCalledWith(target);
  expect(call.mock.calls[0][1]).toEqual({ localId: [uid] });
  const [url, { writes }] = call.mock.calls[2];
  const root = 'projects/private-household/databases/(default)/documents';
  expect(url).toBe('https://firestore.googleapis.com/v1/' + root + ':commit');
  expect(writes.map((x) => x.update.name)).toEqual([root + '/config/family', root + '/devices/' + uid]);
  expect(writes.every((x) => x.currentDocument.exists === false)).toBe(true);
  expect(writes[0].update.fields.adminUid.stringValue).toBe(uid);
  expect(writes[1].update.fields).toEqual({ role: { stringValue: 'admin' }, active: { booleanValue: true } });
});
it('never commits for ambiguous accounts, stale scans or occupied projects', async () => {
  for (const data of [
    { status: 'match' },
    { status: 'blocked' },
    { list: { collectionIds: ['config'] } },
    { list: { nextPageToken: 'more' } },
    { users: [] },
    { users: [account, account] },
    ...[
      { localId: 'other' },
      { disabled: true },
      { email: 'user@example.org' },
      { providerUserInfo: [{}] },
      { customAttributes: '{}' },
    ].map((extra) => ({ users: [{ ...account, ...extra }] })),
  ]) {
    const { verify, call } = mock(data);
    await expect(grantFirst(target, uid, verify)).rejects.toThrow();
    expect(call.mock.calls.some(([url]) => url.endsWith(':commit'))).toBe(false);
  }
  const { verify } = mock();
  await expect(grantFirst(target, 'bad/id', verify)).rejects.toThrow();
  expect(verify).not.toHaveBeenCalled();
});

it('resumes only the bound project, web app and epoch and never silently re-enrolls', () => {
  const original = { uid, epoch: 1, projectId: target.project, appId: target.appId };
  const open = (binding, enroll = false) => expectedDevice(binding, enroll, target.project, target.appId);
  expect(open(null, true)).toBeNull();
  expect(open(original)).toBe(uid);
  expect(() => open(original, true)).toThrow();
  expect(() => open(null)).toThrow();
  for (const patch of [{ appId: undefined }, { appId: 'other' }, { projectId: 'other' }, { epoch: 2 }, { uid: null }, { uid: '' }])
    expect(() => open({ ...original, ...patch })).toThrow();
  expect(expectedDevice({ ...original, epoch: 2 }, false, target.project, target.appId, 2)).toBe(uid);
  expect(expectedDevice({ ...original, appId: undefined }, false, target.project, undefined)).toBe(uid);
});

it('replaces only the verified active owner with version preconditions and preserves the epoch', async () => {
  for (const active of [true, false]) {
    const call = vi
      .fn()
      .mockResolvedValueOnce({ users: [account] })
      .mockResolvedValueOnce({ updateTime: 'one', fields: { adminUid: { stringValue: 'old' }, epoch: { integerValue: '1' } } })
      .mockResolvedValueOnce({ updateTime: 'two', fields: { role: { stringValue: 'admin' }, active: { booleanValue: active } } })
      .mockResolvedValueOnce({ writeResults: [{}, {}, {}] });
    const result = grantFirst(target, uid, async () => ({ call, status: 'match' }), 'old');
    if (!active) {
      await expect(result).rejects.toThrow('recovery');
      expect(call).toHaveBeenCalledTimes(3);
      continue;
    }
    await result;
    const { writes } = call.mock.calls[3][1];
    expect(writes.map((w) => w.currentDocument)).toEqual([{ exists: false }, { updateTime: 'two' }, { updateTime: 'one' }]);
    expect(writes[1].update.fields.active.booleanValue).toBe(false);
    expect(writes[2].update.fields).toEqual({ adminUid: { stringValue: uid }, epoch: { integerValue: '1' } });
  }
});

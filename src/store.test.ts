import { beforeEach, describe, expect, it } from 'vitest';
import { configStore, defaultConfig } from './lib/config';
import { deviceMemberStore, selectedStore, storeActions } from './store';

describe('per-device owner profile (deviceMemberStore)', () => {
  beforeEach(() => {
    localStorage.clear();
    configStore.restore(defaultConfig());
    deviceMemberStore.set(null);
    selectedStore.set([]);
    configStore.set((cur) => ({
      ...cur,
      members: [
        { id: 'papa', name: 'Papa', color: '#2563eb', avatar: { type: 'initials' } },
        { id: 'mama', name: 'Mama', color: '#e11d48', avatar: { type: 'initials' } },
      ],
    }));
  });

  it('defaults to null (whole family) and consistently filters selectedStore when assigned to one member', () => {
    expect(deviceMemberStore.get()).toBeNull();
    storeActions.setDeviceMember('papa');
    expect(deviceMemberStore.get()).toBe('papa');
    expect(selectedStore.get()).toEqual(['papa']);

    // Temporary peek at everyone resets cleanly back to device owner on idle reset
    storeActions.showAll();
    expect(selectedStore.get()).toEqual([]);
    storeActions.resetMemberFilter();
    expect(selectedStore.get()).toEqual(['papa']);

    // Switching back to everyone clears filter and owner
    storeActions.setDeviceMember(null);
    expect(deviceMemberStore.get()).toBeNull();
    expect(selectedStore.get()).toEqual([]);
  });

  it('ignores unknown IDs and clears device owner when that member is deleted or replaced away', () => {
    storeActions.setDeviceMember('ghost');
    expect(deviceMemberStore.get()).toBeNull();

    storeActions.setDeviceMember('mama');
    expect(deviceMemberStore.get()).toBe('mama');
    storeActions.removeMember('mama');
    expect(deviceMemberStore.get()).toBeNull();
    expect(selectedStore.get()).toEqual([]);

    storeActions.setDeviceMember('papa');
    storeActions.replaceConfig({ ...defaultConfig(), members: [] });
    expect(deviceMemberStore.get()).toBeNull();
    expect(selectedStore.get()).toEqual([]);
  });
});

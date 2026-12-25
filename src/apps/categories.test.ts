import { describe, expect, it } from 'vitest';
import {
  appIconSizeOf,
  appsSettingsStore,
  appsViewOrderOf,
  categorizeApp,
  groupAppsByCategory,
  moveAppsViewInOrder,
  moveAppsViewToIndex,
  updateAppsSettings,
} from './categories';

describe('Android app categorization', () => {
  it('prefers native Android ApplicationInfo categories when present', () => {
    expect(categorizeApp({ packageName: 'com.foo.bar', label: 'Mystery', category: 0 })).toBe('games');
    expect(categorizeApp({ packageName: 'com.foo.bar', label: 'Mystery', category: 2 })).toBe('media');
    expect(categorizeApp({ packageName: 'com.foo.bar', label: 'Mystery', category: 6 })).toBe('navigation');
  });

  it('falls back cleanly to package/label heuristics and system flag when category is undefined', () => {
    expect(categorizeApp({ packageName: 'com.netflix.mediaclient', label: 'Netflix', category: -1 })).toBe('media');
    expect(categorizeApp({ packageName: 'com.whatsapp', label: 'WhatsApp', category: -1 })).toBe('communication');
    expect(categorizeApp({ packageName: 'io.homeassistant.companion.android', label: 'Home Assistant', category: -1 })).toBe(
      'productivity',
    );
    expect(categorizeApp({ packageName: 'com.vendor.sys', label: 'Updater', category: -1, system: true })).toBe('tools');
    expect(categorizeApp({ packageName: 'com.example.custom', label: 'Custom App', category: -1 })).toBe('more');
  });

  it('groups apps into non-empty ordered category sections', () => {
    const groups = groupAppsByCategory([
      { packageName: 'com.netflix.mediaclient', activity: '.Main', label: 'Netflix', category: -1 },
      { packageName: 'com.whatsapp', activity: '.Main', label: 'WhatsApp', category: -1 },
      { packageName: 'com.spotify.music', activity: '.Main', label: 'Spotify', category: 1 },
    ]);
    expect(groups.map((g) => g.meta.id)).toEqual(['media', 'communication']);
    expect(groups[0].apps.map((a) => a.label)).toEqual(['Netflix', 'Spotify']);
  });

  it('persists defaultView preference between all and categories with safe fallback', () => {
    appsSettingsStore.restore({});
    expect(appsSettingsStore.get().defaultView).toBe('all');
    updateAppsSettings({ defaultView: 'categories' });
    expect(appsSettingsStore.get().defaultView).toBe('categories');
    appsSettingsStore.restore({ defaultView: 'invalid' });
    expect(appsSettingsStore.get().defaultView).toBe('all');
  });

  it('derives and reorders Android drawer views so the first entry is the start view', () => {
    appsSettingsStore.restore({});
    expect(appsViewOrderOf(appsSettingsStore.get())).toEqual(['all', 'categories']);
    moveAppsViewInOrder('categories', -1);
    expect(appsSettingsStore.get().defaultView).toBe('categories');
    expect(appsViewOrderOf(appsSettingsStore.get())).toEqual(['categories', 'all']);
    moveAppsViewToIndex('all', 0);
    expect(appsSettingsStore.get().defaultView).toBe('all');
    expect(appsViewOrderOf(appsSettingsStore.get())).toEqual(['all', 'categories']);
  });

  it('defaults iconSize to small on phones and normal on tablets, while persisting explicit small/normal/large overrides', () => {
    appsSettingsStore.restore({});
    expect(appsSettingsStore.get().iconSize).toBeUndefined();
    expect(appIconSizeOf(appsSettingsStore.get(), false)).toBe('normal');
    expect(appIconSizeOf(appsSettingsStore.get(), true)).toBe('small');

    updateAppsSettings({ iconSize: 'normal' });
    expect(appsSettingsStore.get().iconSize).toBe('normal');
    expect(appIconSizeOf(appsSettingsStore.get(), true)).toBe('normal');
    expect(appIconSizeOf(appsSettingsStore.get(), false)).toBe('normal');

    updateAppsSettings({ iconSize: 'large' });
    expect(appsSettingsStore.get().iconSize).toBe('large');
    expect(appIconSizeOf(appsSettingsStore.get(), true)).toBe('large');
    expect(appIconSizeOf(appsSettingsStore.get(), false)).toBe('large');

    updateAppsSettings({ iconSize: 'small' });
    expect(appsSettingsStore.get().iconSize).toBe('small');
    expect(appIconSizeOf(appsSettingsStore.get(), false)).toBe('small');
    expect(appIconSizeOf(appsSettingsStore.get(), true)).toBe('small');

    appsSettingsStore.restore({ iconSize: 'invalid' });
    expect(appsSettingsStore.get().iconSize).toBeUndefined();
    expect(appIconSizeOf(appsSettingsStore.get(), false)).toBe('normal');
    expect(appIconSizeOf(appsSettingsStore.get(), true)).toBe('small');
  });
});

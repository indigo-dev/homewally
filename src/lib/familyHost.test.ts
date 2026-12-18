import { it, expect } from 'vitest';
import { familyHost } from './familyHost';
it('restricts private builds to their own host and excludes demos and regular releases', () => {
  const local = 'http://127.0.0.1:5198';
  expect(familyHost('family-pwa', false, 'web', local, false)).toBe('admin');
  expect(familyHost('family-android', false, 'android', 'https://localhost', false)).toBe('guest');
  for (const mode of ['production', 'native', 'family-cloud', 'family-guest', 'family', 'windows', 'family-pwa', 'family-android']) {
    expect(familyHost(mode, false, 'web', 'https://localhost', false)).toBe(mode === 'production' ? 'regular' : 'off');
    expect(familyHost(mode, false, 'web', 'https://indigo-dev.github.io', false)).toBe(mode === 'production' ? 'regular' : 'off');
    expect(familyHost(mode, true, 'web', local, true)).toBe('off');
    expect(familyHost(mode, true, 'android', 'https://localhost', true)).toBe('off');
    expect(familyHost(mode, false, 'android', local, false)).toBe('off');
    if (mode !== 'family-pwa') expect(familyHost(mode, false, 'web', local, false)).toBe('off');
    if (mode === 'native') expect(familyHost(mode, false, 'android', 'https://localhost', false)).toBe('regular');
    else if (mode !== 'family-android') expect(familyHost(mode, false, 'android', 'https://localhost', false)).toBe('off');
  }
  expect(familyHost('family', true, 'web', 'http://127.0.0.1:5197', false)).toBe('emulator');
  expect(familyHost('family-guest', true, 'web', 'http://127.0.0.1:5199', false)).toBe('guest');
  expect(familyHost('native', false, 'ios', 'capacitor://localhost', false)).toBe('regular');
  expect(familyHost('native', false, 'ios', 'https://localhost', false)).toBe('regular');
  expect(familyHost('native', false, 'ios', 'capacitor://localhost', true)).toBe('off');
  expect(familyHost('windows', false, 'windows', 'https://homewally.local', false)).toBe('regular');
  expect(familyHost('windows', false, 'windows', 'https://homewally.local', true)).toBe('off');
  expect(familyHost('windows', false, 'windows', 'http://homewally.local', false)).toBe('off');
});

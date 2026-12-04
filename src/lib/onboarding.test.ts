import { beforeEach, describe, expect, it } from 'vitest';
import { defaultConfig } from './config';
import { demoId, uid } from './id';
import { markOnboardingDone, onboardingStore, shouldAutoShowOnboarding } from './onboarding';

beforeEach(() => {
  onboardingStore.set({ done: false });
});

describe('onboarding auto-launch logic', () => {
  it('shows automatically on a fresh install or demo-only config', () => {
    const empty = defaultConfig();
    expect(shouldAutoShowOnboarding(empty)).toBe(true);

    const demoOnly = defaultConfig();
    demoOnly.members = [{ id: demoId(), name: 'Demo', color: '#2563eb', avatar: { type: 'initials' } }];
    expect(shouldAutoShowOnboarding(demoOnly)).toBe(true);
  });

  it('skips auto-launch once completed or when real family members exist', () => {
    const empty = defaultConfig();
    markOnboardingDone();
    expect(shouldAutoShowOnboarding(empty)).toBe(false);

    onboardingStore.set({ done: false });
    const real = defaultConfig();
    real.members = [{ id: uid(), name: 'Daniel', color: '#2563eb', avatar: { type: 'initials' } }];
    expect(shouldAutoShowOnboarding(real)).toBe(false);
  });
});

import { useEffect, useState } from 'react';
import type { AppConfig } from '../types';
import { isDemoId } from './id';
import { isRecord, persisted } from './persisted';

export interface OnboardingState {
  done: boolean;
}

function parseOnboarding(raw: unknown): OnboardingState {
  if (!isRecord(raw)) return { done: false };
  return { done: raw.done === true };
}

/** Persisted per device (cleared automatically on factory reset via the `fc.` prefix). */
export const onboardingStore = persisted<OnboardingState>('fc.onboarding', parseOnboarding);

/** Returns true only on fresh installs (no real non-demo members or calendars configured yet). */
export function shouldAutoShowOnboarding(config: AppConfig, state = onboardingStore.get()): boolean {
  if (state.done) return false;
  const hasRealMembers = config.members.some((m) => !isDemoId(m.id));
  const hasRealCalendars = config.calendars.some((c) => !isDemoId(c.id));
  return !hasRealMembers && !hasRealCalendars;
}

export function markOnboardingDone(): void {
  onboardingStore.set({ done: true });
}

const listeners = new Set<() => void>();

/** Triggers opening the interactive Onboarding Wizard from anywhere (e.g. Settings → About). */
export function requestOnboardingOpen(): void {
  for (const fn of listeners) fn();
}

export function useOnboardingRequest(onOpen: () => void): void {
  useEffect(() => {
    listeners.add(onOpen);
    return () => {
      listeners.delete(onOpen);
    };
  }, [onOpen]);
}

export function useOnboardingOpen(config: AppConfig) {
  const [open, setOpen] = useState(() => shouldAutoShowOnboarding(config));
  useOnboardingRequest(() => setOpen(true));
  return {
    open,
    close: () => {
      markOnboardingDone();
      setOpen(false);
    },
  };
}

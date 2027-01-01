import { useSyncExternalStore } from 'react';
import type { Settings } from '../types';
import { switchModule } from './transition';

/** A design worn for a moment. It lives only in memory: a reload, a back-up or another device never sees it. */
export type TryLook = Pick<Settings, 'style'> & Partial<Pick<Settings, 'theme'>>;

let look: TryLook | null = null;
const listeners = new Set<() => void>();

export const getTryLook = () => look;

/** `fade` blends the whole picture from one design into the next. */
export function setTryLook(next: TryLook | null, fade = false) {
  if (look === next) return;
  const apply = () => {
    look = next;
    listeners.forEach((listener) => listener());
  };
  if (fade) switchModule(apply, 1);
  else apply();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useTryLook = () => useSyncExternalStore(subscribe, getTryLook, getTryLook);

/** The settings the app is drawn with. Everything that saves keeps using the stored ones. */
export const withTryLook = (settings: Settings, trying: TryLook | null): Settings => (trying ? { ...settings, ...trying } : settings);

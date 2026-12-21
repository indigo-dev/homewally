import type { MedFeatureId } from './meds';

export type MedView = MedFeatureId | 'history';
let pending: MedView | undefined;
const listeners = new Set<(view: MedView) => void>();

export function requestMedView(view: MedView): void {
  if (listeners.size) listeners.forEach((listener) => listener(view));
  else pending = view;
}

export function onMedViewRequest(listener: (view: MedView) => void): () => void {
  listeners.add(listener);
  if (pending) {
    listener(pending);
    pending = undefined;
  }
  return () => listeners.delete(listener);
}

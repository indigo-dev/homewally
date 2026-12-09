export type FinanceTab = 'expenses' | 'allowance' | 'chores';

let pending: FinanceTab | undefined;
const listeners = new Set<(tab: FinanceTab) => void>();

export function requestFinanceTab(tab: FinanceTab): void {
  if (listeners.size) listeners.forEach((listener) => listener(tab));
  else pending = tab;
}

export function onFinanceTabRequest(listener: (tab: FinanceTab) => void): () => void {
  listeners.add(listener);
  if (pending) {
    listener(pending);
    pending = undefined;
  }
  return () => listeners.delete(listener);
}

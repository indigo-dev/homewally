export type FinanceTab = 'expenses' | 'allowance' | 'chores';

type Request = { tab: FinanceTab; target?: string };
let pending: Request | undefined;
const listeners = new Set<(request: Request) => void>();

export function requestFinanceTab(tab: FinanceTab, target?: string): void {
  if (listeners.size) listeners.forEach((listener) => listener({ tab, target }));
  else pending = { tab, target };
}

export function onFinanceTabRequest(listener: (request: Request) => void): () => void {
  listeners.add(listener);
  if (pending) {
    listener(pending);
    pending = undefined;
  }
  return () => listeners.delete(listener);
}

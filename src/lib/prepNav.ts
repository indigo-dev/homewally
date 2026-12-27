export type PrepTarget = 'blackout' | 'dashboard' | 'expiring' | 'low' | 'checklist' | 'inventory' | 'water';

let target: PrepTarget | undefined;
let show: ((target: PrepTarget) => void) | undefined;

export function requestPrepTarget(next: PrepTarget) {
  if (show) show(next);
  else target = next;
}

export function pendingPrepTarget() {
  return target;
}

export function onPrepRequest(open: (next: PrepTarget) => void) {
  target = undefined;
  show = open;
  return () => {
    if (show === open) show = undefined;
  };
}

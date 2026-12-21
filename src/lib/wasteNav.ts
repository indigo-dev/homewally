export const WASTE_DESTINATIONS = ['upcoming', 'list', 'month', 'bins', 'import', 'shift'] as const;
export type WasteDestination = (typeof WASTE_DESTINATIONS)[number];

let pending: WasteDestination | undefined;
let handler: ((view: WasteDestination) => void) | undefined;

export function requestWasteView(view: WasteDestination) {
  if (handler) handler(view);
  else pending = view;
}
export function onWasteRequest(open: (view: WasteDestination) => void) {
  handler = open;
  if (pending) {
    open(pending);
    pending = undefined;
  }
  return () => {
    if (handler === open) handler = undefined;
  };
}

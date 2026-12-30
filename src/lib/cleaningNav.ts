export type CleaningView = 'todo' | 'work';

let requested: string | undefined;
type Open = (view: CleaningView, memberId?: string) => void;
let requestedView: Parameters<Open> | undefined;
let show: Open | undefined;

export function requestCleaning(id?: string) {
  requested = id;
}

export function pendingCleaning() {
  return requested;
}

/** Opens a view of the cleaning plan, for one person or the whole household, also while it is already open. */
export function requestCleaningView(view: CleaningView, memberId?: string) {
  if (show) show(view, memberId);
  else requestedView = [view, memberId];
}

export function onCleaningViewRequest(open: Open) {
  show = open;
  if (requestedView) {
    open(...requestedView);
    requestedView = undefined;
  }
  return () => {
    if (show === open) show = undefined;
  };
}

export type BoardView = 'supplies' | 'rules';

let pending: BoardView | undefined;
let show: ((view: BoardView) => void) | undefined;

export function requestFlatshareView(view: BoardView) {
  if (show) show(view);
  else pending = view;
}

export function onFlatshareViewRequest(open: (view: BoardView) => void) {
  show = open;
  if (pending) {
    open(pending);
    pending = undefined;
  }
  return () => {
    if (show === open) show = undefined;
  };
}

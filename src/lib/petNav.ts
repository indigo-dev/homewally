import type { PetView } from './pets';
let view: PetView | undefined;
let selectView: ((next: PetView) => void) | undefined;
export function requestPetView(next: PetView) {
  if (selectView) selectView(next);
  else {
    target = undefined;
    view = next;
  }
}
export function onPetView(fn: (next: PetView) => void) {
  selectView = fn;
  if (view) fn(view);
  view = undefined;
  return () => {
    if (selectView === fn) selectView = undefined;
  };
}
let target: string | undefined;
let show: ((id: string) => void) | undefined;
export function requestPetTask(id?: string) {
  view = undefined;
  if (id && show) {
    show(id);
    return;
  }
  target = id;
}
export function onPetTaskRequest(open: (id: string) => void) {
  show = open;
  target = undefined;
  return () => {
    if (show === open) show = undefined;
  };
}
export function pendingPetTask() {
  return target;
}

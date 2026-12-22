let target: string | undefined;
let show: ((id: string) => void) | undefined;
export function requestPetTask(id?: string) {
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

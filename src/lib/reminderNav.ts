let target: string | undefined;

export function requestReminder(id?: string) {
  target = id;
}

export function pendingReminder() {
  return target;
}

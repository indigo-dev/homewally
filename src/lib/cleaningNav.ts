let requested: string | undefined;

export function requestCleaning(id?: string) {
  requested = id;
}

export function pendingCleaning() {
  return requested;
}

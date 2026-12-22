import { useEffect, useSyncExternalStore } from 'react';

interface Snapshot<T> {
  data?: T;
  updated?: number;
  failed?: boolean;
  loading: boolean;
}

/** A board and its widgets share the request, its original timestamp and any later failure. */
export function departureFeed<T>(load: () => Promise<T>, ttl: number, interval = ttl) {
  let current: Snapshot<T> = { loading: true };
  let pending: Promise<T> | undefined;
  const listeners = new Set<() => void>();
  function publish(next: Snapshot<T>) {
    current = next;
    listeners.forEach((notify) => notify());
  }
  function fetchData(force = false): Promise<T> {
    if (pending) return pending;
    if (!force && !current.failed && current.data !== undefined && current.updated !== undefined && Date.now() - current.updated < ttl)
      return Promise.resolve(current.data);
    pending = load().then(
      (data) => {
        pending = undefined;
        publish({ data, updated: Date.now(), loading: false });
        return data;
      },
      (error: unknown) => {
        pending = undefined;
        publish({ ...current, failed: true, loading: false });
        throw error;
      },
    );
    publish({ ...current, loading: true });
    return pending;
  }
  function refresh(force = true) {
    // fetchData publishes failures to all subscribers; voice callers handle the rejection directly.
    return fetchData(force).catch(() => undefined);
  }
  function subscribe(notify: () => void) {
    listeners.add(notify);
    return () => {
      listeners.delete(notify);
    };
  }
  return { snapshot: () => current, subscribe, fetchData, refresh, interval };
}

export type DepartureFeed<T> = ReturnType<typeof departureFeed<T>>;

export function useDepartureFeed<T>(feed: DepartureFeed<T> | undefined, now: Date) {
  const state = useSyncExternalStore<Snapshot<T> | undefined>(feed?.subscribe ?? noopSubscribe, feed?.snapshot ?? emptySnapshot);
  useEffect(() => {
    if (!feed) return;
    let disposed = false;
    let timer: number;
    const resume = async () => {
      if (document.visibilityState !== 'visible') return;
      await feed.refresh(false);
      if (disposed) return;
      const { updated, failed } = feed.snapshot();
      const elapsed = updated === undefined || failed ? 0 : Math.max(0, Date.now() - updated);
      window.clearTimeout(timer);
      timer = window.setTimeout(resume, Math.max(1000, feed.interval - elapsed));
    };
    void resume();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
    };
  }, [feed]);
  const stale = !!state?.failed || (!!feed && state?.updated !== undefined && now.getTime() - state.updated > feed.interval + 30_000);
  return { ...state, stale, data: stale ? undefined : state?.data };
}

const noopSubscribe = () => () => {};
const emptySnapshot = () => undefined;

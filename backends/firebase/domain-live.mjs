// Serves one domain from its live listener, so an edit costs a few reads instead of the whole collection.
const revisionOf = (row) => row?.revision ?? 0;

/**
 * `listen(next, fail)` returns an unsubscribe function, `next` receives all server-confirmed rows by ID.
 * `load()` reads the whole domain and is used only without an active listener.
 */
export function createDomainLive({ listen, load, timeoutMs = 10000 }) {
  let live = null;
  let active = null;
  let served = null;
  const own = new Map(); // Rows seen in a transaction that the listener has not delivered yet.
  const waiting = new Set();

  const settle = (error) => {
    for (const waiter of [...waiting]) waiter(error);
  };

  const arrival = () =>
    new Promise((resolve, reject) => {
      const done = (error) => {
        clearTimeout(timer);
        waiting.delete(done);
        if (error) reject(error);
        else resolve();
      };
      const timer = setTimeout(() => done(Object.assign(Error('Listener not ready'), { code: 'unavailable' })), timeoutMs);
      waiting.add(done);
    });

  const isNews = (rows) =>
    !served || Object.entries(rows).some(([id, row]) => revisionOf(row) > Math.max(served.get(id) ?? 0, revisionOf(own.get(id))));

  return {
    /** Keeps a row seen in a transaction until the listener has caught up. */
    remember(id, row) {
      if (row && revisionOf(row) >= revisionOf(own.get(id))) own.set(id, row);
    },
    async rows() {
      if (active && !live) await arrival();
      const rows = Object.assign(Object.create(null), live ?? (await load()));
      for (const [id, row] of own) {
        if (revisionOf(row) > revisionOf(rows[id])) rows[id] = row;
        else own.delete(id);
      }
      served = new Map(Object.entries(rows).map(([id, row]) => [id, revisionOf(row)]));
      return rows;
    },
    /** Calls `next` only for rows newer than those already served, so own writes cause no extra round. */
    watch(next, fail) {
      active?.();
      let closed = false;
      let off;
      const stop = () => {
        if (closed) return;
        closed = true;
        off?.();
        if (active === stop) {
          active = null;
          live = null;
          settle(Object.assign(Error('Listener stopped'), { code: 'cancelled' }));
        }
      };
      active = stop;
      off = listen(
        (rows) => {
          if (closed) return;
          live = rows;
          const awaited = waiting.size > 0;
          settle();
          if (!awaited && isNews(rows)) next();
        },
        (error) => {
          if (closed) return;
          settle(error);
          stop();
          fail(error);
        },
      );
      if (closed) off?.();
      return stop;
    },
  };
}

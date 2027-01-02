import { createDomainLive } from '../backends/firebase/domain-live.mjs';
import { planDomainChange } from '../backends/firebase/domain-sync.mjs';

/** Family backend that enforces the shared cursor like the real transaction and counts document reads. */
export function makeCloud() {
  const rows = {};
  const cursors = {};
  const listeners = {};
  const net = { offline: false, failApply: null, loseReply: null, beforeSnapshot: null, code: undefined, reads: 0, writes: 0 };
  const fail = () => Object.assign(Error('unavailable'), { code: net.code ?? 'unavailable' });
  const publish = (domain) =>
    listeners[domain]?.forEach((next) => {
      net.reads++;
      next(structuredClone(rows[domain]));
    });

  function device(uid, role = 'admin') {
    const live = {};
    const liveOf = (domain) =>
      (live[domain] ??= createDomainLive({
        load: async () => {
          net.reads += Object.keys(rows[domain] ?? {}).length;
          return structuredClone(rows[domain] ?? {});
        },
        listen: (next) => {
          (listeners[domain] ??= new Set()).add(next);
          net.reads += Object.keys(rows[domain] ?? {}).length;
          queueMicrotask(() => next(structuredClone(rows[domain] ?? {})));
          return () => listeners[domain].delete(next);
        },
      }));
    return {
      uid,
      projectId: 'family-safety',
      epoch: 1,
      isCurrent: () => true,
      async domainSnapshot(domain) {
        await net.beforeSnapshot?.(domain);
        if (net.offline) throw fail();
        net.reads += 3;
        return { role, cursor: structuredClone(cursors[uid]), rows: structuredClone(await liveOf(domain).rows()) };
      },
      async applyDomain(domain, action) {
        if (net.offline) throw fail();
        if (net.failApply === domain) {
          net.failApply = null;
          throw fail();
        }
        net.reads += 2;
        const last = cursors[uid];
        if (last?.seq === action.seq && last.actionId === action.id) return { status: 'duplicate', revision: last.revision };
        if (action.seq !== (last?.seq ?? 0) + 1) return { status: 'sequence-conflict' };
        rows[domain] ??= {};
        const old = rows[domain][action.recordId];
        const change = planDomainChange(old, action);
        if (change.status !== 'write') {
          liveOf(domain).remember(action.recordId, old);
          return change;
        }
        const revision = (old?.revision ?? 0) + 1;
        rows[domain][action.recordId] = {
          revision,
          generation: old?.state === 'active' ? old.generation : action.id,
          state: change.state,
          writer: uid,
          seq: action.seq,
          ...(change.state === 'active' ? { payload: structuredClone(change.payload) } : {}),
        };
        cursors[uid] = { seq: action.seq, actionId: action.id, domain, recordId: action.recordId, revision };
        net.writes += 2;
        const lost = net.loseReply === domain;
        if (lost) net.loseReply = null;
        else liveOf(domain).remember(action.recordId, structuredClone(rows[domain][action.recordId]));
        publish(domain);
        if (lost) throw fail();
        return { status: 'confirmed', revision };
      },
      watchDomain: (domain, next, onFail) => liveOf(domain).watch(next, onFail),
    };
  }

  /** Another family device writes directly, based on the current server state. */
  async function other(domain, recordId, payload) {
    const row = rows[domain]?.[recordId];
    await device('dev-other').applyDomain(domain, {
      id: crypto.randomUUID(),
      seq: (cursors['dev-other']?.seq ?? 0) + 1,
      type: payload ? 'put' : 'delete',
      recordId,
      payload,
      baseRevision: row?.revision ?? 0,
      baseGeneration: row?.state === 'active' ? row.generation : null,
    });
  }
  const values = (domain) =>
    Object.fromEntries(Object.entries(rows[domain] ?? {}).flatMap(([id, r]) => (r.state === 'active' ? [[id, r.payload.text]] : [])));
  return { rows, cursors, net, device, other, values };
}

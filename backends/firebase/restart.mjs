import { familyBackup, resetShopping } from './backup.mjs';
import { openJournal } from './journal.mjs';

const transient = new Set(['unavailable', 'aborted', 'deadline-exceeded', 'resource-exhausted', 'cancelled', 'network-request-failed']);

export async function startSync(
  device,
  {
    storage = globalThis.indexedDB,
    local = globalThis.localStorage,
    events = globalThis.window,
    online = () => globalThis.navigator?.onLine !== false,
    report = () => {},
    random = Math.random,
  } = {},
) {
  const journal = await openJournal(device, { storage });
  const controller = new AbortController();
  const { signal } = controller;
  const binding = [device.uid, device.projectId, device.epoch];
  let denied = false;
  let timer,
    running,
    dirty = false,
    failures = 0,
    unsubscribe,
    identity,
    status;
  const emit = (value) => {
    status = value;
    report(value);
  };
  const bound = () =>
    device.isCurrent?.() !== false && binding[0] === device.uid && binding[1] === device.projectId && binding[2] === device.epoch;
  function detach() {
    unsubscribe?.();
    unsubscribe = undefined;
  }
  function stop(reason = 'stopped') {
    if (signal.aborted) return;
    controller.abort();
    clearTimeout(timer);
    detach();
    identity?.();
    events?.removeEventListener('online', wake);
    events?.removeEventListener('offline', wake);
    events?.removeEventListener('pageshow', wake);
    events?.removeEventListener('focus', wake);
    emit(reason);
  }
  function later(code) {
    if (signal.aborted) return;
    clearTimeout(timer);
    dirty = false;
    const min = code === 'resource-exhausted' ? 60000 : 1000;
    const delay = code === 'busy' ? 3000 : Math.min(min * 2 ** Math.min(failures++, 6), min * 32);
    timer = setTimeout(
      () => {
        timer = undefined;
        wake();
      },
      Math.round(delay * (1 + random() * 0.25)),
    );
    emit(code === 'resource-exhausted' ? 'quota' : 'retry');
  }
  function changed() {
    if (!timer) wake();
  }
  function listenerError(error) {
    if (signal.aborted) return;
    detach();
    // A listener can lose permission before the membership change arrives.
    // Re-read the authoritative membership once, never retry a denied sync.
    if (error.code === 'permission-denied') {
      if (denied) return stop('blocked');
      denied = true;
      wake();
    } else if (transient.has(error.code)) later(error.code);
    else stop('blocked');
  }
  async function run() {
    try {
      const result = await journal.sync(signal);
      if (signal.aborted) return;
      if (!bound()) return stop('binding-changed');
      if (!online()) return emit('offline');
      if (result === 'revoked' || result === 'sequence-conflict') return stop(result);
      if (result === 'busy') return later('busy');
      failures = 0;
      unsubscribe ??= device.watchChanges?.(changed, listenerError);
      emit(result);
    } catch (error) {
      if (signal.aborted) return;
      if (!online()) return emit('offline');
      if (error.code === 'epoch-changed') stop('epoch-changed');
      else if (transient.has(error.code)) later(error.code);
      else stop(bound() ? 'blocked' : 'binding-changed');
    }
  }
  function wake() {
    if (signal.aborted) return;
    if (!bound()) return stop('binding-changed');
    if (timer && status === 'quota' && online()) return;
    clearTimeout(timer);
    timer = undefined;
    if (!online()) {
      detach();
      dirty = false;
      return emit('offline');
    }
    if (running) {
      dirty = true;
      return;
    }
    running = run().finally(() => {
      running = undefined;
      if (dirty) {
        dirty = false;
        wake();
      }
    });
  }
  async function edit(method, ...args) {
    if (exiting || signal.aborted || !bound()) throw Error('Inactive session');
    const result = await journal[method](...args);
    changed();
    return result;
  }
  let closing,
    exiting = false;
  async function close() {
    if (!closing) {
      stop();
      closing = (async () => {
        await running;
        journal.close();
        await device.disconnect?.();
      })();
    }
    await closing;
  }

  async function exportFamily() {
    if (!bound() || signal.aborted || !online()) throw Error('Live access required');
    const snapshot = await device.shoppingSnapshot(true);
    if (!bound() || signal.aborted || !online()) throw Error('Live access required');
    return familyBackup(snapshot);
  }

  async function prepareExit(mode) {
    if (!['disconnect', 'reset'].includes(mode)) throw Error('Invalid exit mode');
    if (closing || exiting || !bound()) throw Error('Inactive session');
    const { remove, ...summary } = await journal.prepareRemoval();
    const offline = !online();
    const remote =
      summary.role === 'admin'
        ? 'owner-recovery'
        : status === 'revoked'
          ? 'inactive'
          : mode === 'reset' || offline
            ? 'admin-required'
            : 'self-revoke';
    let cancelled = false;
    return Object.freeze({
      ...summary,
      mode,
      remote,
      cancel() {
        cancelled = true;
      },
      async confirm({ discardPending = false, acceptRemote = false } = {}) {
        if (cancelled || closing || exiting || !bound() || offline === online()) throw Error('Stale exit');
        if ((summary.pending || summary.uncertain) && discardPending !== true) throw Error('Pending changes');
        if (['admin-required', 'owner-recovery'].includes(remote) && acceptRemote !== true) throw Error('Remote access remains');
        exiting = true;
        try {
          await remove();
        } catch (error) {
          exiting = false;
          throw error;
        }
        stop(mode);
        let membership = remote;
        try {
          device.unbind?.();
          if (mode === 'reset') resetShopping(local);
          if (remote === 'self-revoke') {
            try {
              membership = await device.leave();
            } catch {
              membership = 'admin-required';
            }
          }
        } finally {
          try {
            await device.logout();
          } finally {
            await close();
          }
        }
        return { membership, discarded: summary.pending, uncertain: summary.uncertain };
      },
    });
  }

  for (const name of ['online', 'offline', 'focus', 'pageshow']) events?.addEventListener(name, wake);
  identity = device.watchIdentity?.(() => stop('binding-changed'));
  wake();
  return {
    get status() {
      return status;
    },
    view: journal.view,
    exportFamily,
    prepareExit,
    async previewFirst(readPrivate) {
      if (!online()) throw Error('Offline');
      const preview = await journal.previewFirst(readPrivate, signal);
      return {
        ...preview,
        async confirm(choices) {
          if (!online()) throw Error('Offline');
          const queued = await preview.confirm(choices);
          changed();
          return queued;
        },
      };
    },
    enqueue: (...args) => edit('enqueue', ...args),
    replaceVisible: (rows, targets, labels) => edit('replaceVisible', rows, targets, labels),
    clearList: (rows) => edit('clearList', rows),
    discardConflict: (id) => edit('discardConflict', id),
    close,
  };
}

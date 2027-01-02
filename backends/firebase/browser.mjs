import { createDomainSyncCoordinator } from './domain-bridge.mjs';
import { ALL_SYNC_DOMAINS, EXTENDED_DOMAINS } from './domain-sync.mjs';
import { decodeInvitation, webConfig } from './invitation.mjs';
import { approvedCode, readImage, renderInvitation, submitRequest } from './pairing.mjs';
import { connectBrowserDevice } from './pilot.mjs';
import { startSync } from './restart.mjs';
import { listDevices, setRole, revoke, requestPairing, invite, inspect, approve, cancel } from './pairing.mjs';
import { previewRestore, restoredList } from './backup.mjs';
import { itemKeys } from './shopping.mjs';

export { readImage };
const binding = 'fc.family.pilot.binding';
const selected = 'fc.family.pilot.selected';
function png(image) {
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = canvas.height = image.width;
  canvas.getContext('2d').putImageData(new globalThis.ImageData(image.data, image.width, image.height), 0, 0);
  return canvas.toDataURL();
}
async function pixels(file) {
  if (file.type !== 'image/png' || file.size > 500000) throw Error('Invalid QR');
  const bitmap = await globalThis.createImageBitmap(file);
  try {
    const { width, height } = bitmap;
    if (width > 2048 || height > 2048) throw Error('Invalid QR');
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, width, height);
  } finally {
    bitmap.close();
  }
}

export function createPilot({
  regularFamily = false,
  guestPilot = false,
  cloudPilot = false,
  connect,
  readPrivate,
  domains,
  activeDomains,
  clearLocalSynced,
  dropDomainJournals = async () => {},
  dropUnboundJournals = async () => {},
  update,
}) {
  let staged, device, session, preview, exit, restore, invitation, view, release, saving, snapshot, domainCoordinator, offActiveDomains;
  let guestReplaceOnJoin = false;
  let status = 'idle',
    version = 0,
    busy = false;
  const listeners = new Set();
  const privateMode = () => {
    offActiveDomains?.();
    offActiveDomains = undefined;
    domainCoordinator?.stop();
    domainCoordinator = undefined;
    update({ domainSync: null });
    release?.();
    release = undefined;
    update({ active: false });
  };
  const stopped = () =>
    ['blocked', 'binding-changed', 'revoked', 'sequence-conflict', 'epoch-changed', 'disconnect', 'reset', 'stopped'].includes(status);
  function publish(next) {
    snapshot = next;
    listeners.forEach((fn) => fn());
  }
  async function refresh() {
    if (!session || stopped() || saving) return;
    const token = ++version;
    const current = await session.view();
    if (token !== version || stopped() || saving) return;
    view = current;
    const currentDomains = activeDomains ? ['shopping', ...activeDomains.read()] : ALL_SYNC_DOMAINS;
    update({
      role: view.role,
      joined: view.joined,
      pending: view.pending,
      diagnostics: view.diagnostics,
      enabledDomains: currentDomains,
      conflicts: view.conflicts.map((id) => ({
        id,
        label: view.rows[id]?.label,
        local: view.rows[id]?.qty ?? 0,
        remote: view.confirmedRows[id]?.qty ?? 0,
      })),
    });
    if (!view.joined || !view.role) return;
    const list = Object.keys(view.rows)
      .filter((id) => view.rows[id]?.state === 'active')
      .map((itemId) => ({
        itemId,
        qty: view.rows[itemId].qty,
        addedAt: view.rows[itemId].revision,
        ...(view.rows[itemId].label ? { label: view.rows[itemId].label } : {}),
      }));
    if (!snapshot || snapshot.role !== view.role || JSON.stringify(snapshot.list) !== JSON.stringify(list))
      publish({ role: view.role, list });
    if (!release) activate();
    if (domains && device) {
      const adoptLocal = !guestReplaceOnJoin && view.role === 'admin';
      if (guestReplaceOnJoin) {
        clearLocalSynced?.();
        guestReplaceOnJoin = false;
      }
      domainCoordinator ??= createDomainSyncCoordinator({
        device,
        domains,
        onStatus: (domainSync) => update({ domainSync }),
      });
      const syncList = activeDomains ? activeDomains.read() : EXTENDED_DOMAINS;
      void domainCoordinator.reconcile(syncList, view.role, { adoptLocal });
      if (activeDomains && !offActiveDomains) {
        offActiveDomains = activeDomains.subscribe(() => {
          if (!device || !view?.joined || stopped()) return;
          const nextActive = activeDomains.read();
          update({ enabledDomains: ['shopping', ...nextActive] });
          void domainCoordinator?.reconcile(nextActive, view.role, { adoptLocal: false });
        });
      }
    }
  }
  function report(value) {
    status = value;
    update({ status });
    if (stopped()) {
      ++version;
      privateMode();
      // Confirmed by the server: nothing of the family's areas may stay in the sync storage.
      if (status === 'revoked') {
        void dropDomainJournals();
        domains?.sharedCalendars?.reset();
      }
      preview = undefined;
      update({ devices: null, preview: null, role: null, joined: false, conflicts: [], qr: null, approval: null, blocked: true });
    } else void refresh().catch(() => report('blocked'));
  }
  const adapter = {
    get: () => snapshot,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    draft: () => staged,
    saved: () => saving ?? Promise.resolve(true),
    commit(expected, list) {
      if (!release || stopped() || exit || expected !== snapshot || (saving && !staged) || snapshot.role === 'reader') return false;

      const counts = Object.fromEntries(list.map((e) => [e.itemId, e.qty]));
      for (const id of itemKeys(counts, view.rows)) {
        const qty = counts[id] ?? 0;
        if (qty !== (view.rows[id]?.qty ?? 0)) {
          if (view.conflicts.includes(id)) return false;
        }
      }
      const batching = !!staged;
      staged = list;
      if (batching) return true;
      ++version;
      update({ saving: true, error: false });
      saving = Promise.resolve()
        .then(() => {
          const batch = staged;
          staged = undefined;
          if (stopped() || !release) throw Error('Closed');
          const changes = {};
          const entries = Object.fromEntries(batch.map((e) => [e.itemId, e]));
          for (const id of itemKeys(entries, view.rows)) {
            const qty = entries[id]?.qty ?? 0;
            if (qty !== (view.rows[id]?.qty ?? 0)) changes[id] = qty;
          }
          return session.replaceVisible(view.rows, changes, Object.fromEntries(batch.map((e) => [e.itemId, e.label])));
        })
        .then(
          () => true,
          () => {
            update({ error: true });
            return false;
          },
        )
        .finally(async () => {
          saving = undefined;
          update({ saving: false });
          try {
            await refresh();
          } catch {
            report('blocked');
          }
        });
      return true;
    },
  };
  function activate() {
    if (!snapshot || !view?.joined || stopped() || release) throw Error('Unavailable');
    localStorage.setItem(selected, device.uid);
    release = connect(adapter);
    update({ active: true });
  }
  async function start() {
    if (session) return;
    update({ status: 'loading' });
    session = await startSync(device, { report });
    await refresh();
  }
  let config, scanned;
  async function loadProject(project) {
    if (!cloudPilot || !project) throw Error('Missing project');
    const response = await fetch('/__family_project', { cache: 'no-store', redirect: 'error', mode: 'same-origin' });
    if (!response.ok) throw Error('Missing configuration');
    const { projectId, appId, apiKey } = await response.json();
    if (projectId !== project || !appId || !apiKey) throw Error('Wrong project');
    config = { projectId, appId, apiKey };
    update({ project: projectId });
  }
  const readBinding = () => {
    try {
      return JSON.parse(localStorage.getItem(binding));
    } catch {
      return null;
    }
  };
  async function open(enroll) {
    if (device) return;
    if (guestPilot) {
      if (!enroll) config = webConfig(readBinding());
      if (!config) throw Error('No invitation');
      update({ project: config.projectId });
    } else if (cloudPilot) {
      if (!enroll) await loadProject(readBinding()?.projectId);
      if (!config) throw Error('Unverified');
    }
    device = await connectBrowserDevice({ enroll, config });
    update({ uid: device.uid, status: 'waiting', ownerSetup: regularFamily && !scanned });
    if (!enroll && localStorage.getItem('fc.family.pilot.ready') === device.uid) await start();
  }
  function closeState(remote) {
    privateMode();
    domains?.sharedCalendars?.reset();
    localStorage.removeItem(selected);
    localStorage.removeItem('fc.family.pilot.ready');
    if (guestPilot) {
      scanned = config = undefined;
      update({ project: null, scanned: false, ownerSetup: false });
    }
    session = device = view = snapshot = preview = exit = invitation = undefined;
    status = 'idle';
    update({
      status,
      calendarsLeft: false,
      uid: null,
      devices: null,
      diagnostics: null,
      enabledDomains: null,
      joined: false,
      blocked: false,
      role: null,
      preview: null,
      exit: null,
      code: null,
      qr: null,
      approval: null,
      pending: 0,
      conflicts: [],
      remote,
    });
  }
  /** Calendars a device shares. It can no longer remove them itself once it may not write. */
  const calendarsOf = async (uid) =>
    ((await domainCoordinator?.writtenBy('sharedCalendars', uid)) ?? []).filter((id) => id.startsWith('cal:'));
  const actions = {
    async boot() {
      if (localStorage.getItem(binding)) await open(false);
      update({ copy: restoredList()?.list });
    },
    validate: async (project) => {
      config = undefined;
      update({ project: null });
      await loadProject(project);
    },
    enroll: () => open(true),
    async configure(file) {
      if (!regularFamily || device || file.size > 16384) throw Error('Invalid config');
      config = webConfig(JSON.parse(await file.text()));
      update({ project: config.projectId, ownerSetup: true });
    },
    clearProject() {
      if (device) throw Error('Already connected');
      config = undefined;
      update({ project: null, ownerSetup: false });
    },
    async devices() {
      if (view?.role !== 'admin' || !device.isCurrent()) throw Error('Not admin');
      const devices = [];
      for (const { uid, role, active } of await listDevices(device))
        if (uid !== device.uid && active) devices.push({ uid, role, active, calendars: (await calendarsOf(uid)).length });
      update({ devices });
    },
    hideDevices() {
      update({ devices: null });
    },
    async changeRole({ uid, role, removeCalendars = false }) {
      if (!['reader', 'editor'].includes(role) || view?.role !== 'admin' || uid === device.uid) throw Error('Invalid role');
      const calendars = removeCalendars ? await calendarsOf(uid) : [];
      await setRole(device, uid, role);
      domains?.sharedCalendars?.removeShared(calendars);
      await actions.devices();
    },
    async revoke({ uid, removeCalendars = false }) {
      if (view?.role !== 'admin' || uid === device.uid) throw Error('Not admin');
      const calendars = removeCalendars ? await calendarsOf(uid) : [];
      await revoke(device, uid);
      domains?.sharedCalendars?.removeShared(calendars);
      await actions.devices();
    },
    async scan(input) {
      if (!guestPilot || session) throw Error('Unexpected invitation');
      const text = typeof input === 'string' ? input : readImage(await pixels(input));
      scanned = decodeInvitation(text, device ? config : undefined);
      update({ scanned: true, project: scanned.config.projectId });
    },
    dropScan() {
      scanned = undefined;
      update({ scanned: false, project: device?.projectId });
    },
    async join() {
      if (!guestPilot || !scanned || session) throw Error('Missing invitation');
      config = scanned.config;
      await open(true);
      const id = scanned.id;
      scanned = undefined;
      update({ scanned: false, code: null });
      update({ code: await submitRequest(device, id) });
    },
    async request(file) {
      update({ code: await requestPairing(device, await pixels(file)) });
    },
    async check(code) {
      if (guestPilot) {
        const expected = await approvedCode(device);
        if (expected === 'owner' && regularFamily) {
          update({ ownerSetup: false });
        } else {
          if (!code) {
            update({ code: expected });
            return;
          }
          if (code !== expected) throw Error('Invitation changed');
        }
      }
      if (device.readConfigEpoch) {
        const serverEpoch = await device.readConfigEpoch();
        if (serverEpoch !== device.epoch) {
          device.rebindEpoch(serverEpoch);
          await device.disconnect();
          device = await connectBrowserDevice({ enroll: false, config, epoch: serverEpoch });
        }
      }
      if ((await device.shoppingSnapshot()).revoked) throw Error('Not approved');
      await start();
      localStorage.setItem('fc.family.pilot.ready', device.uid);
      update({ code: null });
    },
    async reconnectEpoch() {
      if (!device?.readConfigEpoch) throw Error('Unavailable');
      const serverEpoch = await device.readConfigEpoch();
      if (session) {
        await session.close();
        session = undefined;
      } else {
        await device.disconnect();
      }
      device.rebindEpoch(serverEpoch);
      device = await connectBrowserDevice({ enroll: false, config, epoch: serverEpoch });
      status = 'loading';
      update({ blocked: false, status: 'loading', diagnostics: null });
      await start();
    },
    async invite() {
      invitation = await invite(device);
      update({ qr: png(cloudPilot || regularFamily ? renderInvitation(config, invitation.id) : invitation.image) });
    },
    async inspect() {
      update({ approval: (await inspect(device, invitation.id)).code });
    },
    async approve({ code, role }) {
      await approve(device, invitation.id, code, role);
      update({ qr: null, approval: null });
    },
    async cancelInvite() {
      await cancel(device, invitation.id);
      update({ qr: null, approval: null });
    },
    async preview() {
      preview = await session.previewFirst(readPrivate);
      update({ preview });
    },
    async confirm(choices) {
      await preview.confirm(choices);
      preview = undefined;
      update({ preview: null });
      localStorage.setItem(selected, device.uid);
      if (view?.role && view.role !== 'admin') guestReplaceOnJoin = true;
      await refresh();
    },
    cancel() {
      preview?.cancel();
      exit?.cancel();
      preview = exit = restore = undefined;
      update({ preview: null, exit: null, restore: null, calendarsLeft: false });
    },
    family: activate,
    private() {
      localStorage.removeItem(selected);
      privateMode();
    },
    async discard(id) {
      await session.discardConflict(id);
      await refresh();
    },
    async resolveDomain({ domain, id, choice }) {
      if (!domainCoordinator) throw Error('Unavailable');
      await domainCoordinator.resolve(domain, id, choice);
    },
    async backup() {
      const text = await session.exportFamily();
      const a = globalThis.document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = 'homewally-family.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    async restore(file) {
      if (file.size > 1048576) throw Error('Too large');
      restore = previewRestore(await file.text());
      update({ restore: restore.list });
    },
    acceptCopy() {
      restore.confirm();
      restore = undefined;
      update({ copy: restoredList().list, restore: null });
    },
    async exit() {
      exit = session ? await session.prepareExit('disconnect') : { pending: 0, remote: 'admin-required' };
      update({ exit, calendarsLeft: false });
    },
    async reset() {
      if (session) {
        const removal = await session.prepareExit('reset');
        await removal.confirm({ discardPending: true, acceptRemote: true });
      } else if (device) {
        device.unbind();
        await device.logout();
        await device.disconnect();
      }
      closeState('reset');
    },
    /** `force`: leave although the shared calendars could not be removed from the family. */
    async disconnect({ force = false } = {}) {
      let remote;
      if (session && !force && (await domains?.sharedCalendars?.stopSharingAll()) === false) {
        update({ calendarsLeft: true });
        return;
      }
      if (session) {
        const result = await exit.confirm({ discardPending: true, acceptRemote: true });
        remote = result.membership;
      } else {
        device.unbind();
        await device.logout();
        await device.disconnect();
        remote = 'admin-required';
      }
      closeState(remote);
    },
  };
  return async (name, arg) => {
    if (busy || saving) return;
    busy = true;
    update({ busy: true, error: false });
    try {
      await actions[name](arg);
    } catch {
      update({ error: true });
    } finally {
      // Only acts once the binding is gone, also if signing out failed afterwards.
      if (name === 'disconnect' || name === 'reset') await dropUnboundJournals();
      busy = false;
      update({ busy: false });
    }
  };
}

import { named, validLabel, items, validateItem } from './shopping.mjs';

const format = 'homewally-family-shopping';
const copyKey = 'fc.family.pilot.restored';

function validate(data) {
  if (
    data?.format !== format ||
    data.version !== 1 ||
    Object.keys(data).length !== 3 ||
    !Array.isArray(data.list) ||
    data.list.length > 2000
  )
    throw Error('Invalid family backup');
  const seen = new Set();
  for (const entry of data.list) {
    validateItem(entry?.itemId);
    if (
      (named(entry.itemId) ? !validLabel(entry.label) || Object.keys(entry).length !== 3 : Object.keys(entry).length !== 2) ||
      !Number.isInteger(entry.qty) ||
      entry.qty < 1 ||
      entry.qty > 99 ||
      seen.has(entry.itemId)
    )
      throw Error('Invalid family item');
    seen.add(entry.itemId);
  }
  return data;
}

// Export only server-confirmed active items, never the journal or a Firestore document.
export function familyBackup(snapshot) {
  if (!['reader', 'editor', 'admin'].includes(snapshot.role) || snapshot.revoked) throw Error('Access denied');
  const list = [];
  for (const itemId of [...items, ...Object.keys(snapshot.rows).filter(named)]) {
    const row = snapshot.rows[itemId];
    if (row?.state === 'active') list.push({ itemId, qty: row.qty, ...(row.label ? { label: row.label } : {}) });
  }
  return JSON.stringify(validate({ format, version: 1, list }));
}

function parse(text) {
  if (typeof text !== 'string' || text.length > 1048576) throw Error('Invalid family backup');
  return validate(JSON.parse(text));
}

export function previewRestore(text, storage = globalThis.localStorage) {
  const copy = parse(text);
  const previous = storage.getItem(copyKey);
  return {
    list: structuredClone(copy.list),
    replacesCopy: previous !== null,
    confirm() {
      if (storage.getItem(copyKey) !== previous) throw Error('Stale restore');
      storage.setItem(copyKey, JSON.stringify(copy));
    },
  };
}

export function restoredList(storage = globalThis.localStorage) {
  const text = storage.getItem(copyKey);
  return text === null ? null : { list: parse(text).list, custom: [], bought: {}, hidden: [] };
}

// Only the shopping laboratory's data in its isolated test origin.
export function resetShopping(storage) {
  storage.removeItem(copyKey);
  storage.removeItem('fc.shopping');
}

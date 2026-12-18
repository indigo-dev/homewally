import catalog from '../../src/lib/familyCatalog.json' with { type: 'json' };
export const items = Object.freeze(catalog);
export const named = (id) => typeof id === 'string' && /^f-[a-f0-9]{32}$/.test(id);
export function validLabel(value) {
  return typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 80 && !/[\p{Cc}]/u.test(value);
}
export function itemKeys(...maps) {
  return [...new Set(maps.flatMap((m) => Object.keys(m)))];
}

export function validateItem(itemId) {
  if (!items.includes(itemId) && !named(itemId)) throw Error('Invalid item');
}

export function validateChange(type, qty) {
  if (type === 'adopt') {
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) throw Error('Invalid action');
    return;
  }
  if (type === 'set' ? !Number.isInteger(qty) || qty < 0 || qty > 99 : !['add', 'check'].includes(type) || qty !== undefined)
    throw Error('Invalid action');
}

// Only deltas may merge with a newer revision. A check or absolute quantity
// is valid solely for the version the user saw, unless already satisfied.
export function planChange(old, action) {
  const { type, qty, baseGeneration, baseRevision } = action;
  validateChange(type, qty);
  const active = old?.state === 'active';
  const same = old && old.generation === baseGeneration;
  if (type === 'adopt') {
    if ((old?.revision ?? 0) !== baseRevision || (active ? old.generation : null) !== baseGeneration) return { status: 'conflict' };
    return { status: 'write', qty };
  }
  if (type === 'add') {
    const paired = active && baseGeneration === null && old.createdRevision === baseRevision + 1;
    if (active ? (!same && !paired) || old.qty >= 99 : (old?.revision ?? 0) !== baseRevision || baseGeneration !== null)
      return { status: 'conflict' };
    return { status: 'write', qty: active ? old.qty + 1 : 1 };
  }
  const target = type === 'check' ? 0 : qty;
  if (same && old.qty === target) return { status: 'satisfied' };
  if (!active || !same || old.revision !== baseRevision) return { status: 'conflict' };
  return { status: 'write', qty: target };
}

import { named, items, validateItem } from './shopping.mjs';

// Keep private metadata out of the preview, the journal and the adapter.
export function compareLists(source, rows) {
  if (!Array.isArray(source?.list) || !Array.isArray(source.custom)) throw Error('Invalid shopping list');
  const customIds = new Set(source.custom.map((item) => item.id));
  const local = new Map();
  let privateOnly = 0,
    customCount = 0;
  for (const entry of source.list) {
    const id = entry?.itemId;
    if (typeof id !== 'string' || !id) throw Error('Invalid item');
    if (entry.demo || id.startsWith('demo-')) continue;
    if (customIds.has(id) || !items.includes(id) || (Number.isSafeInteger(entry.qty) && entry.qty > 99)) {
      if (customIds.has(id)) customCount++;
      privateOnly++;
      continue;
    }
    if (local.has(id) || !Number.isInteger(entry.qty) || entry.qty < 1 || entry.qty > 99)
      throw Error('Invalid private quantity or duplicate');
    local.set(id, entry.qty);
  }
  const lines = [...items, ...Object.keys(rows).filter(named)]
    .map((itemId) => {
      const row = rows[itemId];
      const family = row?.state === 'active' ? row.qty : 0;
      const personal = local.get(itemId) ?? 0;
      return Object.freeze({
        itemId,
        ...(row?.label ? { label: row.label } : {}),
        personal,
        family,
        revision: row?.revision ?? 0,
        generation: row?.generation ?? null,
      });
    })
    .filter((line) => line.personal || line.family);
  return Object.freeze({
    lines: Object.freeze(lines),
    privateOnly,
    customCount,
    personalCount: local.size + privateOnly,
    familyCount: lines.filter((line) => line.family).length,
    overlaps: lines.filter((line) => line.personal && line.family).length,
  });
}

export function selection(preview, choices) {
  if (!Array.isArray(choices)) throw Error('Invalid selection');
  const selected = new Set();
  return choices
    .map(({ itemId, mode }) => {
      validateItem(itemId);
      const line = preview.lines.find((entry) => entry.itemId === itemId);
      if (!line?.personal || selected.has(itemId) || !['personal', 'sum'].includes(mode)) throw Error('Invalid selection');
      selected.add(itemId);
      const qty = line.personal + (mode === 'sum' ? line.family : 0);
      if (qty > 99) throw Error('Quantity exceeds 99');
      return { ...line, qty };
    })
    .filter((line) => line.qty !== line.family);
}

export function validatePreview(current, changes) {
  for (const line of changes) {
    const fresh = current.lines.find((entry) => entry.itemId === line.itemId);
    if (
      !fresh ||
      fresh.personal !== line.personal ||
      fresh.family !== line.family ||
      fresh.revision !== line.revision ||
      fresh.generation !== line.generation
    )
      throw Error('Stale preview');
  }
}

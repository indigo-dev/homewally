import type { ListEntry, ShopItem, ShoppingState } from './shoppingTypes';

/** User intentions only. Import, demo maintenance and reset operate on the private store separately. */
export type ShoppingAction =
  | { type: 'add'; label?: string; itemId: string; qty: number; addedAt: number; source: 'pantry' | 'voice' | 'wapp'; custom?: ShopItem }
  | { type: 'setQty'; itemId: string; qty: number }
  | { type: 'check'; itemId: string; expected?: ListEntry }
  | { type: 'restore'; entry: ListEntry }
  | { type: 'clear'; entries: readonly ListEntry[] }
  | { type: 'restoreList'; entries: readonly ListEntry[] }
  | { type: 'removeItem'; item: ShopItem }
  | { type: 'unhideAll' };

/** A Wapp may request a large restock. Preserve that existing local behavior. */
export function increasedQuantity(current: number, delta: number, source: 'pantry' | 'voice' | 'wapp') {
  if (!Number.isSafeInteger(delta) || delta < 1 || !Number.isSafeInteger(current + delta)) return current;
  return source === 'wapp' ? current + delta : Math.max(current, Math.min(current + delta, 99));
}

export function reduceShopping(state: ShoppingState, action: ShoppingAction): ShoppingState {
  const { list } = state;
  switch (action.type) {
    case 'add': {
      const { itemId, addedAt, custom } = action;
      const existing = list.find((e) => e.itemId === itemId);
      const old = existing?.qty ?? 0;
      const qty = increasedQuantity(old, action.qty, action.source);
      if (!itemId || qty === old) return state;
      return {
        ...state,
        custom: custom ? [...state.custom, custom] : state.custom,
        list: existing
          ? list.map((e) => (e === existing ? { ...e, qty } : e))
          : [...list, { itemId, qty, addedAt, ...(action.label ? { label: action.label } : {}) }],
      };
    }
    case 'setQty': {
      const { itemId, qty } = action;
      if (!Number.isSafeInteger(qty) || !list.some((e) => e.itemId === itemId && e.qty !== qty)) return state;
      return {
        ...state,
        list: qty <= 0 ? list.filter((e) => e.itemId !== itemId) : list.map((e) => (e.itemId === itemId ? { ...e, qty } : e)),
      };
    }
    case 'check': {
      const { itemId, expected } = action;
      const current = list.find((e) => e.itemId === itemId);
      // The module and widget animate before committing. A replacement must survive that delay.
      if (!current || (expected && current !== expected)) return state;
      return {
        ...state,
        list: list.filter((e) => e.itemId !== itemId),
        bought: { ...state.bought, [itemId]: (state.bought[itemId] ?? 0) + 1 },
      };
    }
    case 'restore': {
      const { entry } = action;
      if (list.some((e) => e.itemId === entry.itemId)) return state;
      const bought = { ...state.bought };
      const n = (bought[entry.itemId] ?? 1) - 1;
      if (n > 0) bought[entry.itemId] = n;
      else delete bought[entry.itemId];
      return { ...state, list: [...list, entry], bought };
    }
    case 'clear': {
      const confirmed = new Set(action.entries);
      const remaining = list.filter((entry) => !confirmed.has(entry));
      // Reject a stale draft rather than offering undo for something we did not remove.
      return confirmed.size && list.length - remaining.length === confirmed.size ? { ...state, list: remaining } : state;
    }
    case 'restoreList': {
      const ids = new Set(list.map((e) => e.itemId));
      const missing = action.entries.filter((e) => {
        if (ids.has(e.itemId)) return false;
        ids.add(e.itemId);
        return true;
      });
      return missing.length ? { ...state, list: [...list, ...missing] } : state;
    }
    case 'removeItem': {
      const { item } = action;
      return {
        ...state,
        list: list.filter((e) => e.itemId !== item.id),
        custom: item.custom ? state.custom.filter((c) => c.id !== item.id) : state.custom,
        hidden: item.custom || state.hidden.includes(item.id) ? state.hidden : [...state.hidden, item.id],
      };
    }
    case 'unhideAll':
      return state.hidden.length ? { ...state, hidden: [] } : state;
  }
}

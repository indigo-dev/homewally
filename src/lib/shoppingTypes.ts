import type { ShoppingCategoryId } from '../modules/shoppingProviders';

export type CategoryId =
  'produce' | 'bakery' | 'dairy' | 'meat' | 'pantry' | 'breakfast' | 'drinks' | 'frozen' | 'care' | 'household' | 'other';

export interface ShopItem {
  id: string;
  name: string;
  emoji: string;
  cat: ShoppingCategoryId;
  /** created by the family, not part of the built-in catalogue */
  custom?: boolean;
}

export interface ListEntry {
  label?: string;
  itemId: string;
  qty: number;
  addedAt: number;
  /** put on the list by the demo family */
  demo?: true;
}

export interface ShoppingState {
  list: ListEntry[];
  custom: ShopItem[];
  /** built-in items the family does not need */
  hidden: string[];
  /** how often each item was bought, for the "Häufig" row */
  bought: Record<string, number>;
}

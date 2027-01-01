import { SymPair } from '../components/Sym';
import type { CleaningIconId } from '../lib/cleaning';

const SYMBOL: Record<CleaningIconId, string> = {
  bath: '🛁',
  kitchen: '🍳',
  vacuum: '🧹',
  trash: '🗑️',
  dishes: '🍽️',
  hallway: '🚪',
  kidsroom: '🧸',
  plants: '🪴',
  laundry: '🧺',
  living: '🛋️',
  bed: '🛏️',
  window: '🪟',
  fridge: '🧊',
};

/** The picture of a chore in the symbol set of the app. */
export function CleaningIcon({ icon, size = 24 }: { icon: CleaningIconId; size?: number }) {
  return <SymPair main={SYMBOL[icon]} size={size} />;
}

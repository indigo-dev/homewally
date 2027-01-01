import { SymPair } from '../components/Sym';
import type { ReminderEntityKind } from '../lib/reminders';
import { reminderSymbol } from '../lib/reminderSymbols';

/** The picture of a reminder, or of what it belongs to if no title is given. */
export function ReminderIcon({
  kind,
  title,
  symbol,
  size = 24,
}: {
  kind: ReminderEntityKind;
  title?: string;
  symbol?: string;
  size?: number;
}) {
  const [main, badge] = reminderSymbol(kind, title, symbol);
  return <SymPair main={main} badge={badge} size={size} />;
}

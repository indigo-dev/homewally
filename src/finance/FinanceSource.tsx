import { useMemo, type ReactNode } from 'react';
import { financeStore, groupLedgers } from '../lib/finance';
import { usePersisted } from '../lib/persisted';
import type { SharedMoney } from '../modules/dataSources';

/** What the finances offer to others: whether the shared expenses are settled, without amounts or names. */
export default function FinanceSource({ children }: { children: (data: SharedMoney | null) => ReactNode }) {
  const state = usePersisted(financeStore);
  const offer = useMemo(
    () => ({
      openTransfers: groupLedgers(state).reduce((sum, ledger) => sum + ledger.transfers.length, 0),
      hasEntries: state.expenses.length > 0,
    }),
    [state],
  );
  return <>{children(offer)}</>;
}

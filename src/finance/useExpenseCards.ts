import { useMemo } from 'react';
import { locale } from '../i18n';
import {
  financeStore,
  groupLedgers,
  ledgerHistory,
  personKey,
  type Expense,
  type FinancePerson,
  type ResolvedExpenseGroup,
  type Transfer,
} from '../lib/finance';
import { usePersisted } from '../lib/persisted';
import { useStore } from '../store';
import type { Member } from '../types';
import { memberOf } from './financeShared';

export interface ExpenseCard {
  group: ResolvedExpenseGroup;
  label: string;
  entries: Expense[];
  history: ReturnType<typeof ledgerHistory>;
  /** everyone of the group in a fixed order, so that nobody jumps to another place */
  people: { key: string; member: Member; ref: FinancePerson }[];
  transfers: Transfer[];
  total: number;
  expenseCount: number;
}

/** The expense groups that concern the selected people (empty selection: all of them). */
export function useExpenseCards(filterIds: readonly string[]) {
  const { memberById } = useStore();
  const data = usePersisted(financeStore);
  const language = locale();
  const cards = useMemo<ExpenseCard[]>(
    () =>
      groupLedgers(data, language).map(({ group, entries, balances, transfers, label }) => {
        const people = new Map<string, FinancePerson>();
        for (const id of group.memberIds) {
          const member = memberById.get(id);
          if (member) people.set(id, { id, memberId: id, name: member.name });
        }
        for (const { person } of balances) if (!people.has(personKey(person))) people.set(personKey(person), person);
        const expenses = entries.filter((entry) => !entry.settlement);
        return {
          group,
          label,
          entries,
          history: ledgerHistory(entries),
          people: [...people].map(([key, ref]) => ({ key, ref, member: memberOf(ref, memberById) })),
          transfers,
          total: expenses.reduce((sum, entry) => sum + entry.cents, 0),
          expenseCount: expenses.length,
        };
      }),
    [data, language, memberById],
  );
  const visible = useMemo(() => {
    if (!filterIds.length) return cards;
    return cards.filter((card) =>
      filterIds.some((id) => card.group.memberIds.includes(id) || card.people.some((p) => p.ref.memberId === id)),
    );
  }, [cards, filterIds]);
  return { cards, visible };
}

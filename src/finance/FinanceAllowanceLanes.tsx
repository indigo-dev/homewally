import { useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { OverlayToast } from '../components/OverlayToast';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import {
  addAllowanceTransaction,
  allowanceBalanceCents,
  creditAllowanceToAccount,
  daysBetweenYmd,
  financeStore,
  moneyPieces,
  recordPayout,
  removeAllowanceTransaction,
  restoreAllowanceTransaction,
  setAllowancePaid,
  type AllowanceDue,
  type AllowancePlan,
  type AllowanceTransaction,
  type ChoreCompletion,
  type ChoreTask,
  type FinanceData,
} from '../lib/finance';
import { haptic } from '../lib/haptics';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import { useCheckOff } from '../lib/useCheckOff';
import { useLifeSign } from '../lib/useLifeSign';
import { dayKey } from '../lib/dates';
import { useStore } from '../store';
import type { Member } from '../types';
import { AllowanceKid } from './AllowanceKid';
import { AllowanceAccountModal, AllowanceHistoryModal, ChoreEditor, PlanEditor, SporadicChoreModal } from './FinanceAllowanceModals';
import { compactDate, Empty, money, relativeDaysLabel, saved, todayDate } from './financeShared';

export type AllowancePlanTarget = AllowancePlan | 'new' | { newForMemberId: string } | null;

export function Allowances({
  scopedMembers,
  filterMemberIds,
  choresEnabled,
  historyOpen,
  setHistoryOpen,
  editingPlan,
  setEditingPlan,
  bookChoreFor,
  setBookChoreFor,
}: {
  scopedMembers: readonly Member[];
  filterMemberIds: readonly string[];
  choresEnabled: boolean;
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  editingPlan: AllowancePlanTarget;
  setEditingPlan: (plan: AllowancePlanTarget) => void;
  bookChoreFor: string | '' | null;
  setBookChoreFor: (val: string | '' | null) => void;
}) {
  const { memberById } = useStore();
  const data = usePersisted(financeStore);
  const { plans, paid, chores, choreLogs } = data;
  const allowanceTxs = useMemo(() => data.allowanceTxs ?? [], [data.allowanceTxs]);
  const today = useToday();
  const { trigger: triggerCheckOff, isCompleting } = useCheckOff();

  const [editingChore, setEditingChore] = useState<{ chore: ChoreTask | 'new'; returnToMember: string } | null>(null);
  const [accountMemberId, setAccountMemberId] = useState<string | null>(null);
  const [undo, setUndo] = useState<{
    kind: 'payout' | 'spent' | 'payoutBonus' | 'bonus' | 'credited' | 'txDeleted';
    restore: () => boolean;
  } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);
  const [early, setEarly] = useState<{ due: AllowanceDue; logs: ChoreCompletion[]; snapshot: FinanceData; toAccount: boolean } | null>(
    null,
  );
  const [remove, setRemove] = useState<ChoreCompletion | null>(null);
  const [changed, setChanged] = useState(false);

  const filterSet = useMemo(
    () => new Set(scopedMembers.filter((m) => !filterMemberIds.length || filterMemberIds.includes(m.id)).map((m) => m.id)),
    [scopedMembers, filterMemberIds],
  );

  const openChoreLogs = useMemo(
    () => choreLogs.filter((log) => !log.paidOn && memberById.has(log.memberId) && filterSet.has(log.memberId)),
    [choreLogs, memberById, filterSet],
  );

  /** In the order of the family, so that a card stays where it is after a tap. */
  const kids = useMemo(() => {
    const active = new Set([...plans, ...openChoreLogs, ...allowanceTxs].map((item) => item.memberId));
    return scopedMembers.filter((member) => filterSet.has(member.id) && active.has(member.id));
  }, [plans, openChoreLogs, allowanceTxs, scopedMembers, filterSet]);
  const hop = useLifeSign(kids.length > 0, () => {
    const kid = kids[Math.floor(Math.random() * kids.length)];
    const { pieces } = moneyPieces(allowanceBalanceCents(financeStore.get().allowanceTxs, kid.id));
    return { memberId: kid.id, coin: Math.floor(Math.random() * pieces.length) };
  });

  const pay = (due: AllowanceDue | undefined, logs: ChoreCompletion[], snapshot = data, toAccount = false) => {
    const restore =
      toAccount && due
        ? creditAllowanceToAccount(snapshot, due, logs, t('finance.accountAllowanceNote'))
        : recordPayout(snapshot, due, logs);
    if (!restore) {
      setChanged(true);
      return false;
    }
    setUndo({
      kind: toAccount ? 'credited' : due && logs.length ? 'payoutBonus' : due ? 'payout' : 'bonus',
      restore,
    });
    haptic('match');
    playSound('todoDone');
    return true;
  };

  /** Returns whether it is booked already. Ahead of time it asks first. */
  const give = (due: AllowanceDue, withBonus: boolean, toAccount: boolean) => {
    const logs = withBonus ? openChoreLogs.filter((log) => log.memberId === due.memberId) : [];
    if (due.date <= todayDate()) return pay(due, logs, data, toAccount);
    setEarly({ due, logs, snapshot: data, toAccount });
    return false;
  };
  const spend = (memberId: string, cents: number, note: string) => {
    const tx = addAllowanceTransaction({ memberId, date: todayDate(), cents, kind: 'payout', note });
    if (!tx) return;
    setUndo({ kind: 'spent', restore: () => Boolean(removeAllowanceTransaction(tx.id)) });
    haptic('match');
    playSound('shopPop');
  };

  const togglePaid = (due: AllowanceDue) => {
    if (due.paidOn) {
      setAllowancePaid(due, false);
      setUndo(null);
      haptic('tap');
      playSound('shopPop');
      return;
    }
    give(due, false, false);
  };

  const handleTxDeleted = (tx: AllowanceTransaction) => {
    setUndo({
      kind: 'txDeleted',
      restore: () => {
        restoreAllowanceTransaction(tx);
        return true;
      },
    });
  };

  const paySingleBonus = (log: ChoreCompletion) => {
    triggerCheckOff(log.id, () => pay(undefined, [log]));
  };

  const renderPlanMembers = () => {
    if (!editingPlan) return [];
    if (editingPlan === 'new') return scopedMembers.filter((member) => !plans.some((plan) => plan.memberId === member.id));
    if ('newForMemberId' in editingPlan) {
      return scopedMembers.filter((m) => m.id === editingPlan.newForMemberId);
    }
    return scopedMembers.filter((m) => m.id === editingPlan.memberId);
  };

  return (
    <>
      {changed && (
        <OverlayToast tone="danger" onClose={() => setChanged(false)}>
          {t('finance.changed')}
        </OverlayToast>
      )}
      {early && (
        <ConfirmDialog
          title={t('finance.early')}
          confirmLabel={t(early.toAccount ? 'finance.creditToAccountBtn' : 'finance.markPaid')}
          onClose={() => setEarly(null)}
          onConfirm={() => {
            if (filterSet.has(early.due.memberId)) pay(early.due, early.logs, early.snapshot, early.toAccount);
            else setChanged(true);
            setEarly(null);
          }}
        >
          {memberById.get(early.due.memberId)?.name} · {compactDate(early.due.date)} ·{' '}
          {money(early.due.cents + early.logs.reduce((sum, l) => sum + l.cents, 0))}
        </ConfirmDialog>
      )}
      {remove && (
        <ConfirmDialog
          title={t('finance.deleteBonus')}
          confirmLabel={t('common.delete')}
          onClose={() => setRemove(null)}
          onConfirm={() => {
            if (!openChoreLogs.includes(remove)) setChanged(true);
            else {
              financeStore.set((cur) => ({ ...cur, choreLogs: cur.choreLogs.filter((l) => l !== remove) }));
              saved();
            }
            setRemove(null);
          }}
        >
          {memberById.get(remove.memberId)?.name} · {remove.title} · {money(remove.cents)}
        </ConfirmDialog>
      )}

      {kids.length > 0 ? (
        <div className="fin-kids" tabIndex={-1}>
          {kids.map((member) => {
            const plan = plans.find((item) => item.memberId === member.id);
            return (
              <AllowanceKid
                key={member.id}
                member={member}
                plan={plan}
                paid={paid}
                txs={allowanceTxs}
                bonuses={openChoreLogs.filter((log) => log.memberId === member.id)}
                today={today}
                hop={hop?.memberId === member.id ? hop.coin : null}
                choresEnabled={choresEnabled}
                isCompleting={isCompleting}
                daysLabel={(date) => relativeDaysLabel(daysBetweenYmd(dayKey(today), date))}
                onGive={give}
                onSpend={(cents, note) => spend(member.id, cents, note)}
                onAccount={() => {
                  haptic('tap');
                  setAccountMemberId(member.id);
                }}
                onEditPlan={() => {
                  haptic('tap');
                  setEditingPlan(plan ?? { newForMemberId: member.id });
                }}
                onAddBonus={() => {
                  haptic('tap');
                  setBookChoreFor(member.id);
                }}
                onPayBonus={paySingleBonus}
                onRemoveBonus={setRemove}
              />
            );
          })}
        </div>
      ) : (
        <Empty
          title={filterMemberIds.length ? t('finance.noAllowanceForFilter') : t('finance.emptyAllowance')}
          hint={filterMemberIds.length ? t('finance.noAllowanceForFilterHint') : t('finance.emptyAllowanceHint')}
        />
      )}

      {undo && !changed && !historyOpen && !early && !remove && !accountMemberId && (
        <OverlayToast
          tone="ok"
          onClose={() => setUndo(null)}
          action={
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (!undo.restore()) setChanged(true);
                setUndo(null);
              }}
            >
              {t('finance.undo')}
            </button>
          }
        >
          {t(
            undo.kind === 'spent'
              ? 'finance.spentToast'
              : undo.kind === 'credited'
                ? 'finance.creditedToAccountToast'
                : undo.kind === 'txDeleted'
                  ? 'finance.accountTxDeletedToast'
                  : undo.kind === 'payoutBonus'
                    ? 'finance.payoutWithBonusRecorded'
                    : undo.kind === 'payout'
                      ? 'finance.payoutRecorded'
                      : 'finance.bonusPaidRecorded',
          )}
        </OverlayToast>
      )}

      {accountMemberId && memberById.get(accountMemberId) && (
        <AllowanceAccountModal
          member={memberById.get(accountMemberId)!}
          onDeleted={handleTxDeleted}
          onClose={() => setAccountMemberId(null)}
        />
      )}

      {historyOpen && !early && (
        <AllowanceHistoryModal filterMemberIds={[...filterSet]} onTogglePaid={togglePaid} onClose={() => setHistoryOpen(false)} />
      )}

      {bookChoreFor !== null && !editingChore && (
        <SporadicChoreModal
          members={scopedMembers}
          chores={chores}
          initialMemberId={bookChoreFor.startsWith('preset:') ? (filterMemberIds.length === 1 ? filterMemberIds[0] : '') : bookChoreFor}
          initialChoreId={bookChoreFor.startsWith('preset:') ? bookChoreFor.slice(7) : undefined}
          onEditChore={(chore, activeMemberId) => {
            setEditingChore({ chore, returnToMember: activeMemberId });
          }}
          onClose={() => setBookChoreFor(null)}
        />
      )}

      {editingChore && (
        <ChoreEditor
          chore={editingChore.chore === 'new' ? undefined : editingChore.chore}
          onClose={() => {
            const backMember = editingChore.returnToMember;
            setEditingChore(null);
            setBookChoreFor(backMember);
          }}
        />
      )}

      {editingPlan && (
        <PlanEditor
          members={renderPlanMembers()}
          plan={editingPlan === 'new' || 'newForMemberId' in editingPlan ? undefined : editingPlan}
          onClose={() => setEditingPlan(null)}
        />
      )}
    </>
  );
}

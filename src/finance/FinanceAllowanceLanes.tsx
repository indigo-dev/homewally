import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { OverlayToast } from '../components/OverlayToast';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import {
  allowanceBalanceCents,
  allowanceTimeline,
  creditAllowanceToAccount,
  financeStore,
  nextAllowanceForPlan,
  recordPayout,
  restoreAllowanceTransaction,
  setAllowancePaid,
  type AllowanceDue,
  type AllowancePlan,
  type AllowanceTimelineItem,
  type AllowanceTransaction,
  type ChoreCompletion,
  type ChoreTask,
  type FinanceData,
} from '../lib/finance';
import { haptic } from '../lib/haptics';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import { useCheckOff } from '../lib/useCheckOff';
import { useStore } from '../store';
import type { Member } from '../types';
import { AllowanceAccountModal, AllowanceHistoryModal, ChoreEditor, PlanEditor, SporadicChoreModal } from './FinanceAllowanceModals';
import { compactDate, Empty, money, relativeDaysLabel, saved, todayDate } from './financeShared';

export type AllowancePlanTarget = AllowancePlan | 'new' | { newForMemberId: string } | null;

interface ChildLane {
  member: Member;
  plan?: AllowancePlan;
  pastItem?: AllowanceTimelineItem;
  currentItem?: AllowanceTimelineItem;
  nextItem?: AllowanceTimelineItem;
  daysUntilNext: number;
  progress: number;
  bonuses: ChoreCompletion[];
  bonusCents: number;
  totalOpenCents: number;
  balanceCents: number;
  txCount: number;
}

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
  const [undo, setUndo] = useState<{ kind: 'payout' | 'payoutBonus' | 'bonus' | 'credited' | 'txDeleted'; restore: () => boolean } | null>(
    null,
  );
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

  const lanes = useMemo<ChildLane[]>(() => {
    const planByMember = new Map(plans.map((p) => [p.memberId, p]));
    const bonusesByMember = new Map<string, ChoreCompletion[]>();
    for (const log of openChoreLogs) {
      const list = bonusesByMember.get(log.memberId);
      if (list) list.push(log);
      else bonusesByMember.set(log.memberId, [log]);
    }

    const activeIds = new Set<string>();
    for (const plan of plans) {
      if (filterSet.has(plan.memberId)) activeIds.add(plan.memberId);
    }
    for (const log of openChoreLogs) {
      if (filterSet.has(log.memberId)) activeIds.add(log.memberId);
    }
    for (const tx of allowanceTxs) {
      if (filterSet.has(tx.memberId)) activeIds.add(tx.memberId);
    }

    const out: ChildLane[] = [];
    for (const memberId of activeIds) {
      const member = memberById.get(memberId);
      if (!member) continue;
      const plan = planByMember.get(memberId);
      const bonuses = bonusesByMember.get(memberId) ?? [];
      const bonusCents = bonuses.reduce((sum, b) => sum + b.cents, 0);
      const balanceCents = allowanceBalanceCents(allowanceTxs, memberId);
      const txCount = allowanceTxs.filter((tx) => tx.memberId === memberId).length;

      if (plan) {
        const info = nextAllowanceForPlan(plan, today, paid);
        const tl = allowanceTimeline({ plans: [plan], paid }, today, { pastPeriods: 1, futurePeriods: 1 });
        const pastItem = tl.find((item) => item.phase === 'past');
        const currentItem = tl.find((item) => item.phase === 'current');
        const nextItem = tl.find((item) => item.phase === 'upcoming');
        const currentDueCents = currentItem && !currentItem.paidOn && currentItem.daysFromToday <= 0 ? currentItem.cents : 0;
        out.push({
          member,
          plan,
          pastItem,
          currentItem,
          nextItem,
          daysUntilNext: info.daysUntilNext,
          progress: info.progress,
          bonuses,
          bonusCents,
          totalOpenCents: currentDueCents + bonusCents,
          balanceCents,
          txCount,
        });
      } else {
        out.push({
          member,
          daysUntilNext: Number.POSITIVE_INFINITY,
          progress: 0,
          bonuses,
          bonusCents,
          totalOpenCents: bonusCents,
          balanceCents,
          txCount,
        });
      }
    }

    return out.sort((a, b) => {
      if (a.daysUntilNext !== b.daysUntilNext) return a.daysUntilNext - b.daysUntilNext;
      return a.member.name.localeCompare(b.member.name);
    });
  }, [plans, paid, openChoreLogs, allowanceTxs, filterSet, memberById, today]);

  const pay = (due: AllowanceDue | undefined, logs: ChoreCompletion[], snapshot = data, toAccount = false) => {
    const restore =
      toAccount && due
        ? creditAllowanceToAccount(snapshot, due, logs, t('finance.accountAllowanceNote'))
        : recordPayout(snapshot, due, logs);
    if (!restore) {
      setChanged(true);
      return;
    }
    setUndo({
      kind: toAccount ? 'credited' : due && logs.length ? 'payoutBonus' : due ? 'payout' : 'bonus',
      restore,
    });
    haptic('match');
    playSound('todoDone');
  };

  const togglePaid = (due: AllowanceDue, withBonus = false, toAccount = false) => {
    if (due.paidOn) {
      setAllowancePaid(due, false);
      setUndo(null);
      haptic('tap');
      playSound('shopPop');
      return;
    }
    const logs = withBonus ? openChoreLogs.filter((log) => log.memberId === due.memberId) : [];
    if (due.date > todayDate()) setEarly({ due, logs, snapshot: data, toAccount });
    else pay(due, logs, data, toAccount);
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

      {lanes.length > 0 ? (
        <div className="fin-swimlanes" tabIndex={-1}>
          {lanes.map((lane) => {
            const { member, plan, pastItem, currentItem, nextItem, progress, bonuses, bonusCents, totalOpenCents, balanceCents } = lane;
            const currentOverdue = Boolean(currentItem && !currentItem.paidOn && currentItem.daysFromToday < 0);
            const currentToday = Boolean(currentItem && !currentItem.paidOn && currentItem.daysFromToday === 0);
            const currentTone = currentOverdue ? 'overdue' : currentToday ? 'today' : 'upcoming';

            return (
              <section
                key={member.id}
                id={'finance-allowance-' + member.id}
                tabIndex={-1}
                className={`fin-lane ${currentOverdue ? 'is-overdue' : ''}`}
                style={{ '--lane-c': member.color } as CSSProperties}
                aria-label={member.name}
              >
                {/* Left fixed head (top row on mobile) */}
                <div className="fin-lane-head">
                  <div className="fin-lane-ident">
                    <Avatar member={member} size={38} ring={false} />
                    <div className="fin-lane-meta">
                      <strong>{member.name}</strong>
                      <small className="muted">
                        {plan ? `${money(plan.cents)} · ${t(`finance.${plan.frequency}`)}` : t('finance.noPlanShort')}
                      </small>
                    </div>
                  </div>

                  <div className="fin-lane-status">
                    <div className="fin-lane-balance">
                      <span className="muted small">{t('finance.accountBalanceLabel')}</span>
                      <strong className={balanceCents < 0 ? 'neg' : ''}>{money(balanceCents)}</strong>
                    </div>
                    <span className={`fin-lane-due ${totalOpenCents > 0 ? 'open' : 'clear'}`}>
                      {totalOpenCents > 0
                        ? t('finance.openTotalLabel', { amount: money(totalOpenCents) })
                        : `✓ ${t('finance.allPaidShort')}`}
                    </span>
                    <div className="fin-lane-head-actions">
                      <button
                        type="button"
                        className="btn fin-btn-sm"
                        onClick={() => {
                          haptic('tap');
                          setAccountMemberId(member.id);
                        }}
                      >
                        {t('finance.accountBtn')}
                      </button>
                      {choresEnabled && (
                        <button
                          type="button"
                          className="btn fin-btn-sm"
                          onClick={() => {
                            haptic('tap');
                            setBookChoreFor(member.id);
                          }}
                        >
                          {t('finance.addBonusShort')}
                        </button>
                      )}
                      {plan ? (
                        <button
                          type="button"
                          className="icon-btn fin-lane-edit-btn"
                          aria-label={t('finance.editPlan')}
                          title={t('finance.editPlan')}
                          onClick={() => {
                            haptic('tap');
                            setEditingPlan(plan);
                          }}
                        >
                          ✎
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn fin-btn-sm"
                          onClick={() => {
                            haptic('tap');
                            setEditingPlan({ newForMemberId: member.id });
                          }}
                        >
                          {t('finance.addPlanShort')}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right horizontal timeline track */}
                <div className="fin-lane-track">
                  {/* 1. Past period card (last payout or missed period) */}
                  {pastItem && (
                    <article className={`fin-event-card is-past ${pastItem.paidOn ? 'is-paid' : 'is-missed'}`}>
                      <div className="fin-event-top">
                        <span className={`fin-pill ${pastItem.paidOn ? 'ok' : 'danger'}`}>
                          {pastItem.paidOn ? `✓ ${t('finance.paidBadge')}` : t('finance.missedBadge')}
                        </span>
                        <span className="muted small">{compactDate(pastItem.date)}</span>
                      </div>
                      <strong className="fin-event-amount">{money(pastItem.cents)}</strong>
                      <span className="muted small fin-event-sub">
                        {pastItem.paidOn ? t('finance.lastPayout') : relativeDaysLabel(pastItem.daysFromToday)}
                      </span>
                      {!pastItem.paidOn && (
                        <button type="button" className="btn fin-btn-sm fin-event-btn" onClick={() => togglePaid(pastItem, false)}>
                          {t('finance.payPastBtn')}
                        </button>
                      )}
                    </article>
                  )}

                  {/* 2. Current / active allowance card */}
                  {currentItem && (
                    <article className={`fin-event-card is-current tone-${currentTone}`}>
                      <div className="fin-event-top">
                        <span className={`fin-pill ${currentOverdue ? 'danger' : 'accent'}`}>
                          {currentOverdue
                            ? t('finance.overdueBadge')
                            : currentToday
                              ? t('finance.dueToday')
                              : relativeDaysLabel(currentItem.daysFromToday)}
                        </span>
                        <span className="muted small">{compactDate(currentItem.date)}</span>
                      </div>

                      <div className="fin-event-amount-row">
                        <strong className="fin-event-amount lg">{money(currentItem.cents)}</strong>
                        {bonusCents > 0 && (
                          <span className="fin-event-bonus-tag">
                            +{money(bonusCents)} {t('finance.choresShort')}
                          </span>
                        )}
                      </div>

                      <div className="fin-lane-meter" aria-hidden>
                        <i style={{ width: `${Math.round((currentOverdue ? 1 : progress) * 100)}%` }} />
                      </div>

                      <div className="fin-event-actions">
                        <button
                          type="button"
                          className={`btn fin-btn-sm fin-event-btn ${currentOverdue || currentToday ? 'primary' : ''}`}
                          onClick={() => togglePaid(currentItem, bonusCents > 0, false)}
                        >
                          {bonusCents > 0
                            ? t('finance.markPaidWithBonus', { amount: money(currentItem.cents + bonusCents) })
                            : t('finance.markPaidShort')}
                        </button>
                        <button
                          type="button"
                          className="btn fin-btn-sm fin-event-btn"
                          onClick={() => togglePaid(currentItem, bonusCents > 0, true)}
                        >
                          {t('finance.creditToAccountBtn')}
                        </button>
                      </div>
                    </article>
                  )}

                  {/* 3. Open bonus / chore cards for this child */}
                  {bonuses.map((log) => {
                    const completing = isCompleting(log.id);
                    return (
                      <article key={log.id} className={`fin-event-card is-bonus ${completing ? 'hw-completing' : ''}`}>
                        <div className="fin-event-top">
                          <span className="fin-event-bonus-amt">+{money(log.cents)}</span>
                          <span className="muted small">{compactDate(log.date)}</span>
                        </div>
                        <div className="fin-event-bonus-title">
                          <span className="fin-event-bonus-ico" aria-hidden>
                            {log.icon}
                          </span>
                          <strong>{log.title}</strong>
                        </div>
                        <div className="fin-event-bonus-actions">
                          <button
                            type="button"
                            className="btn fin-btn-sm fin-event-btn"
                            disabled={completing}
                            onClick={() => paySingleBonus(log)}
                          >
                            {t('finance.paySingleBonus')}
                          </button>
                          <button
                            type="button"
                            className="btn fin-icon-btn danger-ghost"
                            aria-label={t('common.delete')}
                            disabled={completing}
                            onClick={() => setRemove(log)}
                          >
                            ×
                          </button>
                        </div>
                      </article>
                    );
                  })}

                  {/* 4. Next upcoming period preview card */}
                  {nextItem && (
                    <article className="fin-event-card is-upcoming">
                      <div className="fin-event-top">
                        <span className="fin-pill subtle">{t('finance.nextBadge')}</span>
                        <span className="muted small">{compactDate(nextItem.date)}</span>
                      </div>
                      <strong className="fin-event-amount muted">{money(nextItem.cents)}</strong>
                      <span className="muted small fin-event-sub">{relativeDaysLabel(nextItem.daysFromToday)}</span>
                    </article>
                  )}
                </div>
              </section>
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
            undo.kind === 'credited'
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
        <AllowanceHistoryModal
          filterMemberIds={[...filterSet]}
          onTogglePaid={(due) => togglePaid(due, false)}
          onClose={() => setHistoryOpen(false)}
        />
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

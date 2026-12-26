import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModuleHeader } from '../components/Header';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar, type ViewTabOption } from '../components/ViewTabs';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import {
  allowanceMembers,
  completeChore,
  defaultFinanceFeature,
  financeStore,
  nextAllowanceForPlan,
  openChoreBonusByMember,
  recordPayout,
  setAllowancePaid,
  useFinanceSettings,
  visibleFinanceFeatures,
  type AllowanceDue,
  type AllowancePlan,
  type ChoreCompletion,
  type ChoreTask,
  type FinanceData,
  type FinanceFeatureId,
  type ResolvedExpenseGroup,
} from '../lib/finance';
import { onFinanceTabRequest } from '../lib/financeNav';
import { haptic } from '../lib/haptics';
import { useSessionTab } from '../lib/hooks';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import { softly } from '../lib/transition';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import type { Member } from '../types';
import { AllowanceHistoryModal, ChoreEditor, PlanEditor, SporadicChoreModal } from './FinanceAllowanceModals';
import { Expenses } from './FinanceExpenses';
import { compactDate, Empty, money, relativeDaysLabel, saved, todayDate } from './financeShared';
import './finance.css';

export function FinanceModule({ onSettings }: { onSettings: () => void }) {
  const { settings } = useFinanceSettings();
  const visibleTabs = useMemo(() => visibleFinanceFeatures(settings), [settings]);
  const [activeTab, setTab] = useSessionTab<FinanceFeatureId>('finance', defaultFinanceFeature(settings), visibleTabs);

  const { plans, paid } = usePersisted(financeStore);
  const { members, deviceMemberId } = useStore();
  const miniApps = useMiniApps();
  const today = useToday();

  // Multi-select person filter (defaults to this device's assigned person, or empty = "Alle")
  const [filterMemberIds, setFilterMemberIds] = useState<string[]>(() => (deviceMemberId ? [deviceMemberId] : []));
  const [seenDeviceOwner, setSeenDeviceOwner] = useState<string | null>(deviceMemberId);
  if (seenDeviceOwner !== deviceMemberId) {
    setSeenDeviceOwner(deviceMemberId);
    setFilterMemberIds(deviceMemberId ? [deviceMemberId] : []);
  }

  // Toolbar-triggered modal states controlled cleanly without effect ticks
  const [groupModal, setGroupModal] = useState<ResolvedExpenseGroup | 'new' | null>(null);
  const [allowanceHistoryOpen, setAllowanceHistoryOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<AllowancePlan | 'new' | null>(null);
  const [bookChoreFor, setBookChoreFor] = useState<string | '' | null>(null);

  const scopedIds = miniApps.builtInMembers?.finance;
  const scopedMembers = useMemo(() => allowanceMembers(members, scopedIds), [members, scopedIds]);
  const [notice, setNotice] = useState(false);
  useEffect(() => {
    let rafId = 0;
    const off = onFinanceTabRequest(({ tab, target }) => {
      const mapped = tab === 'chores' ? 'allowance' : tab;
      if (!visibleTabs.includes(mapped)) {
        setNotice(true);
        return;
      }
      setTab(mapped);
      if (target) setFilterMemberIds(mapped === 'allowance' ? [target] : []);
      if (target || tab === 'chores') {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          const el = target
            ? document.getElementById('finance-' + mapped + '-' + target)
            : document.querySelector<HTMLElement>('.fin-chores-sidekick');
          if (!el) {
            if (target) setNotice(true);
            return;
          }
          el.focus({ preventScroll: true });
          el.scrollIntoView({ block: 'center' });
        });
      }
    });
    return () => {
      cancelAnimationFrame(rafId);
      off();
    };
  }, [setTab, visibleTabs]);

  const canAddPlan = useMemo(
    () => scopedMembers.some((member) => !plans.some((plan) => plan.memberId === member.id)),
    [scopedMembers, plans],
  );

  // Person filter list: all family members on Expenses, scoped allowance members on Allowance
  const filterPool = activeTab === 'allowance' ? scopedMembers : members;
  const filterPoolIds = useMemo(() => filterPool.map((m) => m.id), [filterPool]);
  const effectiveFilterIds = useMemo(() => {
    const validIds = new Set(filterPool.map((m) => m.id));
    return filterMemberIds.filter((id) => validIds.has(id));
  }, [filterMemberIds, filterPool]);
  const effectiveFilterSet = useMemo(() => new Set(effectiveFilterIds), [effectiveFilterIds]);
  const openAllowanceCount = plans.filter((plan) => {
    if (!scopedMembers.some((m) => m.id === plan.memberId)) return false;
    if (activeTab === 'allowance' && effectiveFilterSet.size && !effectiveFilterSet.has(plan.memberId)) return false;
    const { current, daysUntilNext } = nextAllowanceForPlan(plan, today, paid);
    return !current.paidOn && daysUntilNext <= 0;
  }).length;

  const toggleFilterMember = (id: string) => {
    haptic('tap');
    setFilterMemberIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  const tabOptions: ViewTabOption<FinanceFeatureId>[] = visibleTabs.map((id) => ({
    id,
    label: t(`finance.${id}`),
    content: (
      <span className="fin-tab-content">
        <span>{t(`finance.${id}`)}</span>
        {id === 'allowance' && openAllowanceCount > 0 && <span className="fin-tab-pill">{openAllowanceCount}</span>}
      </span>
    ),
  }));

  const primaryAction =
    activeTab === 'expenses'
      ? {
          label: t('finance.createGroupBtn'),
          icon: 'wappPlus' as const,
          onClick: () => {
            haptic('tap');
            setGroupModal('new');
          },
        }
      : canAddPlan
        ? {
            label: t('finance.addPlanShort'),
            icon: 'wappPlus' as const,
            onClick: () => {
              haptic('tap');
              setEditingPlan('new');
            },
          }
        : null;

  const secondaryActions =
    activeTab === 'allowance' ? (
      <>
        <button
          type="button"
          className="btn"
          onClick={() => {
            haptic('tap');
            setAllowanceHistoryOpen(true);
          }}
        >
          {t('finance.historyBtn')}
        </button>
        <button
          type="button"
          className="btn"
          disabled={!scopedMembers.length}
          onClick={() => {
            haptic('tap');
            setBookChoreFor(effectiveFilterIds.length === 1 ? effectiveFilterIds[0] : '');
          }}
        >
          {t('finance.addBonusBtn')}
        </button>
      </>
    ) : undefined;

  return (
    <>
      <ModuleHeader
        title={t('titles.finance')}
        onSettings={onSettings}
        memberScope={
          filterPool.length > 1
            ? {
                mode: 'participants',
                allowedIds: filterPoolIds,
                strictParticipants: true,
                selectedIds: effectiveFilterSet,
                onSelectOnly: (id) => setFilterMemberIds((cur) => (cur.length === 1 && cur[0] === id ? [] : [id])),
                onToggle: toggleFilterMember,
                onShowAll: () => setFilterMemberIds([]),
                multiSelect: true,
              }
            : undefined
        }
      />
      {notice && (
        <OverlayToast tone="danger" onClose={() => setNotice(false)}>
          {t('finance.unavailable')}
        </OverlayToast>
      )}
      <div className="finance-module">
        <WappToolbar<FinanceFeatureId>
          tabs={tabOptions}
          value={activeTab}
          ariaLabel={t('titles.finance')}
          onChange={(id) => softly(() => setTab(id))}
          secondary={secondaryActions}
          primary={primaryAction}
        />

        <div className="finance-scroll">
          {activeTab === 'expenses' && (
            <Expenses filterMemberIds={effectiveFilterIds} groupModal={groupModal} setGroupModal={setGroupModal} />
          )}
          {activeTab === 'allowance' && (
            <Allowances
              scopedMembers={scopedMembers}
              filterMemberIds={effectiveFilterIds}
              historyOpen={allowanceHistoryOpen}
              setHistoryOpen={setAllowanceHistoryOpen}
              editingPlan={editingPlan}
              setEditingPlan={setEditingPlan}
              bookChoreFor={bookChoreFor}
              setBookChoreFor={setBookChoreFor}
            />
          )}
        </div>
      </div>
    </>
  );
}

/* ─────────────────────────── ALLOWANCE + SPORADIC CHORES ─────────────────────────── */

function Allowances({
  scopedMembers,
  filterMemberIds,
  historyOpen,
  setHistoryOpen,
  editingPlan,
  setEditingPlan,
  bookChoreFor,
  setBookChoreFor,
}: {
  scopedMembers: readonly Member[];
  filterMemberIds: readonly string[];
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  editingPlan: AllowancePlan | 'new' | null;
  setEditingPlan: (plan: AllowancePlan | 'new' | null) => void;
  bookChoreFor: string | '' | null;
  setBookChoreFor: (val: string | '' | null) => void;
}) {
  const { memberById } = useStore();
  const data = usePersisted(financeStore);
  const { plans, paid, chores, choreLogs } = data;
  const today = useToday();

  const [editingChore, setEditingChore] = useState<ChoreTask | 'new' | null>(null);
  const [undo, setUndo] = useState<{ due?: AllowanceDue; bonus: boolean; restore: () => boolean } | null>(null);
  const [early, setEarly] = useState<{ due: AllowanceDue; logs: ChoreCompletion[]; snapshot: FinanceData } | null>(null);
  const [remove, setRemove] = useState<ChoreCompletion | null>(null);
  const [changed, setChanged] = useState(false);
  const filterSet = useMemo(
    () => new Set(scopedMembers.filter((m) => !filterMemberIds.length || filterMemberIds.includes(m.id)).map((m) => m.id)),
    [scopedMembers, filterMemberIds],
  );
  const bonusByMember = useMemo(() => openChoreBonusByMember(choreLogs), [choreLogs]);

  const items = useMemo(
    () =>
      plans
        .filter((plan) => filterSet.has(plan.memberId))
        .flatMap((plan) => {
          const member = memberById.get(plan.memberId);
          if (!member) return [];
          const info = nextAllowanceForPlan(plan, today, paid);
          return [{ plan, member, ...info, bonus: bonusByMember.get(plan.memberId) }];
        })
        .sort((a, b) => a.daysUntilNext - b.daysUntilNext),
    [plans, filterSet, today, paid, memberById, bonusByMember],
  );

  const openChoreLogs = useMemo(
    () => choreLogs.filter((log) => !log.paidOn && memberById.has(log.memberId) && filterSet.has(log.memberId)),
    [choreLogs, memberById, filterSet],
  );

  const pay = (due: AllowanceDue | undefined, logs: ChoreCompletion[], snapshot = data) => {
    const restore = recordPayout(snapshot, due, logs);
    if (!restore) {
      setChanged(true);
      return;
    }
    setUndo({ due, bonus: !!logs.length, restore });
    haptic('match');
    playSound('todoDone');
  };
  const togglePaid = (due: AllowanceDue, withBonus = false) => {
    if (due.paidOn) {
      setAllowancePaid(due, false);
      setUndo(null);
      haptic('tap');
      playSound('shopPop');
      return;
    }
    const logs = withBonus ? openChoreLogs.filter((log) => log.memberId === due.memberId) : [];
    if (due.date > todayDate()) setEarly({ due, logs, snapshot: data });
    else pay(due, logs);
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
          confirmLabel={t('finance.markPaid')}
          onClose={() => setEarly(null)}
          onConfirm={() => {
            if (filterSet.has(early.due.memberId)) pay(early.due, early.logs, early.snapshot);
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
      {items.length > 0 ? (
        <>
          {/* Per-child allowance plans */}
          <ul className="finance-grid">
            {items.map(({ plan, member, current, next, daysUntilNext, progress, bonus }) => {
              const isOverdue = !current.paidOn && daysUntilNext < 0;
              const isDueToday = !current.paidOn && daysUntilNext === 0;
              const isCurrentPaid = !!current.paidOn;
              const statusTone = isCurrentPaid ? 'paid' : isOverdue ? 'overdue' : isDueToday ? 'today' : 'upcoming';
              return (
                <li
                  className={`finance-card fin-plan-card ${statusTone}`}
                  key={plan.memberId}
                  tabIndex={-1}
                  id={'finance-allowance-' + plan.memberId}
                  style={{ '--member-color': member.color } as CSSProperties}
                >
                  <div className="finance-card-head">
                    <Avatar member={member} size={40} ring={false} />
                    <div className="fin-plan-ident">
                      <strong>{member.name}</strong>
                      <div className="fin-plan-tags">
                        <span className="fin-pill subtle">{t(`finance.${plan.frequency}`)}</span>
                        {bonus && bonus.cents > 0 && (
                          <span className="fin-pill ok">
                            {!isCurrentPaid && money(current.cents)} +{money(bonus.cents)} {t('finance.choresShort')}
                          </span>
                        )}
                      </div>
                    </div>
                    <strong className="finance-amount fin-amount-lg">
                      {money(current.cents + (isCurrentPaid ? 0 : (bonus?.cents ?? 0)))}
                    </strong>
                  </div>

                  {/* Countdown & progress bar */}
                  <div className="fin-countdown">
                    <div className="fin-countdown-row">
                      <span className={`fin-status-dot ${statusTone}`} aria-hidden />
                      <span className="fin-countdown-text">
                        {isCurrentPaid
                          ? t('finance.paidNextIn', {
                              paid: compactDate(current.paidOn!),
                              next: relativeDaysLabel(daysUntilNext),
                            })
                          : isOverdue
                            ? t('finance.overdueOn', { date: compactDate(current.date), n: Math.abs(daysUntilNext) })
                            : `${relativeDaysLabel(daysUntilNext)} · ${compactDate(next.date)}`}
                      </span>
                    </div>
                    <div className="fin-progress-track" aria-hidden>
                      <div
                        className={`fin-progress-fill ${statusTone}`}
                        style={{ width: `${Math.round((isOverdue ? 1 : progress) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="finance-actions">
                    <button type="button" className="btn fin-btn-sm" onClick={() => setEditingPlan(plan)}>
                      {t('common.edit')}
                    </button>
                    <button type="button" className="btn fin-btn-sm" onClick={() => setBookChoreFor(member.id)}>
                      {t('finance.addBonusShort')}
                    </button>
                    {!isCurrentPaid && bonus && bonus.cents > 0 ? (
                      <button type="button" className="btn primary fin-btn-sm" onClick={() => togglePaid(current, true)}>
                        {t('finance.markPaidWithBonus', { amount: money(current.cents + bonus.cents) })}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={`btn fin-btn-sm ${isCurrentPaid ? '' : 'primary'}`}
                        onClick={() => togglePaid(current)}
                      >
                        {t(isCurrentPaid ? 'finance.markOpen' : 'finance.markPaidShort')}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        !openChoreLogs.length && (
          <Empty
            title={filterMemberIds.length ? t('finance.noAllowanceForFilter') : t('finance.emptyAllowance')}
            hint={filterMemberIds.length ? t('finance.noAllowanceForFilterHint') : t('finance.emptyAllowanceHint')}
          />
        )
      )}

      {/* Compact Secondary Sidekick: Sporadic Chores & Open Bonuses */}
      {scopedMembers.length > 0 && (openChoreLogs.length > 0 || chores.length > 0) && (
        <section className="fin-chores-sidekick" tabIndex={-1}>
          <div className="fin-section-head">
            <div>
              <h3>{t('finance.choresSidekickTitle')}</h3>
              <p className="muted fin-section-sub">{t('finance.choresSidekickHint')}</p>
            </div>
            <button type="button" className="btn fin-btn-sm" onClick={() => setEditingChore('new')}>
              {t('finance.addChoreTemplate')}
            </button>
          </div>

          {chores.length > 0 && (
            <div className="fin-chore-chips">
              {chores.map((chore) => (
                <div key={chore.id} className="fin-chore-chip-wrap">
                  <button
                    type="button"
                    className="fin-chore-chip"
                    onClick={() => {
                      if (filterMemberIds.length === 1) {
                        completeChore(chore, filterMemberIds[0]);
                        haptic('match');
                        playSound('todoDone');
                      } else if (scopedMembers.length === 1) {
                        completeChore(chore, scopedMembers[0].id);
                        haptic('match');
                        playSound('todoDone');
                      } else {
                        setBookChoreFor(`preset:${chore.id}`);
                      }
                    }}
                  >
                    <span aria-hidden>{chore.icon}</span>
                    <span>{chore.title}</span>
                    <strong className="fin-chore-chip-val">+{money(chore.cents)}</strong>
                  </button>
                  <button
                    type="button"
                    className="fin-chore-chip-edit"
                    aria-label={t('common.edit')}
                    onClick={() => setEditingChore(chore)}
                  >
                    ✎
                  </button>
                </div>
              ))}
            </div>
          )}

          {openChoreLogs.length > 0 && (
            <ul className="fin-tx-list">
              {openChoreLogs.map((log, index) => {
                const member = memberById.get(log.memberId);
                if (!member) return null;
                return (
                  <li
                    key={log.id}
                    className="fin-tx-row"
                    tabIndex={-1}
                    id={
                      !items.some((i) => i.member.id === log.memberId) &&
                      openChoreLogs.findIndex((l) => l.memberId === log.memberId) === index
                        ? 'finance-allowance-' + log.memberId
                        : undefined
                    }
                  >
                    <span className="fin-tx-icon" aria-hidden>
                      {log.icon}
                    </span>
                    <div className="fin-tx-main">
                      <strong>{log.title}</strong>
                      <div className="fin-tl-meta muted">
                        <span className="finance-person">
                          <Avatar member={member} size={18} ring={false} /> {member.name}
                        </span>
                        <span>·</span>
                        <span>{compactDate(log.date)}</span>
                      </div>
                    </div>
                    <strong className="finance-amount">+{money(log.cents)}</strong>
                    <div className="fin-tx-actions">
                      <button
                        type="button"
                        className="btn fin-btn-sm"
                        onClick={() => {
                          pay(undefined, [log]);
                        }}
                      >
                        {t('finance.markPaidShort')}
                      </button>
                      <button
                        type="button"
                        className="btn fin-icon-btn danger-ghost"
                        aria-label={t('common.delete')}
                        onClick={() => {
                          setRemove(log);
                        }}
                      >
                        ×
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {undo && !changed && !historyOpen && !early && !remove && (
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
            undo.due && undo.bonus ? 'finance.payoutWithBonusRecorded' : undo.due ? 'finance.payoutRecorded' : 'finance.bonusPaidRecorded',
          )}
        </OverlayToast>
      )}

      {/* Allowance Timeline & Chore History Dialog */}
      {historyOpen && !early && (
        <AllowanceHistoryModal
          filterMemberIds={[...filterSet]}
          onTogglePaid={(due) => togglePaid(due, false)}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      {/* Book Sporadic Chore / Bonus Dialog */}
      {bookChoreFor !== null && (
        <SporadicChoreModal
          members={scopedMembers}
          chores={chores}
          initialMemberId={bookChoreFor.startsWith('preset:') ? (filterMemberIds.length === 1 ? filterMemberIds[0] : '') : bookChoreFor}
          initialChoreId={bookChoreFor.startsWith('preset:') ? bookChoreFor.slice(7) : undefined}
          onClose={() => setBookChoreFor(null)}
        />
      )}

      {editingChore && <ChoreEditor chore={editingChore === 'new' ? undefined : editingChore} onClose={() => setEditingChore(null)} />}

      {editingPlan && (
        <PlanEditor
          members={
            editingPlan === 'new'
              ? scopedMembers.filter((member) => !plans.some((plan) => plan.memberId === member.id))
              : scopedMembers.filter((m) => m.id === editingPlan.memberId)
          }
          plan={editingPlan === 'new' ? undefined : editingPlan}
          onClose={() => setEditingPlan(null)}
        />
      )}
    </>
  );
}

import { publicDemo } from '../lib/publicDemo';
import { useEffect, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { PersonPicker } from '../components/PersonPicker';
import { Avatar, AvatarStack } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModuleHeader } from '../components/Header';
import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { ViewTabs, WappToolbar, type ViewTabOption } from '../components/ViewTabs';
import { locale, t } from '../i18n';
import { useToday } from '../lib/clock';
import { dayKey, fmt } from '../lib/dates';
import {
  GROUP_ICONS,
  allowanceTimeline,
  centsFromInput,
  completeAdHocChore,
  completeChore,
  defaultFinanceFeature,
  groupLedgers,
  visibleTransfers,
  splitCents,
  paymentPreview,
  type Transfer,
  type FinanceData,
  type ChoreCompletion,
  allowanceMembers,
  recordPayout,
  expenseGroupKey,
  financeStore,
  nextAllowanceForPlan,
  openChoreBonusByMember,
  setAllowancePaid,
  setChoreLogPaid,
  useFinanceSettings,
  visibleFinanceFeatures,
  type AllowanceDue,
  type AllowanceFrequency,
  type AllowancePlan,
  type ChoreTask,
  type Expense,
  type ExpenseGroup,
  type FinanceFeatureId,
  type FinancePerson,
  type ResolvedExpenseGroup,
} from '../lib/finance';
import { onFinanceTabRequest } from '../lib/financeNav';
import { haptic } from '../lib/haptics';
import { useSessionTab } from '../lib/hooks';
import { uid } from '../lib/id';
import { parseYmd } from '../lib/localEvents';
import { storage, usePersisted } from '../lib/persisted';
import { proxyOf } from '../lib/events';
import { mergeSplid, SplidSyncError, syncSplidGroup, type SplidErrorCode } from '../lib/splid';
import { capabilities } from '../native/platform';
import { playSound } from '../lib/sounds';
import { softly } from '../lib/transition';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import type { Member } from '../types';
import './finance.css';

const CHORE_ICONS = ['🗑️', '🍽️', '🧹', '🧽', '🪴', '🛏️', '🧺', '🐕', '🚗', '🌿', '🛒', '✨'] as const;

const CHORE_PRESETS = [
  { key: 'trash', icon: '🗑️', cents: 100 },
  { key: 'dishwasher', icon: '🍽️', cents: 150 },
  { key: 'room', icon: '🧹', cents: 200 },
  { key: 'vacuum', icon: '🧽', cents: 250 },
  { key: 'plants', icon: '🪴', cents: 100 },
  { key: 'table', icon: '🍽️', cents: 50 },
] as const;

const todayDate = () => dayKey(new Date());
const compactDate = (date: string) => fmt(parseYmd(date), { weekday: 'short', day: 'numeric', month: 'short' });
const money = (cents: number) => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR' }).format(cents / 100);

function saved() {
  haptic('tap');
  playSound('eventSaved');
}

function relativeDaysLabel(days: number): string {
  if (days === 0) return t('finance.dueToday');
  if (days === 1) return t('finance.dueTomorrow');
  if (days > 1) return t('finance.inDays', { n: days });
  if (days === -1) return t('finance.yesterday');
  return t('finance.daysAgo', { n: Math.abs(days) });
}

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
  useEffect(
    () =>
      onFinanceTabRequest(({ tab, target }) => {
        const mapped = tab === 'chores' ? 'allowance' : tab;
        if (!visibleTabs.includes(mapped)) {
          setNotice(true);
          return;
        }
        setTab(mapped);
        if (target) setFilterMemberIds(mapped === 'allowance' ? [target] : []);
        if (target || tab === 'chores') {
          requestAnimationFrame(() => {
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
      }),
    [setTab, visibleTabs],
  );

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

function Empty({ title, hint, action, extra }: { title: string; hint: string; action?: ReactNode; extra?: ReactNode }) {
  return (
    <div className="finance-empty">
      <span className="finance-orb" aria-hidden>
        <GlyphIcon name="finance" glyph="💶" />
      </span>
      <h3>{title}</h3>
      <p className="muted">{hint}</p>
      {action}
      {extra}
    </div>
  );
}

function FormButtons({
  onClose,
  disabled,
  extra,
  submitLabel,
}: {
  onClose: () => void;
  disabled: boolean;
  extra?: ReactNode;
  submitLabel?: string;
}) {
  const close = useModalClose(onClose);
  return (
    <div className="modal-actions finance-form-actions">
      {extra}
      <button type="button" className="btn" onClick={close}>
        {t('common.cancel')}
      </button>
      <button type="submit" className="btn primary" disabled={disabled}>
        {submitLabel ?? t('common.save')}
      </button>
    </div>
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

function AllowanceHistoryModal({
  filterMemberIds,
  onTogglePaid,
  onClose,
}: {
  filterMemberIds: readonly string[];
  onTogglePaid: (due: AllowanceDue) => void;
  onClose: () => void;
}) {
  const close = useModalClose(onClose);
  const { memberById } = useStore();
  const data = usePersisted(financeStore);
  const today = useToday();
  const filterSet = useMemo(() => new Set(filterMemberIds), [filterMemberIds]);

  const timeline = useMemo(
    () =>
      allowanceTimeline(data, today, { pastPeriods: 4, futurePeriods: 4 }).filter(
        (item) => memberById.has(item.memberId) && filterSet.has(item.memberId),
      ),
    [data, today, memberById, filterSet],
  );

  const paidChores = useMemo(
    () => data.choreLogs.filter((log) => memberById.has(log.memberId) && filterSet.has(log.memberId)).slice(0, 15),
    [data.choreLogs, memberById, filterSet],
  );

  return (
    <Modal onClose={onClose} label={t('finance.timelineTitle')}>
      <div className="modal finance-history-modal">
        <div className="fin-modal-head">
          <div>
            <h2>{t('finance.timelineTitle')}</h2>
            <p className="muted fin-section-sub">{t('finance.timelineHint')}</p>
          </div>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={close}>
            ✕
          </button>
        </div>

        <div className="fin-modal-scroll">
          {timeline.length > 0 ? (
            <ol className="fin-timeline">
              {timeline.map((item) => {
                const member = memberById.get(item.memberId);
                if (!member) return null;
                const isPaid = !!item.paidOn;
                const isOverdue = !isPaid && item.daysFromToday < 0;
                const isCurrent = item.phase === 'current';
                const nodeTone = isPaid ? 'paid' : isOverdue ? 'overdue' : isCurrent ? 'current' : 'upcoming';
                return (
                  <li key={`${item.memberId}:${item.period}`} className={`fin-tl-item phase-${item.phase} tone-${nodeTone}`}>
                    <div className="fin-tl-rail" aria-hidden>
                      <span className={`fin-tl-node ${nodeTone}`}>{isPaid ? '✓' : isCurrent ? '●' : ''}</span>
                    </div>
                    <div className="fin-tl-body" style={{ '--member-color': member.color } as CSSProperties}>
                      <div className="fin-tl-main">
                        <Avatar member={member} size={32} ring={false} />
                        <div className="fin-tl-copy">
                          <div className="fin-tl-title-row">
                            <strong>{member.name}</strong>
                            {isCurrent && (
                              <span className={`fin-pill ${isOverdue ? 'danger' : 'accent'}`}>
                                {isOverdue ? t('finance.overdueBadge') : t('finance.nextBadge')}
                              </span>
                            )}
                            {isPaid && <span className="fin-pill ok">{t('finance.paidBadge')}</span>}
                            {!isPaid && item.phase === 'past' && <span className="fin-pill danger">{t('finance.missedBadge')}</span>}
                          </div>
                          <div className="fin-tl-meta muted">
                            <span>{compactDate(item.date)}</span>
                            <span>·</span>
                            <span className={isCurrent || isOverdue ? 'fin-tl-countdown' : ''}>
                              {relativeDaysLabel(item.daysFromToday)}
                            </span>
                            {isPaid && item.paidOn && (
                              <>
                                <span>·</span>
                                <span>{t('finance.paidOn', { date: compactDate(item.paidOn) })}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="fin-tl-right">
                        <strong className="finance-amount">{money(item.cents)}</strong>
                        {(item.phase !== 'upcoming' || isPaid) && (
                          <button
                            type="button"
                            className={`btn fin-btn-sm ${!isPaid && (isCurrent || isOverdue) ? 'primary' : ''}`}
                            onClick={() => onTogglePaid(item)}
                          >
                            {t(isPaid ? 'finance.markOpen' : 'finance.markPaidShort')}
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="muted">{t('finance.emptyAllowance')}</p>
          )}

          {paidChores.length > 0 && (
            <div className="fin-modal-subsec">
              <h3>{t('finance.choreHistory')}</h3>
              <ul className="fin-tx-list">
                {paidChores.map((log) => {
                  const member = memberById.get(log.memberId);
                  if (!member) return null;
                  return (
                    <li key={log.id} className={`fin-tx-row ${log.paidOn ? 'is-paid' : ''}`}>
                      <span className="fin-tx-icon" aria-hidden>
                        {log.icon}
                      </span>
                      <div className="fin-tx-main">
                        <div className="fin-tl-title-row">
                          <strong>{log.title}</strong>
                          <span className={`fin-pill ${log.paidOn ? 'ok' : 'accent'}`}>
                            {log.paidOn ? t('finance.paidBadge') : t('finance.open')}
                          </span>
                        </div>
                        <div className="fin-tl-meta muted">
                          <span className="finance-person">
                            <Avatar member={member} size={18} ring={false} /> {member.name}
                          </span>
                          <span>·</span>
                          <span>{compactDate(log.date)}</span>
                        </div>
                      </div>
                      <strong className="finance-amount">+{money(log.cents)}</strong>
                      <button
                        type="button"
                        className="btn fin-btn-sm"
                        onClick={() => {
                          setChoreLogPaid(log.id, !log.paidOn);
                          saved();
                        }}
                      >
                        {t(log.paidOn ? 'finance.markOpen' : 'finance.markPaidShort')}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

function SporadicChoreModal({
  members,
  chores,
  initialMemberId,
  initialChoreId,
  onClose,
}: {
  members: readonly Member[];
  chores: readonly ChoreTask[];
  initialMemberId: string;
  initialChoreId?: string;
  onClose: () => void;
}) {
  const presetChore = initialChoreId ? chores.find((c) => c.id === initialChoreId) : undefined;
  const [memberId, setMemberId] = useState(initialMemberId || (members.length === 1 ? members[0].id : ''));
  const [title, setTitle] = useState(presetChore?.title ?? '');
  const [amount, setAmount] = useState(presetChore ? String(presetChore.cents / 100) : '1.50');
  const [icon, setIcon] = useState(presetChore?.icon ?? '✨');
  const [date, setDate] = useState(todayDate);

  const cents = centsFromInput(amount);
  const valid = Boolean(members.some((m) => m.id === memberId) && title.trim() && cents && date);

  const pickPreset = (pTitle: string, pCents: number, pIcon: string) => {
    setTitle(pTitle);
    setAmount(String(pCents / 100));
    setIcon(pIcon);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid || !cents) return;
    completeAdHocChore(title, cents, icon, memberId, date);
    saved();
    onClose();
  };

  return (
    <Modal onClose={onClose} label={t('finance.bookBonusTitle')}>
      <form className="modal finance-editor" onSubmit={submit}>
        <h2>{t('finance.bookBonusTitle')}</h2>

        <fieldset>
          <legend>{t('finance.choreWhoTitle')}</legend>
          <PersonPicker
            mode="single"
            className="finance-pills"
            label={t('finance.choreWhoTitle')}
            members={members}
            value={memberId}
            onChange={(id) => id && setMemberId(id)}
          />
        </fieldset>

        {/* Quick-fill from saved chores or built-in ideas */}
        <div className="fin-quick-presets">
          {chores.map((c) => (
            <button key={c.id} type="button" className="chip small" onClick={() => pickPreset(c.title, c.cents, c.icon)}>
              <span>{c.icon}</span>
              <span>{c.title}</span>
              <span className="muted">+{money(c.cents)}</span>
            </button>
          ))}
          {chores.length === 0 &&
            CHORE_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                className="chip small"
                onClick={() => pickPreset(t(`finance.chorePresets.${p.key}`), p.cents, p.icon)}
              >
                <span>{p.icon}</span>
                <span>{t(`finance.chorePresets.${p.key}`)}</span>
                <span className="muted">+{money(p.cents)}</span>
              </button>
            ))}
        </div>

        <div className="finance-fields">
          <label>
            {t('finance.description')}
            <input value={title} placeholder={t('finance.chorePresets.trash')} onChange={(e) => setTitle(e.target.value)} required />
          </label>
          <label>
            {t('finance.rewardAmount')}
            <input type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </label>
          <label>
            {t('finance.date')}
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
        </div>

        <fieldset>
          <legend>{t('finance.choreIcon')}</legend>
          <div className="fin-icon-picker">
            {CHORE_ICONS.map((glyph) => (
              <button
                type="button"
                key={glyph}
                className={`fin-icon-choice ${icon === glyph ? 'on' : ''}`}
                aria-pressed={icon === glyph}
                onClick={() => setIcon(glyph)}
              >
                {glyph}
              </button>
            ))}
          </div>
        </fieldset>

        <FormButtons onClose={onClose} disabled={!valid} />
      </form>
    </Modal>
  );
}

function PlanEditor({ members, plan, onClose }: { members: Member[]; plan?: AllowancePlan; onClose: () => void }) {
  const [memberId, setMemberId] = useState(plan?.memberId ?? (members.length === 1 ? members[0].id : ''));
  const [amount, setAmount] = useState(plan ? String(plan.cents / 100) : '');
  const [firstDate, setFirstDate] = useState(plan?.firstDate ?? todayDate);
  const [frequency, setFrequency] = useState<AllowanceFrequency>(plan?.frequency ?? 'weekly');
  const [remove, setRemove] = useState(false);
  const cents = centsFromInput(amount);
  const title = t(plan ? 'finance.editPlan' : 'finance.addPlan');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!cents || !firstDate || !members.some((member) => member.id === memberId)) return;
    financeStore.set((cur) => ({
      ...cur,
      plans: [...cur.plans.filter((item) => item.memberId !== memberId), { memberId, cents, firstDate, frequency }],
    }));
    saved();
    onClose();
  };
  if (remove)
    return (
      <ConfirmDialog
        title={t('finance.removePlan')}
        confirmLabel={t('common.delete')}
        onClose={() => setRemove(false)}
        onConfirm={() => {
          financeStore.set((cur) => ({ ...cur, plans: cur.plans.filter((item) => item.memberId !== memberId) }));
          saved();
          onClose();
        }}
      >
        {t('finance.removePlanHint')}
      </ConfirmDialog>
    );
  return (
    <Modal onClose={onClose} label={title}>
      <form className="modal finance-editor" onSubmit={submit}>
        <h2>{title}</h2>
        <fieldset>
          <legend>{t('finance.recipient')}</legend>
          <PersonPicker
            mode="single"
            className="finance-pills"
            label={t('finance.recipient')}
            members={members}
            value={memberId}
            onChange={(id) => id && setMemberId(id)}
          />
        </fieldset>
        <div className="finance-fields">
          <label>
            {t('finance.amount')}
            <input type="text" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required />
          </label>
          <label>
            {t('finance.frequency')}
            <select value={frequency} onChange={(event) => setFrequency(event.target.value === 'monthly' ? 'monthly' : 'weekly')}>
              <option value="weekly">{t('finance.weekly')}</option>
              <option value="monthly">{t('finance.monthly')}</option>
            </select>
          </label>
          <label>
            {t('finance.firstDate')}
            <input type="date" value={firstDate} onChange={(event) => setFirstDate(event.target.value)} required />
          </label>
        </div>
        <FormButtons
          onClose={onClose}
          disabled={!memberId || !cents || !firstDate}
          extra={
            plan && (
              <button type="button" className="btn danger" onClick={() => setRemove(true)}>
                {t('common.delete')}
              </button>
            )
          }
        />
      </form>
    </Modal>
  );
}

function ChoreEditor({ chore, onClose }: { chore?: ChoreTask; onClose: () => void }) {
  const [title, setTitle] = useState(chore?.title ?? '');
  const [amount, setAmount] = useState(chore ? String(chore.cents / 100) : '1.00');
  const [icon, setIcon] = useState(chore?.icon ?? '🗑️');
  const [remove, setRemove] = useState(false);
  const cents = centsFromInput(amount);
  const heading = t(chore ? 'finance.editChore' : 'finance.addChore');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !cents) return;
    const item: ChoreTask = { id: chore?.id ?? uid(), title: title.trim(), cents, icon };
    financeStore.set((cur) => ({
      ...cur,
      chores: chore ? cur.chores.map((c) => (c.id === chore.id ? item : c)) : [...cur.chores, item],
    }));
    saved();
    onClose();
  };
  if (remove && chore)
    return (
      <ConfirmDialog
        title={t('finance.removeChore')}
        confirmLabel={t('common.delete')}
        onClose={() => setRemove(false)}
        onConfirm={() => {
          financeStore.set((cur) => ({ ...cur, chores: cur.chores.filter((c) => c.id !== chore.id) }));
          saved();
          onClose();
        }}
      >
        {chore.title}
      </ConfirmDialog>
    );
  return (
    <Modal onClose={onClose} label={heading}>
      <form className="modal finance-editor" onSubmit={submit}>
        <h2>{heading}</h2>
        <fieldset>
          <legend>{t('finance.choreIcon')}</legend>
          <div className="fin-icon-picker">
            {CHORE_ICONS.map((glyph) => (
              <button
                type="button"
                key={glyph}
                className={`fin-icon-choice ${icon === glyph ? 'on' : ''}`}
                aria-pressed={icon === glyph}
                onClick={() => setIcon(glyph)}
              >
                {glyph}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="finance-fields">
          <label>
            {t('finance.description')}
            <input value={title} placeholder={t('finance.chorePresets.trash')} onChange={(e) => setTitle(e.target.value)} required />
          </label>
          <label>
            {t('finance.rewardAmount')}
            <input type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </label>
        </div>
        <FormButtons
          onClose={onClose}
          disabled={!title.trim() || !cents}
          extra={
            chore && (
              <button type="button" className="btn danger" onClick={() => setRemove(true)}>
                {t('common.delete')}
              </button>
            )
          }
        />
      </form>
    </Modal>
  );
}

/* ─────────────────────────── GROUP-CENTRIC EXPENSES ─────────────────────────── */

function Expenses({
  filterMemberIds,
  groupModal,
  setGroupModal,
}: {
  filterMemberIds: readonly string[];
  groupModal: ResolvedExpenseGroup | 'new' | null;
  setGroupModal: (val: ResolvedExpenseGroup | 'new' | null) => void;
}) {
  const { members, memberById, config } = useStore();
  const data = usePersisted(financeStore);
  const language = locale();

  const [editor, setEditor] = useState<{
    group: ResolvedExpenseGroup;
    entry?: Expense;
    settlement: boolean;
    proposal?: Transfer;
  } | null>(null);
  const [historyGroupKey, setHistoryGroupKey] = useState<string | null>(null);
  const [syncingGroupId, setSyncingGroupId] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const proxy = useMemo(() => proxyOf(config.settings), [config.settings]);
  useEffect(() => {
    if (!syncMessage) return;
    const timer = setTimeout(() => setSyncMessage(null), 6000);
    return () => clearTimeout(timer);
  }, [syncMessage]);
  const filterSet = useMemo(() => (filterMemberIds.length > 0 ? new Set(filterMemberIds) : null), [filterMemberIds]);

  const person = (ref: FinancePerson): Member =>
    (ref.memberId && memberById.get(ref.memberId)) || {
      id: ref.id,
      name: ref.name,
      avatar: { type: 'initials' },
      color: 'var(--accent)',
    };

  const splidErrorText = (code: SplidErrorCode): string => t(`finance.splidErrors.${code}`);

  const runSplidSync = async (inviteCode: string, icon?: string, customMemberIds?: string[], existingGroupId?: string) => {
    setSyncMessage(null);
    setSyncingGroupId(existingGroupId ?? '__new__');
    try {
      const result = await syncSplidGroup(inviteCode, proxy, members, t('finance.settlement'));
      const id = 'splid:' + result.link.groupId;
      if (existingGroupId && existingGroupId !== id) throw new SplidSyncError('invalid_code');
      financeStore.set((cur) => mergeSplid(cur, result, icon ?? '💶', customMemberIds ?? []));
      storage.write('fc.splid.code.' + id, result.link.inviteCode);
      saved();
      setSyncMessage({
        kind: 'ok',
        text:
          result.skipped > 0
            ? t('finance.splidSyncedSkipped', {
                n: result.expenses.length,
                group: result.link.groupName,
                skipped: result.skipped,
              })
            : t('finance.splidSynced', { n: result.expenses.length, group: result.link.groupName }),
      });
      return true;
    } catch (err) {
      const code: SplidErrorCode = err instanceof SplidSyncError ? err.code : 'unknown';
      setSyncMessage({ kind: 'err', text: splidErrorText(code) });
      return false;
    } finally {
      setSyncingGroupId(null);
    }
  };

  // Build rich group cards with entries, full participant lists, and balances
  const groupCards = useMemo(() => {
    const all = groupLedgers(data, language);
    return all.map(({ group: grp, entries, balances: rawBalances, transfers, label, last }) => {
      const balanceMap = new Map(rawBalances.map((b) => [b.person.memberId ?? b.person.id, b]));

      // Combine explicit group members + any people appearing in expenses
      const allBalances: { person: FinancePerson; cents: number }[] = [];
      const seen = new Set<string>();

      for (const mId of grp.memberIds) {
        const mem = memberById.get(mId);
        if (!mem) continue;
        seen.add(mId);
        const existing = balanceMap.get(mId);
        allBalances.push(existing ?? { person: { id: mem.id, name: mem.name, memberId: mem.id }, cents: 0 });
      }
      for (const b of rawBalances) {
        const k = b.person.memberId ?? b.person.id;
        if (!seen.has(k)) {
          seen.add(k);
          allBalances.push(b);
        }
      }

      // Sort balances: largest absolute non-zero first, then alphabetically
      allBalances.sort((a, b) => Math.abs(b.cents) - Math.abs(a.cents) || a.person.name.localeCompare(b.person.name, locale()));

      const participantMembers: Member[] = allBalances.map((b) => person(b.person));
      const participantMemberIds = new Set<string>([
        ...grp.memberIds,
        ...allBalances.map((b) => b.person.memberId).filter((id): id is string => Boolean(id)),
      ]);

      const total = entries.reduce((sum, entry) => sum + (entry.settlement ? 0 : entry.cents), 0);
      const expenseCount = entries.filter((entry) => !entry.settlement).length;
      return { group: grp, entries, allBalances, participantMembers, participantMemberIds, total, expenseCount, transfers, label, last };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, language, memberById]);

  const visibleCards = useMemo(() => {
    if (!filterSet) return groupCards;
    return groupCards.filter((card) => {
      for (const id of filterSet) {
        if (card.participantMemberIds.has(id)) return true;
      }
      return false;
    });
  }, [groupCards, filterSet]);

  const historyCard = historyGroupKey ? (groupCards.find((c) => c.group.key === historyGroupKey) ?? null) : null;

  return (
    <>
      {syncMessage && !groupModal && (
        <OverlayToast tone={syncMessage.kind === 'err' ? 'danger' : 'ok'} onClose={() => setSyncMessage(null)}>
          {syncMessage.text}
        </OverlayToast>
      )}
      {visibleCards.length > 0 ? (
        <div className="fin-groups-stack">
          {visibleCards.map(({ group, allBalances, participantMembers, total, expenseCount, entries, transfers, label, last }) => {
            const payments = visibleTransfers(transfers, filterSet);
            const displayBalances = filterSet
              ? allBalances.filter((b) => b.person.memberId && filterSet.has(b.person.memberId))
              : allBalances;
            const isSplid = Boolean(group.stored?.splid);
            const incomplete = Boolean(group.stored?.splid?.skipped);
            const code = isSplid ? storage.read('fc.splid.code.' + group.groupId) : undefined;
            const isSyncing = isSplid && syncingGroupId === group.groupId;
            const canSettle = participantMembers.length >= 2 || (!group.memberIds.length && members.length >= 2);

            return (
              <section key={group.key} className="fin-group-card" tabIndex={-1} id={'finance-expenses-' + group.key}>
                <header className="fin-group-head">
                  <div className="fin-group-ident">
                    <span className="fin-group-orb" aria-hidden>
                      {group.icon}
                    </span>
                    <div className="fin-group-title-wrap">
                      <div className="fin-group-title-row">
                        <h3>{label || t('finance.household')}</h3>
                        {isSplid && <span className="fin-pill accent">Splid</span>}
                      </div>
                      <div className="fin-group-meta">
                        {incomplete ? (
                          t('finance.splidIncomplete')
                        ) : last ? (
                          <span>
                            {person(last.payer).name} · {last.title} · {money(last.cents)}
                          </span>
                        ) : (
                          t('finance.groupNoEntries')
                        )}
                      </div>
                    </div>
                  </div>
                </header>
                {!incomplete &&
                  (payments.length ? (
                    <div className="fin-payments">
                      {payments.map(({ from, to, cents }, i) => {
                        const content = (
                          <>
                            <Avatar member={person(from)} size={30} ring={false} />
                            <strong>
                              {person(from).name} → {person(to).name}
                            </strong>
                            <b>{money(cents)}</b>
                          </>
                        );
                        return isSplid ? (
                          <div key={i} className="fin-payment">
                            {content}
                          </div>
                        ) : (
                          <button
                            key={i}
                            className="fin-payment"
                            type="button"
                            onClick={() => setEditor({ group, settlement: true, proposal: { from, to, cents } })}
                          >
                            {content}
                            <span aria-hidden>›</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    entries.length > 0 && <strong>{t(transfers.length ? 'finance.filteredSettled' : 'finance.settled')}</strong>
                  ))}
                <div className="fin-group-actions">
                  <button type="button" className="btn fin-btn-sm" onClick={() => setHistoryGroupKey(group.key)}>
                    {t('finance.historyBtn')}
                  </button>
                  {!isSplid && (
                    <button
                      type="button"
                      className="btn primary fin-btn-sm"
                      disabled={!members.length && !participantMembers.length}
                      onClick={() => setEditor({ group, settlement: false })}
                    >
                      {t('finance.addExpenseShort')}
                    </button>
                  )}
                </div>
                <details className="fin-details">
                  <summary>{t('finance.balances')}</summary>
                  <div className="fin-group-actions">
                    {!incomplete && (
                      <span>
                        {money(total)} · {t('finance.expenseCount', { n: expenseCount })}
                      </span>
                    )}
                    {isSplid && !!code && (
                      <button
                        type="button"
                        className={`btn fin-icon-btn ${isSyncing ? 'is-spinning' : ''}`}
                        disabled={syncingGroupId !== null}
                        title={
                          group.stored?.splid?.lastSync
                            ? t('finance.splidLastSync', {
                                time: fmt(new Date(group.stored?.splid?.lastSync), {
                                  day: 'numeric',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                }),
                              })
                            : t('finance.splidRefreshNow')
                        }
                        aria-label={t('finance.splidRefreshNow')}
                        onClick={() => void runSplidSync(typeof code === 'string' ? code : '', group.icon, group.memberIds, group.groupId!)}
                      >
                        <GlyphIcon name="refresh" glyph="↻" />
                      </button>
                    )}

                    {!isSplid && canSettle && (
                      <button
                        type="button"
                        className="btn fin-btn-sm"
                        onClick={() => {
                          haptic('tap');
                          setEditor({ group, settlement: true, proposal: payments[0] });
                        }}
                      >
                        {t('finance.settleNow')}
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn fin-icon-btn"
                      aria-label={t('common.edit')}
                      title={t('common.edit')}
                      disabled={isSyncing}
                      onClick={() => setGroupModal(group)}
                    >
                      <GlyphIcon name="edit" glyph="✎" />
                    </button>
                  </div>

                  <div className="fin-group-body">
                    {incomplete ? (
                      <p className="muted">{t('finance.splidIncomplete')}</p>
                    ) : displayBalances.length > 0 ? (
                      <ul className="fin-group-balance-grid">
                        {displayBalances.map(({ person: ref, cents }) => {
                          const m = person(ref);
                          const tone = cents > 0 ? 'pos' : cents < 0 ? 'neg' : 'zero';
                          return (
                            <li key={ref.id} className="fin-balance-tile">
                              <Avatar member={m} size={34} ring={false} />
                              <div className="fin-balance-mid">
                                <div className="fin-balance-top">
                                  <strong>{m.name}</strong>
                                  <span className={`fin-balance-amt ${tone}`}>
                                    {cents > 0 ? `+${money(cents)}` : cents < 0 ? `−${money(Math.abs(cents))}` : money(0)}
                                  </span>
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="muted small fin-group-empty-note">{t('finance.groupNoEntries')}</p>
                    )}
                  </div>
                </details>
              </section>
            );
          })}
        </div>
      ) : (
        <Empty
          action={
            !filterSet && (
              <button className="btn primary" onClick={() => setGroupModal('new')}>
                {t('finance.createGroupBtn')}
              </button>
            )
          }
          title={filterSet ? t('finance.noGroupsForFilter') : t('finance.emptyExpenses')}
          hint={filterSet ? t('finance.noGroupsForFilterHint') : t('finance.emptyGroupsHint')}
        />
      )}

      {groupModal && (
        <GroupEditorModal
          initial={groupModal === 'new' ? undefined : groupModal}
          members={members}
          busy={syncingGroupId !== null}
          message={syncMessage}
          hasProxy={!!proxy.url.trim()}
          onSyncSplid={async (code, icon, ids) => {
            if (await runSplidSync(code, icon, ids)) setGroupModal(null);
          }}
          onSaveLocal={(draft, previousName) => {
            financeStore.set((cur) => {
              const curGroups = cur.groups ?? [];
              const nextGroups = [...curGroups.filter((g) => g.id !== draft.id), draft];
              // If renaming an existing local group, keep its expenses attached to the new name
              const nextExpenses =
                previousName !== undefined && previousName !== draft.name
                  ? cur.expenses.map((e) =>
                      expenseGroupKey(e) === (draft.groupId ? 'group:' + draft.groupId : 'local:' + previousName)
                        ? { ...e, group: draft.name }
                        : e,
                    )
                  : cur.expenses;
              return { ...cur, groups: nextGroups, expenses: nextExpenses };
            });
            saved();
            setGroupModal(null);
          }}
          onDelete={(grp) => {
            if (grp.stored?.splid) storage.remove('fc.splid.code.' + grp.groupId);
            financeStore.set((cur) => ({
              ...cur,
              groups: (cur.groups ?? []).filter((g) => g.id !== grp.id),
              expenses: cur.expenses.filter((e) => expenseGroupKey(e) !== grp.key),
            }));
            saved();
            setGroupModal(null);
          }}
          onClose={() => {
            setGroupModal(null);
          }}
        />
      )}

      {/* Group Transaction History Dialog */}
      {historyCard && !editor && (
        <GroupHistoryModal
          group={historyCard.group}
          entries={historyCard.entries}
          person={person}
          onEditEntry={(entry) => {
            setEditor({ group: historyCard.group, entry, settlement: Boolean(entry.settlement) });
          }}
          onClose={() => setHistoryGroupKey(null)}
        />
      )}

      {/* Add / Edit Expense or Settlement Dialog (scoped to the chosen group) */}
      {editor && (
        <ExpenseEditor
          entry={editor.entry}
          proposal={editor.proposal}
          settlement={editor.settlement}
          group={editor.group}
          members={members}
          groupEntries={groupCards.find((c) => c.group.key === editor.group.key)?.entries ?? []}
          onSave={(draft) => {
            const entry: Expense = {
              ...draft,
              group: editor.group.name,
              groupId: editor.group.groupId,
            };
            financeStore.set((cur) => ({ ...cur, expenses: [...cur.expenses.filter((item) => item.id !== entry.id), entry] }));
            saved();
            setEditor(null);
          }}
          onClose={() => setEditor(null)}
        />
      )}
    </>
  );
}

function GroupEditorModal({
  initial,
  members,
  busy,
  message,
  hasProxy,
  onSyncSplid,
  onSaveLocal,
  onDelete,
  onClose,
}: {
  initial?: ResolvedExpenseGroup;
  members: readonly Member[];
  busy: boolean;
  message: { kind: 'ok' | 'err'; text: string } | null;
  hasProxy: boolean;
  onSyncSplid: (inviteCode: string, icon: string, memberIds: string[]) => Promise<void>;
  onSaveLocal: (group: ExpenseGroup, previousName?: string) => void;
  onDelete: (group: ResolvedExpenseGroup) => void;
  onClose: () => void;
}) {
  const isNew = !initial;
  const isExistingSplid = Boolean(initial?.stored?.splid);
  const [kind, setKind] = useState<'local' | 'splid'>(isExistingSplid ? 'splid' : 'local');
  const [icon, setIcon] = useState(initial?.icon ?? '🏠');
  const [name, setName] = useState(initial?.name ?? '');
  const [inviteCode, setInviteCode] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>(() => (initial ? [...initial.memberIds] : members.map((m) => m.id)));
  const [askDelete, setAskDelete] = useState(false);

  const toggleMember = (id: string) => setMemberIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const title = t(isNew ? 'finance.createGroupTitle' : 'finance.editGroupTitle');
  const canSave = kind === 'splid' ? (isExistingSplid ? true : inviteCode.trim().length >= 6) : name.trim().length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave || busy) return;
    if (kind === 'splid' && !isExistingSplid) {
      await onSyncSplid(inviteCode, icon, memberIds);
      return;
    }
    const id = initial?.stored?.id ?? uid();
    const groupObj: ExpenseGroup = {
      ...initial?.stored,
      id,
      groupId: initial ? (initial.groupId ?? undefined) : id,
      name: name.trim() || initial?.name || '',
      icon,
      memberIds,
    };
    onSaveLocal(groupObj, initial?.name);
  };

  if (askDelete && initial)
    return (
      <ConfirmDialog
        title={t('finance.deleteGroupTitle')}
        confirmLabel={t('common.delete')}
        onClose={() => setAskDelete(false)}
        onConfirm={() => {
          setAskDelete(false);
          onDelete(initial);
        }}
      >
        <p>{t('finance.deleteGroupConfirm', { name: initial.name || t('finance.household') })}</p>
      </ConfirmDialog>
    );
  return (
    <Modal onClose={onClose} label={title}>
      <form className="modal finance-editor" onSubmit={(e) => void submit(e)}>
        <h2>{title}</h2>

        {isNew && !publicDemo && (
          <ViewTabs<'local' | 'splid'>
            ariaLabel={t('finance.groupTypeLabel')}
            value={kind}
            onChange={setKind}
            options={[
              { id: 'local', label: t('finance.groupTypeLocal') },
              { id: 'splid', label: t('finance.groupTypeSplid') },
            ]}
          />
        )}

        <fieldset>
          <legend>{t('finance.groupIconLabel')}</legend>
          <div className="fin-icon-picker">
            {GROUP_ICONS.map((glyph) => (
              <button
                type="button"
                key={glyph}
                className={`fin-icon-choice ${icon === glyph ? 'on' : ''}`}
                aria-pressed={icon === glyph}
                onClick={() => setIcon(glyph)}
              >
                {glyph}
              </button>
            ))}
          </div>
        </fieldset>

        {kind === 'local' || isExistingSplid ? (
          <div className="finance-fields">
            <label>
              {t('finance.groupNameLabel')}
              <input
                type="text"
                value={name}
                placeholder={t('finance.groupNamePlaceholder')}
                onChange={(e) => setName(e.target.value)}
                required={!isExistingSplid}
              />
            </label>
          </div>
        ) : (
          <div className="fin-splid-connect-box">
            <div className="fin-tl-title-row">
              <span className="muted small">{t('finance.splidModalHint')}</span>
              <span className={`fin-pill ${capabilities.nativeHttp || hasProxy ? 'ok' : 'danger'}`}>
                {t(capabilities.nativeHttp ? 'finance.splidModeNative' : hasProxy ? 'finance.splidModeProxy' : 'finance.splidModeNoProxy')}
              </span>
            </div>
            <input
              type="text"
              value={inviteCode}
              placeholder={t('finance.splidCodePlaceholder')}
              aria-label={t('finance.splidCodeLabel')}
              autoComplete="off"
              spellCheck={false}
              className="fin-splid-code-input"
              onChange={(e) => setInviteCode(e.target.value)}
              required
            />
            {message && (
              <div className={`fin-splid-banner ${message.kind === 'err' ? 'is-err' : 'is-ok'}`} role="status">
                <span>{message.text}</span>
              </div>
            )}
          </div>
        )}

        {members.length > 0 && (
          <fieldset>
            <legend>{t('finance.groupMembersLabel')}</legend>
            <PersonPicker
              mode="multi"
              className="finance-pills"
              label={t('finance.groupMembersLabel')}
              members={members}
              selectedIds={memberIds}
              onToggle={(m) => toggleMember(m.id)}
              allOption={{ label: t('common.all'), onSelectAll: () => setMemberIds([]) }}
            />
          </fieldset>
        )}

        <FormButtons
          onClose={onClose}
          disabled={!canSave || busy}
          extra={
            initial && (
              <button type="button" className="btn danger" onClick={() => setAskDelete(true)}>
                {t('common.delete')}
              </button>
            )
          }
        />
      </form>
    </Modal>
  );
}

function GroupHistoryModal({
  group,
  entries,
  person,
  onEditEntry,
  onClose,
}: {
  group: ResolvedExpenseGroup;
  entries: readonly Expense[];
  person: (ref: FinancePerson) => Member;
  onEditEntry: (entry: Expense) => void;
  onClose: () => void;
}) {
  const close = useModalClose(onClose);
  return (
    <Modal onClose={onClose} label={`${group.name || t('finance.household')} · ${t('finance.historyBtn')}`}>
      <div className="modal finance-history-modal">
        <div className="fin-modal-head">
          <div className="fin-group-ident">
            <span className="fin-group-orb sm" aria-hidden>
              {group.icon}
            </span>
            <div>
              <h2>{group.name || t('finance.household')}</h2>
              <p className="muted fin-section-sub">{t('finance.transactions')}</p>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={close}>
            ✕
          </button>
        </div>

        <div className="fin-modal-scroll">
          {entries.length === 0 ? (
            <p className="muted">{t('finance.groupNoEntries')}</p>
          ) : (
            <ul className="fin-tx-list">
              {entries.map((entry) => (
                <li key={entry.id} className={`fin-tx-row ${entry.settlement ? 'is-settlement' : ''}`}>
                  <div className="fin-tx-date">{compactDate(entry.date)}</div>
                  <div className="fin-tx-main">
                    <div className="fin-tl-title-row">
                      <strong>{entry.title}</strong>
                      {entry.settlement && <span className="fin-pill subtle">{t('finance.paymentShort')}</span>}
                    </div>
                    <div className="fin-tl-meta muted">
                      <span className="finance-person">
                        <Avatar member={person(entry.payer)} size={20} ring={false} /> {person(entry.payer).name}
                      </span>
                      <span>→</span>
                      <AvatarStack members={entry.participants.map(person)} size={20} />
                    </div>
                  </div>
                  <strong className="finance-amount">{money(entry.cents)}</strong>
                  {!group.stored?.splid && (
                    <button type="button" className="btn fin-btn-sm" onClick={() => onEditEntry(entry)}>
                      {t('common.edit')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}

function ExpenseEditor({
  entry,
  settlement,
  group,
  members,
  groupEntries,
  proposal,
  onSave,
  onClose,
}: {
  entry?: Expense;
  settlement: boolean;
  group: ResolvedExpenseGroup;
  members: Member[];
  groupEntries: readonly Expense[];
  proposal?: Transfer;
  onSave: (entry: Expense) => void;
  onClose: () => void;
}) {
  const knownRefs = useMemo(() => {
    const map = new Map<string, FinancePerson>();
    for (const row of entry ? [entry, ...groupEntries] : groupEntries) {
      map.set(row.payer.id, row.payer);
      for (const p of row.participants) map.set(p.id, p);
    }
    return map;
  }, [entry, groupEntries]);

  // Keep historical participants available even after a member was removed.
  const people = useMemo(() => {
    const all = new Map<string, Member>();
    const groupMemberList = group.memberIds.length > 0 ? members.filter((m) => group.memberIds.includes(m.id)) : members;
    for (const member of groupMemberList) all.set(member.id, member);
    if (!entry && !settlement) return [...all.values()];
    for (const p of knownRefs.values()) {
      const matched = p.memberId ? members.find((m) => m.id === p.memberId) : undefined;
      if (matched) all.set(matched.id, matched);
      else if (!all.has(p.id)) all.set(p.id, { id: p.id, name: p.name, avatar: { type: 'initials' }, color: 'var(--accent)' });
    }
    if (all.size === 0) {
      for (const m of members) all.set(m.id, m);
    }
    return [...all.values()];
  }, [group.memberIds, knownRefs, members, entry, settlement]);

  const { deviceMemberId } = useStore();
  const currentPeople = members.filter((m) => !group.memberIds.length || group.memberIds.includes(m.id));
  const defaultPayerId = currentPeople.find((m) => m.id === deviceMemberId)?.id ?? currentPeople[0]?.id ?? '';
  const [snapshot] = useState(() => financeStore.get());
  const [warning, setWarning] = useState(false);
  const [changed, setChanged] = useState(false);
  const [amount, setAmount] = useState(entry ? String(entry.cents / 100) : proposal ? String(proposal.cents / 100) : '');
  const [label, setLabel] = useState(entry?.title ?? (settlement ? t('finance.paymentShort') : ''));
  const [date, setDate] = useState(entry?.date ?? todayDate);
  const [payer, setPayer] = useState(
    entry?.payer.memberId ?? entry?.payer.id ?? proposal?.from.memberId ?? proposal?.from.id ?? defaultPayerId,
  );
  const [splits, setSplits] = useState(
    entry?.participants.map((p) => p.memberId ?? p.id) ??
      (proposal ? [proposal.to.memberId ?? proposal.to.id] : settlement ? [] : currentPeople.map((m) => m.id)),
  );
  const [remove, setRemove] = useState(false);

  const ref = (id: string): FinancePerson | undefined => {
    const member = members.find((item) => item.id === id);
    return member ? { id, memberId: id, name: member.name } : knownRefs.get(id);
  };
  const cents = centsFromInput(amount);
  const title = `${group.icon} ${group.name || t('finance.household')} · ${t(
    entry ? 'common.edit' : settlement ? 'finance.paymentShort' : 'finance.addExpense',
  )}`;
  const valid =
    !!cents &&
    !!date &&
    !!label.trim() &&
    !!payer &&
    splits.length > 0 &&
    (!settlement || (splits.length === 1 && !splits.includes(payer)));

  const preview =
    settlement && valid && cents
      ? paymentPreview(
          groupEntries.filter((e) => e.id !== entry?.id),
          payer,
          splits[0],
          cents,
        )
      : null;
  const balanceText = (n: number) =>
    n === 0 ? t('finance.settled') : t(n < 0 ? 'finance.owes' : 'finance.gets', { amount: money(Math.abs(n)) });
  const save = () => {
    if (snapshot !== financeStore.get()) {
      setChanged(true);
      setWarning(false);
      return;
    }
    if (!valid || !cents) return;
    const source = ref(payer);
    const participants = splits.map(ref).filter((p): p is FinancePerson => !!p);
    if (!source || participants.length !== splits.length) {
      setWarning(false);
      setChanged(true);
      return;
    }
    onSave({ id: entry?.id ?? uid(), group: group.name, title: label.trim(), date, cents, payer: source, participants, settlement });
  };

  if (remove && entry)
    return (
      <ConfirmDialog
        title={t('finance.removeExpense')}
        confirmLabel={t('common.delete')}
        onClose={() => setRemove(false)}
        onConfirm={() => {
          if (snapshot !== financeStore.get()) {
            setChanged(true);
            setRemove(false);
            return;
          }
          financeStore.set((cur) => ({ ...cur, expenses: cur.expenses.filter((item) => item.id !== entry.id) }));
          saved();
          onClose();
        }}
      >
        {entry.title}
      </ConfirmDialog>
    );
  if (warning && cents)
    return (
      <ConfirmDialog
        title={t('finance.checkPayment')}
        confirmLabel={t('finance.record', { amount: money(cents) })}
        onClose={() => setWarning(false)}
        onConfirm={save}
      >
        <strong>
          {ref(payer)?.name} → {ref(splits[0])?.name} · {money(cents)}
        </strong>
        <p>{t('finance.checkHint')}</p>
      </ConfirmDialog>
    );
  return (
    <Modal onClose={onClose} label={title}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (preview?.warn) setWarning(true);
          else save();
        }}
        className="modal finance-editor"
      >
        {changed && (
          <OverlayToast tone="danger" onClose={onClose}>
            {t('finance.changed')}
          </OverlayToast>
        )}
        <h2>{title}</h2>
        <div className="finance-fields">
          <label>
            {t('finance.description')}
            <input value={label} onChange={(event) => setLabel(event.target.value)} required />
          </label>
          <label>
            {t('finance.amount')}
            <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required />
          </label>
          <label>
            {t('finance.date')}
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
          </label>
        </div>
        <fieldset>
          <legend>{t('finance.paidBy')}</legend>
          <PersonPicker
            mode="single"
            className="finance-pills"
            label={t('finance.paidBy')}
            members={people}
            value={payer}
            onChange={(id) => id && setPayer(id)}
          />
        </fieldset>
        <fieldset>
          <legend>{t(settlement ? 'finance.recipient' : 'finance.split')}</legend>
          {settlement ? (
            <PersonPicker
              className="finance-pills"
              label={t('finance.recipient')}
              mode="single"
              members={people}
              value={splits[0] ?? null}
              onChange={(id) => id && setSplits([id])}
            />
          ) : (
            <PersonPicker
              className="finance-pills"
              mode="multi"
              label={t('finance.split')}
              members={people}
              selectedIds={splits}
              onToggle={({ id }) => setSplits((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))}
            />
          )}
        </fieldset>
        {valid && cents && (
          <div className="fin-preview" aria-live="polite">
            {preview ? (
              <>
                <strong>
                  {ref(payer)?.name} → {ref(splits[0])?.name} · {money(cents)}
                </strong>
                <span>
                  {ref(payer)?.name} · {balanceText(preview.from)}
                </span>
                <strong>{t('finance.remaining')}</strong>
                <span>
                  {ref(payer)?.name} · {balanceText(preview.afterFrom)}
                </span>
                <span>
                  {ref(splits[0])?.name} · {balanceText(preview.afterTo)}
                </span>
                <small>{t('finance.recordOnly')}</small>
              </>
            ) : (
              splits.map((id, i) => (
                <span key={id}>
                  {ref(id)?.name} · {money(splitCents(cents, splits.length, i))}
                </span>
              ))
            )}
          </div>
        )}
        <FormButtons
          onClose={onClose}
          disabled={!valid || changed}
          submitLabel={preview && cents ? t('finance.record', { amount: money(cents) }) : undefined}
          extra={
            entry && (
              <button type="button" className="btn danger" onClick={() => setRemove(true)}>
                {t('common.delete')}
              </button>
            )
          }
        />
      </form>
    </Modal>
  );
}

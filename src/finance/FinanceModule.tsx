import { useEffect, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Avatar, AvatarStack } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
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
  expenseBalances,
  expenseGroupKey,
  financeStore,
  nextAllowanceForPlan,
  openChoreBonusByMember,
  payAllChoresForMember,
  resolvedExpenseGroups,
  setAllowancePaid,
  setChoreLogPaid,
  undoPayChores,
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
import { proxyOf } from '../lib/events';
import { formatSplidCode, SplidSyncError, syncSplidGroup, type SplidErrorCode } from '../lib/splid';
import { onFinanceTabRequest } from '../lib/financeNav';
import { haptic } from '../lib/haptics';
import { uid } from '../lib/id';
import { parseYmd } from '../lib/localEvents';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import { softly } from '../lib/transition';
import { useMiniApps } from '../modules/miniAppsStore';
import { isNative } from '../native/launcher';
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

export function FinanceModule() {
  const { settings } = useFinanceSettings();
  const visibleTabs = useMemo(() => visibleFinanceFeatures(settings), [settings]);
  const [tab, setTab] = useState<FinanceFeatureId>(() => defaultFinanceFeature(settings));
  const activeTab: FinanceFeatureId = visibleTabs.includes(tab) ? tab : visibleTabs[0];

  const { plans, paid, choreLogs } = usePersisted(financeStore);
  const { members, memberById } = useStore();
  const miniApps = useMiniApps();
  const today = useToday();

  // Multi-select person filter (empty = "Alle", default)
  const [filterMemberIds, setFilterMemberIds] = useState<string[]>([]);

  // Toolbar-triggered modal states controlled cleanly without effect ticks
  const [groupModal, setGroupModal] = useState<ResolvedExpenseGroup | 'new' | null>(null);
  const [allowanceHistoryOpen, setAllowanceHistoryOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<AllowancePlan | 'new' | null>(null);
  const [bookChoreFor, setBookChoreFor] = useState<string | '' | null>(null);

  const scopedIds = miniApps.builtInMembers?.finance;
  const scopedMembers = useMemo(() => {
    if (!scopedIds || scopedIds.length === 0) return members;
    const set = new Set(scopedIds);
    const filtered = members.filter((m) => set.has(m.id));
    return filtered.length ? filtered : members;
  }, [members, scopedIds]);

  useEffect(
    () =>
      onFinanceTabRequest((req) => {
        const mapped: FinanceFeatureId = req === 'chores' ? 'allowance' : req;
        setTab(mapped);
      }),
    [],
  );

  const openAllowanceCount = useMemo(
    () =>
      plans.reduce((count, plan) => {
        if (!memberById.has(plan.memberId)) return count;
        const { current } = nextAllowanceForPlan(plan, today, paid);
        return count + (current.paidOn ? 0 : 1);
      }, 0),
    [plans, today, paid, memberById],
  );

  const openChoreCents = useMemo(
    () => choreLogs.reduce((sum, log) => sum + (!log.paidOn && memberById.has(log.memberId) ? log.cents : 0), 0),
    [choreLogs, memberById],
  );

  const canAddPlan = useMemo(
    () => scopedMembers.some((member) => !plans.some((plan) => plan.memberId === member.id)),
    [scopedMembers, plans],
  );

  // Person filter list: all family members on Expenses, scoped allowance members on Allowance
  const filterPool = activeTab === 'allowance' ? scopedMembers : members;
  const effectiveFilterIds = useMemo(() => {
    const validIds = new Set(filterPool.map((m) => m.id));
    return filterMemberIds.filter((id) => validIds.has(id));
  }, [filterMemberIds, filterPool]);

  const toggleFilterMember = (id: string) => {
    haptic('tap');
    setFilterMemberIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  return (
    <div className="finance-module">
      {/* Top Toolbar: Tabs + Contextual Primary Actions */}
      <div className="finance-header">
        {visibleTabs.length > 1 && (
          <div className="segmented finance-tabs" role="tablist" aria-label={t('titles.finance')}>
            {visibleTabs.map((id) => (
              <button
                type="button"
                role="tab"
                className={activeTab === id ? 'active' : ''}
                aria-selected={activeTab === id}
                key={id}
                onClick={() => softly(() => setTab(id))}
              >
                <span>{t(`finance.${id}`)}</span>
                {id === 'allowance' && openAllowanceCount > 0 && <span className="fin-tab-pill">{openAllowanceCount}</span>}
                {id === 'allowance' && openAllowanceCount === 0 && openChoreCents > 0 && (
                  <span className="fin-tab-pill ok">+{money(openChoreCents)}</span>
                )}
              </button>
            ))}
          </div>
        )}

        <div className="finance-header-actions">
          {activeTab === 'expenses' ? (
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                haptic('tap');
                setGroupModal('new');
              }}
            >
              {t('finance.createGroupBtn')}
            </button>
          ) : (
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
              {canAddPlan && (
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    haptic('tap');
                    setEditingPlan('new');
                  }}
                >
                  {t('finance.addPlanShort')}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Person Filter Bar (default: Alle; multi-select marks persons to filter groups / allowances) */}
      {filterPool.length > 1 && (
        <div className="fin-person-filter" role="group" aria-label={t('finance.filterByPerson')}>
          <button
            type="button"
            className={`chip all ${effectiveFilterIds.length === 0 ? 'on' : 'off'}`}
            aria-pressed={effectiveFilterIds.length === 0}
            onClick={() => {
              haptic('tap');
              setFilterMemberIds([]);
            }}
          >
            {t('common.all')}
          </button>
          {filterPool.map((person) => {
            const on = effectiveFilterIds.includes(person.id);
            return (
              <button
                type="button"
                key={person.id}
                className={`chip ${on ? 'on' : 'off'}`}
                style={
                  on ? { borderColor: person.color, background: `color-mix(in srgb, ${person.color} 22%, var(--surface))` } : undefined
                }
                aria-pressed={on}
                onClick={() => toggleFilterMember(person.id)}
              >
                <Avatar member={person} size={24} ring={false} />
                <span>{person.name}</span>
              </button>
            );
          })}
        </div>
      )}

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

function MemberPills({
  members,
  checked,
  onPick,
}: {
  members: readonly Member[];
  checked: readonly string[];
  onPick: (id: string) => void;
}) {
  return (
    <div className="finance-pills">
      {members.map((person) => {
        const on = checked.includes(person.id);
        return (
          <button
            type="button"
            key={person.id}
            className={`chip ${on ? 'on' : 'off'}`}
            style={on ? { borderColor: person.color, background: `color-mix(in srgb, ${person.color} 22%, var(--surface))` } : undefined}
            aria-pressed={on}
            onClick={() => onPick(person.id)}
          >
            <Avatar member={person} size={24} ring={false} /> {person.name}
          </button>
        );
      })}
    </div>
  );
}

function FormButtons({ onClose, disabled, extra }: { onClose: () => void; disabled: boolean; extra?: ReactNode }) {
  const close = useModalClose(onClose);
  return (
    <div className="modal-actions finance-form-actions">
      {extra}
      <button type="button" className="btn" onClick={close}>
        {t('common.cancel')}
      </button>
      <button type="submit" className="btn primary" disabled={disabled}>
        {t('common.save')}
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
  const [undo, setUndo] = useState<{ due?: AllowanceDue; choreLogIds: string[] } | null>(null);

  const filterSet = useMemo(() => (filterMemberIds.length > 0 ? new Set(filterMemberIds) : null), [filterMemberIds]);
  const bonusByMember = useMemo(() => openChoreBonusByMember(choreLogs), [choreLogs]);

  const items = useMemo(
    () =>
      plans
        .filter((plan) => !filterSet || filterSet.has(plan.memberId))
        .flatMap((plan) => {
          const member = memberById.get(plan.memberId);
          if (!member) return [];
          const info = nextAllowanceForPlan(plan, today, paid);
          return [{ plan, member, ...info, bonus: bonusByMember.get(plan.memberId) }];
        })
        .sort((a, b) => a.daysUntilNext - b.daysUntilNext),
    [plans, filterSet, today, paid, memberById, bonusByMember],
  );

  const soonest = items[0] ?? null;

  const openChoreLogs = useMemo(
    () => choreLogs.filter((log) => !log.paidOn && memberById.has(log.memberId) && (!filterSet || filterSet.has(log.memberId))),
    [choreLogs, memberById, filterSet],
  );

  const togglePaid = (due: AllowanceDue, withBonus = false) => {
    const nextPaid = !due.paidOn;
    setAllowancePaid(due, nextPaid);
    const paidChoreIds = nextPaid && withBonus ? payAllChoresForMember(due.memberId) : [];
    setUndo(nextPaid ? { due, choreLogIds: paidChoreIds } : null);
    saved();
  };

  return (
    <>
      {items.length > 0 ? (
        <>
          {/* Central Focus: Next Due Allowance Spotlight */}
          {soonest && (
            <section
              className={`fin-allowance-hero ${!soonest.current.paidOn && soonest.daysUntilNext < 0 ? 'is-overdue' : ''}`}
              style={{ '--member-color': soonest.member.color } as CSSProperties}
            >
              <div className="fin-hero-left">
                <Avatar member={soonest.member} size={54} />
                <div className="fin-hero-copy">
                  <span className="fin-kpi-label">{t('finance.nextPayout')}</span>
                  <div className="fin-hero-when">
                    <strong>
                      {soonest.daysUntilNext < 0
                        ? t('finance.overdueBy', { n: Math.abs(soonest.daysUntilNext) })
                        : relativeDaysLabel(soonest.daysUntilNext)}
                    </strong>
                    <span className="muted">· {compactDate(soonest.next.date)}</span>
                  </div>
                  <div className="fin-hero-who">
                    <span>{soonest.member.name}</span>
                    <span className="fin-pill subtle">{t(`finance.${soonest.plan.frequency}`)}</span>
                    {soonest.bonus && soonest.bonus.cents > 0 && (
                      <span className="fin-pill ok">
                        +{money(soonest.bonus.cents)} {t('finance.choresShort')}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="fin-hero-right">
                <div className="fin-hero-amount">
                  <strong>{money(soonest.next.cents + (soonest.bonus?.cents ?? 0))}</strong>
                  {soonest.bonus && soonest.bonus.cents > 0 && (
                    <span className="muted small">
                      {money(soonest.next.cents)} + {money(soonest.bonus.cents)}
                    </span>
                  )}
                </div>
                {!soonest.current.paidOn && (
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => togglePaid(soonest.current, Boolean(soonest.bonus && soonest.bonus.cents > 0))}
                  >
                    {soonest.bonus && soonest.bonus.cents > 0
                      ? t('finance.markPaidWithBonus', { amount: money(soonest.current.cents + soonest.bonus.cents) })
                      : t('finance.markPaidShort')}
                  </button>
                )}
              </div>
            </section>
          )}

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
                  style={{ '--member-color': member.color } as CSSProperties}
                >
                  <div className="finance-card-head">
                    <Avatar member={member} size={46} />
                    <div className="fin-plan-ident">
                      <strong>{member.name}</strong>
                      <div className="fin-plan-tags">
                        <span className="fin-pill subtle">{t(`finance.${plan.frequency}`)}</span>
                        {bonus && bonus.cents > 0 && (
                          <span className="fin-pill ok">
                            +{money(bonus.cents)} {t('finance.choresShort')}
                          </span>
                        )}
                      </div>
                    </div>
                    <strong className="finance-amount fin-amount-lg">{money(current.cents)}</strong>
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
        <Empty
          title={filterSet ? t('finance.noAllowanceForFilter') : t('finance.emptyAllowance')}
          hint={filterSet ? t('finance.noAllowanceForFilterHint') : t('finance.emptyAllowanceHint')}
        />
      )}

      {/* Compact Secondary Sidekick: Sporadic Chores & Open Bonuses */}
      {(openChoreLogs.length > 0 || chores.length > 0) && (
        <section className="fin-chores-sidekick">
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
                        saved();
                      } else if (scopedMembers.length === 1) {
                        completeChore(chore, scopedMembers[0].id);
                        saved();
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
              {openChoreLogs.slice(0, 8).map((log) => {
                const member = memberById.get(log.memberId);
                if (!member) return null;
                return (
                  <li key={log.id} className="fin-tx-row">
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
                          setChoreLogPaid(log.id, true);
                          setUndo({ choreLogIds: [log.id] });
                          saved();
                        }}
                      >
                        {t('finance.markPaidShort')}
                      </button>
                      <button
                        type="button"
                        className="btn fin-icon-btn danger-ghost"
                        aria-label={t('common.delete')}
                        onClick={() => {
                          financeStore.set((cur) => ({ ...cur, choreLogs: cur.choreLogs.filter((x) => x.id !== log.id) }));
                          saved();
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

      {undo && (
        <OverlayToast
          tone="ok"
          action={
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (undo.due) setAllowancePaid(undo.due, false);
                if (undo.choreLogIds.length) undoPayChores(undo.choreLogIds);
                setUndo(null);
              }}
            >
              {t('finance.undo')}
            </button>
          }
        >
          {t(
            undo.due && undo.choreLogIds.length
              ? 'finance.payoutWithBonusRecorded'
              : undo.due
                ? 'finance.payoutRecorded'
                : 'finance.bonusPaidRecorded',
          )}
        </OverlayToast>
      )}

      {/* Allowance Timeline & Chore History Dialog */}
      {historyOpen && (
        <AllowanceHistoryModal
          filterMemberIds={filterMemberIds}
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
              : [memberById.get(editingPlan.memberId)].filter((m): m is Member => !!m)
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
  const filterSet = useMemo(() => (filterMemberIds.length > 0 ? new Set(filterMemberIds) : null), [filterMemberIds]);

  const timeline = useMemo(
    () =>
      allowanceTimeline(data, today, { pastPeriods: 4, futurePeriods: 4 }).filter(
        (item) => memberById.has(item.memberId) && (!filterSet || filterSet.has(item.memberId)),
      ),
    [data, today, memberById, filterSet],
  );

  const paidChores = useMemo(
    () => data.choreLogs.filter((log) => memberById.has(log.memberId) && (!filterSet || filterSet.has(log.memberId))).slice(0, 15),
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
  const valid = Boolean(memberId && title.trim() && cents && date);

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
          <MemberPills members={members} checked={memberId ? [memberId] : []} onPick={setMemberId} />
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
  return (
    <Modal onClose={onClose} label={title}>
      <form className="modal finance-editor" onSubmit={submit}>
        <h2>{title}</h2>
        <fieldset>
          <legend>{t('finance.recipient')}</legend>
          <MemberPills members={members} checked={[memberId]} onPick={setMemberId} />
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
      {remove && (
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
      )}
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
      {remove && chore && (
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
      )}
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
  const { expenses } = data;

  const [editor, setEditor] = useState<{
    group: ResolvedExpenseGroup;
    entry?: Expense;
    settlement: boolean;
  } | null>(null);
  const [historyGroupKey, setHistoryGroupKey] = useState<string | null>(null);
  const [syncingGroupId, setSyncingGroupId] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const proxy = useMemo(() => proxyOf(config.settings), [config.settings]);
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
      const prefix = `splid:${result.link.groupId}:`;
      // Auto-collect matched family member IDs from synced expenses if none explicitly provided
      const matchedIds = new Set<string>(customMemberIds ?? []);
      if (matchedIds.size === 0) {
        for (const exp of result.expenses) {
          if (exp.payer.memberId) matchedIds.add(exp.payer.memberId);
          for (const p of exp.participants) if (p.memberId) matchedIds.add(p.memberId);
        }
      }
      financeStore.set((cur) => {
        const curGroups = cur.groups ?? [];
        const prev = curGroups.find((g) => g.splidGroupId === result.link.groupId);
        const mergedGroup: ExpenseGroup = {
          id: prev?.id ?? 'splid:' + result.link.groupId,
          name: prev?.name || result.link.groupName,
          icon: icon || prev?.icon || '💶',
          memberIds:
            customMemberIds && customMemberIds.length > 0 ? customMemberIds : prev?.memberIds.length ? prev.memberIds : [...matchedIds],
          splidGroupId: result.link.groupId,
          splidInviteCode: result.link.inviteCode,
          lastSync: result.link.lastSync,
        };
        return {
          ...cur,
          expenses: [...cur.expenses.filter((item) => !item.id.startsWith(prefix)), ...result.expenses],
          splidGroups: [...cur.splidGroups.filter((g) => g.groupId !== result.link.groupId), result.link],
          groups: [...curGroups.filter((g) => g.splidGroupId !== result.link.groupId && g.id !== mergedGroup.id), mergedGroup],
        };
      });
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
    const all = resolvedExpenseGroups(data).sort(
      (a, b) => (a.name || t('finance.household')).localeCompare(b.name || t('finance.household'), locale()) || a.key.localeCompare(b.key),
    );

    return all.map((grp) => {
      const entries = expenses.filter((entry) => expenseGroupKey(entry) === grp.key).sort((a, b) => b.date.localeCompare(a.date));

      const rawBalances = expenseBalances(entries);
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
      const maxAbsBalance = Math.max(1, ...allBalances.map((b) => Math.abs(b.cents)));

      return {
        group: grp,
        entries,
        allBalances,
        participantMembers,
        participantMemberIds,
        total,
        expenseCount,
        maxAbsBalance,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, expenses, memberById]);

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
        <div className={`fin-splid-banner ${syncMessage.kind === 'err' ? 'is-err' : 'is-ok'}`} role="status">
          <span>{syncMessage.text}</span>
          <button type="button" className="btn fin-btn-sm" onClick={() => setSyncMessage(null)}>
            ×
          </button>
        </div>
      )}

      {visibleCards.length > 0 ? (
        <div className="fin-groups-stack">
          {visibleCards.map(({ group, allBalances, participantMembers, total, expenseCount, maxAbsBalance }) => {
            const displayBalances = filterSet
              ? allBalances.filter((b) => b.person.memberId && filterSet.has(b.person.memberId))
              : allBalances;
            const isSplid = Boolean(group.splidId && group.inviteCode);
            const isSyncing = Boolean(group.splidId && syncingGroupId === group.splidId);
            const canSettle = participantMembers.length >= 2 || members.length >= 2;

            return (
              <section key={group.key} className="fin-group-card">
                <header className="fin-group-head">
                  <div className="fin-group-ident">
                    <span className="fin-group-orb" aria-hidden>
                      {group.icon}
                    </span>
                    <div className="fin-group-title-wrap">
                      <div className="fin-group-title-row">
                        <h3>{group.name || t('finance.household')}</h3>
                        {isSplid && <span className="fin-pill accent">Splid · {formatSplidCode(group.inviteCode!)}</span>}
                      </div>
                      <div className="fin-group-meta">
                        {participantMembers.length > 0 && <AvatarStack members={participantMembers} size={24} />}
                        <span className="fin-group-total">{money(total)}</span>
                        <span className="muted small">· {t('finance.expenseCount', { n: expenseCount })}</span>
                      </div>
                    </div>
                  </div>

                  {/* In-Group Actions */}
                  <div className="fin-group-actions">
                    {isSplid && (
                      <button
                        type="button"
                        className={`btn fin-icon-btn ${isSyncing ? 'is-spinning' : ''}`}
                        disabled={syncingGroupId !== null}
                        title={
                          group.lastSync
                            ? t('finance.splidLastSync', {
                                time: fmt(new Date(group.lastSync), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
                              })
                            : t('finance.splidRefreshNow')
                        }
                        aria-label={t('finance.splidRefreshNow')}
                        onClick={() => void runSplidSync(group.inviteCode!, group.icon, group.memberIds, group.splidId!)}
                      >
                        <GlyphIcon name="refresh" glyph="↻" />
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn fin-btn-sm"
                      onClick={() => {
                        haptic('tap');
                        setHistoryGroupKey(group.key);
                      }}
                    >
                      {t('finance.historyBtn')}
                    </button>

                    {canSettle && (
                      <button
                        type="button"
                        className="btn fin-btn-sm"
                        onClick={() => {
                          haptic('tap');
                          setEditor({ group, settlement: true });
                        }}
                      >
                        {t('finance.paymentShort')}
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn primary fin-btn-sm"
                      disabled={!members.length && participantMembers.length === 0}
                      onClick={() => {
                        haptic('tap');
                        setEditor({ group, settlement: false });
                      }}
                    >
                      {t('finance.addExpenseShort')}
                    </button>

                    <button
                      type="button"
                      className="btn fin-icon-btn"
                      aria-label={t('common.edit')}
                      title={t('common.edit')}
                      onClick={() => setGroupModal(group)}
                    >
                      <GlyphIcon name="edit" glyph="✎" />
                    </button>
                  </div>
                </header>

                {/* Group Balances (Bilanz im Fokus) */}
                <div className="fin-group-body">
                  {displayBalances.length > 0 ? (
                    <ul className="fin-group-balance-grid">
                      {displayBalances.map(({ person: ref, cents }) => {
                        const m = person(ref);
                        const tone = cents > 0 ? 'pos' : cents < 0 ? 'neg' : 'zero';
                        const pct = cents === 0 ? 0 : Math.max(8, Math.round((Math.abs(cents) / maxAbsBalance) * 100));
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
                              <div className="fin-progress-track thin" aria-hidden>
                                <div className={`fin-progress-fill ${tone}`} style={{ width: `${pct}%` }} />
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
              </section>
            );
          })}
        </div>
      ) : (
        <Empty
          title={filterSet ? t('finance.noGroupsForFilter') : t('finance.emptyExpenses')}
          hint={filterSet ? t('finance.noGroupsForFilterHint') : t('finance.emptyGroupsHint')}
        />
      )}

      {/* Create / Edit Group Dialog (Local vs. Splid + Icon + Participants) */}
      {groupModal && (
        <GroupEditorModal
          initial={groupModal === 'new' ? undefined : groupModal}
          members={members}
          busy={syncingGroupId !== null}
          message={syncMessage}
          hasProxy={!!proxy.url.trim()}
          onSyncSplid={async (code, icon, memberIds) => {
            const ok = await runSplidSync(code, icon, memberIds);
            if (ok) {
              setGroupModal(null);
              setSyncMessage(null);
            }
          }}
          onSaveLocal={(draft, previousName) => {
            financeStore.set((cur) => {
              const curGroups = cur.groups ?? [];
              const nextGroups = [...curGroups.filter((g) => g.id !== draft.id), draft];
              // If renaming an existing local group, keep its expenses attached to the new name
              const nextExpenses =
                previousName !== undefined && previousName !== draft.name
                  ? cur.expenses.map((e) =>
                      !e.splidGroupId && !e.id.startsWith('splid:') && e.group === previousName ? { ...e, group: draft.name } : e,
                    )
                  : cur.expenses;
              return { ...cur, groups: nextGroups, expenses: nextExpenses };
            });
            saved();
            setGroupModal(null);
          }}
          onDelete={(grp) => {
            financeStore.set((cur) => ({
              ...cur,
              groups: (cur.groups ?? []).filter((g) => g.id !== grp.id && (grp.splidId ? g.splidGroupId !== grp.splidId : true)),
              splidGroups: grp.splidId ? cur.splidGroups.filter((l) => l.groupId !== grp.splidId) : cur.splidGroups,
              expenses: cur.expenses.filter((e) => expenseGroupKey(e) !== grp.key),
            }));
            saved();
            setGroupModal(null);
          }}
          onClose={() => {
            setGroupModal(null);
            setSyncMessage(null);
          }}
        />
      )}

      {/* Group Transaction History Dialog */}
      {historyCard && (
        <GroupHistoryModal
          group={historyCard.group}
          entries={historyCard.entries}
          person={person}
          onEditEntry={(entry) => {
            setHistoryGroupKey(null);
            setEditor({ group: historyCard.group, entry, settlement: Boolean(entry.settlement) });
          }}
          onClose={() => setHistoryGroupKey(null)}
        />
      )}

      {/* Add / Edit Expense or Settlement Dialog (scoped to the chosen group) */}
      {editor && (
        <ExpenseEditor
          entry={editor.entry}
          settlement={editor.settlement}
          group={editor.group}
          members={members}
          groupEntries={groupCards.find((c) => c.group.key === editor.group.key)?.entries ?? []}
          onSave={(draft) => {
            const entry: Expense = {
              ...draft,
              group: editor.group.name,
              splidGroupId: editor.group.splidId ?? null,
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
  const isExistingSplid = Boolean(initial?.splidId);
  const [kind, setKind] = useState<'local' | 'splid'>(isExistingSplid ? 'splid' : 'local');
  const [icon, setIcon] = useState(initial?.icon ?? '🏠');
  const [name, setName] = useState(initial?.name ?? '');
  const [inviteCode, setInviteCode] = useState(initial?.inviteCode ?? '');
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
    const groupObj: ExpenseGroup = {
      id: initial?.stored?.id ?? (initial?.splidId ? 'splid:' + initial.splidId : uid()),
      name: name.trim() || initial?.name || '',
      icon,
      memberIds,
      ...(initial?.splidId ? { splidGroupId: initial.splidId } : {}),
      ...(initial?.inviteCode ? { splidInviteCode: initial.inviteCode } : {}),
      ...(initial?.lastSync ? { lastSync: initial.lastSync } : {}),
    };
    onSaveLocal(groupObj, initial?.name);
  };

  return (
    <Modal onClose={onClose} label={title}>
      <form className="modal finance-editor" onSubmit={(e) => void submit(e)}>
        <h2>{title}</h2>

        {isNew && (
          <div className="segmented" role="tablist" aria-label={t('finance.groupTypeLabel')}>
            <button
              type="button"
              role="tab"
              aria-selected={kind === 'local'}
              className={kind === 'local' ? 'active' : ''}
              onClick={() => setKind('local')}
            >
              {t('finance.groupTypeLocal')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kind === 'splid'}
              className={kind === 'splid' ? 'active' : ''}
              onClick={() => setKind('splid')}
            >
              {t('finance.groupTypeSplid')}
            </button>
          </div>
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
              <span className={`fin-pill ${isNative || hasProxy ? 'ok' : 'danger'}`}>
                {t(isNative ? 'finance.splidModeNative' : hasProxy ? 'finance.splidModeProxy' : 'finance.splidModeNoProxy')}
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
            <MemberPills members={members} checked={memberIds} onPick={toggleMember} />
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

      {askDelete && initial && (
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
      )}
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
                  <button type="button" className="btn fin-btn-sm" onClick={() => onEditEntry(entry)}>
                    {t('common.edit')}
                  </button>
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
  onSave,
  onClose,
}: {
  entry?: Expense;
  settlement: boolean;
  group: ResolvedExpenseGroup;
  members: Member[];
  groupEntries: readonly Expense[];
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

  // Prioritize this group's configured members (plus any external Splid participants in this group)
  const people = useMemo(() => {
    const all = new Map<string, Member>();
    const groupMemberList = group.memberIds.length > 0 ? members.filter((m) => group.memberIds.includes(m.id)) : members;
    for (const member of groupMemberList) all.set(member.id, member);
    for (const p of knownRefs.values()) {
      const matched = p.memberId ? members.find((m) => m.id === p.memberId) : undefined;
      if (matched) all.set(matched.id, matched);
      else if (!all.has(p.id)) all.set(p.id, { id: p.id, name: p.name, avatar: { type: 'initials' }, color: 'var(--accent)' });
    }
    if (all.size === 0) {
      for (const m of members) all.set(m.id, m);
    }
    return [...all.values()];
  }, [group.memberIds, knownRefs, members]);

  const [amount, setAmount] = useState(entry ? String(entry.cents / 100) : '');
  const [label, setLabel] = useState(entry?.title ?? (settlement ? t('finance.paymentShort') : ''));
  const [date, setDate] = useState(entry?.date ?? todayDate);
  const [payer, setPayer] = useState(entry?.payer.memberId ?? entry?.payer.id ?? people[0]?.id ?? '');
  const [splits, setSplits] = useState(
    entry?.participants.map((p) => p.memberId ?? p.id) ?? (settlement ? [] : people.map((member) => member.id)),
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

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid || !cents) return;
    const source = ref(payer);
    const participants = splits.map(ref).filter((p): p is FinancePerson => !!p);
    if (!source || participants.length !== splits.length) return;
    onSave({ id: entry?.id ?? uid(), group: group.name, title: label.trim(), date, cents, payer: source, participants, settlement });
  };

  return (
    <Modal onClose={onClose} label={title}>
      <form onSubmit={submit} className="modal finance-editor">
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
          <MemberPills members={people} checked={[payer]} onPick={setPayer} />
        </fieldset>
        <fieldset>
          <legend>{t(settlement ? 'finance.recipient' : 'finance.split')}</legend>
          <MemberPills
            members={people}
            checked={splits}
            onPick={(id) => setSplits((cur) => (settlement ? [id] : cur.includes(id) ? cur.filter((item) => item !== id) : [...cur, id]))}
          />
        </fieldset>
        <FormButtons
          onClose={onClose}
          disabled={!valid}
          extra={
            entry && (
              <button type="button" className="btn danger" onClick={() => setRemove(true)}>
                {t('common.delete')}
              </button>
            )
          }
        />
      </form>
      {remove && entry && (
        <ConfirmDialog
          title={t('finance.removeExpense')}
          confirmLabel={t('common.delete')}
          onClose={() => setRemove(false)}
          onConfirm={() => {
            financeStore.set((cur) => ({ ...cur, expenses: cur.expenses.filter((item) => item.id !== entry.id) }));
            saved();
            onClose();
          }}
        >
          {entry.title}
        </ConfirmDialog>
      )}
    </Modal>
  );
}

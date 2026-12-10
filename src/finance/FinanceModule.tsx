import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Avatar, AvatarStack } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import { locale, t } from '../i18n';
import { useToday } from '../lib/clock';
import { dayKey, fmt } from '../lib/dates';
import {
  allowanceTimeline,
  centsFromInput,
  completeChore,
  expenseBalances,
  expenseGroupKey,
  expenseGroups,
  financeSettingsStore,
  financeStore,
  nextAllowanceForPlan,
  openChoreBonusByMember,
  paidThisMonthCents,
  payAllChoresForMember,
  setAllowancePaid,
  setChoreLogPaid,
  suggestedSettlements,
  undoPayChores,
  type AllowanceDue,
  type AllowanceFrequency,
  type AllowancePlan,
  type ChoreTask,
  type Expense,
  type FinancePerson,
  type SplidGroupLink,
} from '../lib/finance';
import { proxyOf } from '../lib/events';
import { formatSplidCode, SplidSyncError, syncSplidGroup, type SplidErrorCode } from '../lib/splid';
import { onFinanceTabRequest, type FinanceTab } from '../lib/financeNav';
import { haptic } from '../lib/haptics';
import { uid } from '../lib/id';
import { parseYmd } from '../lib/localEvents';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import { softly } from '../lib/transition';
import { useMiniApps } from '../modules/miniAppsStore';
import { isNative, launchApp } from '../native/launcher';
import { useStore } from '../store';
import type { Member } from '../types';
import { ExpenseImport } from './ExpenseImport';
import './finance.css';

const TABS: readonly FinanceTab[] = ['expenses', 'allowance', 'chores'];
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
  const [tab, setTab] = useState<FinanceTab>(() => financeSettingsStore.get().defaultTab);
  const { plans, paid, choreLogs } = usePersisted(financeStore);
  const { members, memberById } = useStore();
  const miniApps = useMiniApps();
  const today = useToday();

  const scopedIds = miniApps.builtInMembers?.finance;
  const scopedMembers = useMemo(() => {
    if (!scopedIds || scopedIds.length === 0) return members;
    const set = new Set(scopedIds);
    const filtered = members.filter((m) => set.has(m.id));
    return filtered.length ? filtered : members;
  }, [members, scopedIds]);

  useEffect(() => onFinanceTabRequest(setTab), []);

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

  return (
    <div className="finance-module">
      <div className="finance-header">
        <div className="segmented finance-tabs" role="group" aria-label={t('titles.finance')}>
          {TABS.map((id) => (
            <button
              type="button"
              className={tab === id ? 'active' : ''}
              aria-pressed={tab === id}
              key={id}
              onClick={() => softly(() => setTab(id))}
            >
              <span>{t(`finance.${id}`)}</span>
              {id === 'allowance' && openAllowanceCount > 0 && <span className="fin-tab-pill">{openAllowanceCount}</span>}
              {id === 'chores' && openChoreCents > 0 && <span className="fin-tab-pill ok">{money(openChoreCents)}</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="finance-scroll">
        {tab === 'allowance' && <Allowances scopedMembers={scopedMembers} onOpenChores={() => softly(() => setTab('chores'))} />}
        {tab === 'chores' && <Chores scopedMembers={scopedMembers} />}
        {tab === 'expenses' && <Expenses />}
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
      {members.map((person) => (
        <button
          type="button"
          key={person.id}
          className={`chip ${checked.includes(person.id) ? 'on' : ''}`}
          aria-pressed={checked.includes(person.id)}
          onClick={() => onPick(person.id)}
        >
          <Avatar member={person} size={26} ring={false} /> {person.name}
        </button>
      ))}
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

/* ─────────────────────────── ALLOWANCE + TIMELINE ─────────────────────────── */

function Allowances({ scopedMembers, onOpenChores }: { scopedMembers: readonly Member[]; onOpenChores: () => void }) {
  const { memberById } = useStore();
  const data = usePersisted(financeStore);
  const { plans, paid, choreLogs } = data;
  const today = useToday();
  const [editing, setEditing] = useState<AllowancePlan | 'new' | null>(null);
  const [undo, setUndo] = useState<{ due: AllowanceDue; choreLogIds: string[] } | null>(null);
  const [timelineMember, setTimelineMember] = useState<string>('');

  const bonusByMember = useMemo(() => openChoreBonusByMember(choreLogs), [choreLogs]);

  const items = useMemo(
    () =>
      plans.flatMap((plan) => {
        const member = memberById.get(plan.memberId);
        if (!member) return [];
        const info = nextAllowanceForPlan(plan, today, paid);
        return [{ plan, member, ...info, bonus: bonusByMember.get(plan.memberId) }];
      }),
    [plans, today, paid, memberById, bonusByMember],
  );

  const soonest = useMemo(() => {
    if (!items.length) return null;
    return [...items].sort((a, b) => a.daysUntilNext - b.daysUntilNext)[0];
  }, [items]);

  const openItems = items.filter(({ current }) => !current.paidOn);
  const openAllowanceCents = openItems.reduce((sum, item) => sum + item.current.cents, 0);
  const openBonusTotal = items.reduce((sum, item) => sum + (item.bonus?.cents ?? 0), 0);
  const monthPaidCents = useMemo(() => paidThisMonthCents(data, today), [data, today]);

  const timeline = useMemo(
    () =>
      allowanceTimeline(data, today, {
        memberId: timelineMember || undefined,
        pastPeriods: 3,
        futurePeriods: 3,
      }).filter((item) => memberById.has(item.memberId)),
    [data, today, timelineMember, memberById],
  );

  const canAddPlan = scopedMembers.some((member) => !plans.some((plan) => plan.memberId === member.id));
  const addBtn = canAddPlan && (
    <button type="button" className="btn primary" onClick={() => setEditing('new')}>
      + {t('finance.addPlan')}
    </button>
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
      {items.length ? (
        <>
          {/* Hero KPI strip */}
          <div className="fin-kpi-grid">
            <section className="fin-kpi fin-kpi-accent">
              <span className="fin-kpi-label">{t('finance.nextPayout')}</span>
              {soonest && (
                <>
                  <strong className="fin-kpi-val">
                    {soonest.daysUntilNext < 0
                      ? t('finance.overdueBy', { n: Math.abs(soonest.daysUntilNext) })
                      : relativeDaysLabel(soonest.daysUntilNext)}
                  </strong>
                  <div className="fin-kpi-sub">
                    <Avatar member={soonest.member} size={22} ring={false} />
                    <span>
                      {soonest.member.name} · {money(soonest.next.cents)} · {compactDate(soonest.next.date)}
                    </span>
                  </div>
                </>
              )}
            </section>

            <section className="fin-kpi">
              <span className="fin-kpi-label">{t('finance.openSummary')}</span>
              <strong className="fin-kpi-val">{money(openAllowanceCents + openBonusTotal)}</strong>
              <div className="fin-kpi-sub muted">
                <span>{t('finance.openCount', { n: openItems.length })}</span>
                {openBonusTotal > 0 && (
                  <span>
                    · +{money(openBonusTotal)} {t('finance.choresShort')}
                  </span>
                )}
              </div>
            </section>

            <section className="fin-kpi fin-kpi-ok">
              <span className="fin-kpi-label">{t('finance.paidThisMonth')}</span>
              <strong className="fin-kpi-val">{money(monthPaidCents)}</strong>
              <div className="fin-kpi-sub muted">{t('finance.paidThisMonthHint')}</div>
            </section>
          </div>

          {/* Per-child allowance cockpit + timeline side-by-side on wide displays */}
          <div className="fin-split">
            <div className="fin-split-col">
              <div className="fin-section-head">
                <h3>{t('finance.plansTitle')}</h3>
                {addBtn}
              </div>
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
                      style={{ '--member-color': member.color } as React.CSSProperties}
                    >
                      <div className="finance-card-head">
                        <Avatar member={member} size={46} />
                        <div className="fin-plan-ident">
                          <strong>{member.name}</strong>
                          <div className="fin-plan-tags">
                            <span className="fin-pill subtle">{t(`finance.${plan.frequency}`)}</span>
                            {bonus && bonus.cents > 0 && (
                              <button type="button" className="fin-pill bonus" onClick={onOpenChores}>
                                +{money(bonus.cents)} {t('finance.choresShort')}
                              </button>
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
                        <button type="button" className="btn" onClick={() => setEditing(plan)}>
                          {t('common.edit')}
                        </button>
                        {!isCurrentPaid && bonus && bonus.cents > 0 ? (
                          <>
                            <button type="button" className="btn" onClick={() => togglePaid(current, false)}>
                              {t('finance.markPaidShort')}
                            </button>
                            <button type="button" className="btn primary" onClick={() => togglePaid(current, true)}>
                              {t('finance.markPaidWithBonus', { amount: money(current.cents + bonus.cents) })}
                            </button>
                          </>
                        ) : (
                          <button type="button" className={`btn ${isCurrentPaid ? '' : 'primary'}`} onClick={() => togglePaid(current)}>
                            {t(isCurrentPaid ? 'finance.markOpen' : 'finance.markPaid')}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Allowance Timeline: Past -> Next/Now -> Upcoming */}
            <section className="fin-timeline-card">
              <div className="fin-section-head">
                <div>
                  <h3>{t('finance.timelineTitle')}</h3>
                  <p className="muted fin-section-sub">{t('finance.timelineHint')}</p>
                </div>
                {items.length > 1 && (
                  <div className="finance-pills">
                    <button type="button" className={`chip ${timelineMember === '' ? 'on' : ''}`} onClick={() => setTimelineMember('')}>
                      {t('common.all')}
                    </button>
                    {items.map(({ member }) => (
                      <button
                        type="button"
                        key={member.id}
                        className={`chip ${timelineMember === member.id ? 'on' : ''}`}
                        onClick={() => setTimelineMember(member.id)}
                      >
                        <Avatar member={member} size={22} ring={false} /> {member.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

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
                      <div className="fin-tl-body" style={{ '--member-color': member.color } as React.CSSProperties}>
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
                              onClick={() => togglePaid(item)}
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
            </section>
          </div>
        </>
      ) : (
        <Empty title={t('finance.emptyAllowance')} hint={t('finance.emptyAllowanceHint')} action={addBtn} />
      )}

      {undo && (
        <div className="finance-toast" role="status">
          <span>{t(undo.choreLogIds.length ? 'finance.payoutWithBonusRecorded' : 'finance.payoutRecorded')}</span>
          <button
            type="button"
            className="btn fin-btn-sm"
            onClick={() => {
              setAllowancePaid(undo.due, false);
              if (undo.choreLogIds.length) undoPayChores(undo.choreLogIds);
              setUndo(null);
            }}
          >
            {t('finance.undo')}
          </button>
        </div>
      )}

      {editing && (
        <PlanEditor
          members={
            editing === 'new'
              ? scopedMembers.filter((member) => !plans.some((plan) => plan.memberId === member.id))
              : [memberById.get(editing.memberId)].filter((m): m is Member => !!m)
          }
          plan={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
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

/* ─────────────────────────── EARNABLE CHORES ─────────────────────────── */

function Chores({ scopedMembers }: { scopedMembers: readonly Member[] }) {
  const { memberById } = useStore();
  const { chores, choreLogs } = usePersisted(financeStore);
  const [editingChore, setEditingChore] = useState<ChoreTask | 'new' | null>(null);
  const [claimingChore, setClaimingChore] = useState<ChoreTask | null>(null);
  const [historyFilter, setHistoryFilter] = useState<string>('');
  const [undoPaidIds, setUndoPaidIds] = useState<string[] | null>(null);

  const bonusByMember = useMemo(() => openChoreBonusByMember(choreLogs), [choreLogs]);
  const memberBalances = useMemo(
    () =>
      scopedMembers
        .map((member) => ({ member, bonus: bonusByMember.get(member.id) }))
        .filter((entry): entry is { member: Member; bonus: { cents: number; count: number } } => !!entry.bonus && entry.bonus.cents > 0),
    [scopedMembers, bonusByMember],
  );

  const recentLogs = useMemo(
    () => choreLogs.filter((log) => memberById.has(log.memberId) && (!historyFilter || log.memberId === historyFilter)).slice(0, 20),
    [choreLogs, memberById, historyFilter],
  );

  const historyMembers = useMemo(() => {
    const ids = new Set(choreLogs.map((l) => l.memberId));
    return [...ids].map((id) => memberById.get(id)).filter((m): m is Member => !!m);
  }, [choreLogs, memberById]);

  const addPreset = (preset: (typeof CHORE_PRESETS)[number]) => {
    const title = t(`finance.chorePresets.${preset.key}`);
    financeStore.set((cur) => {
      if (cur.chores.some((c) => c.title.toLowerCase() === title.toLowerCase())) return cur;
      return { ...cur, chores: [...cur.chores, { id: uid(), title, cents: preset.cents, icon: preset.icon }] };
    });
    saved();
  };

  const addAllPresets = () => {
    financeStore.set((cur) => {
      const existing = new Set(cur.chores.map((c) => c.title.toLowerCase()));
      const next = CHORE_PRESETS.filter((p) => !existing.has(t(`finance.chorePresets.${p.key}`).toLowerCase())).map((p) => ({
        id: uid(),
        title: t(`finance.chorePresets.${p.key}`),
        cents: p.cents,
        icon: p.icon,
      }));
      return { ...cur, chores: [...cur.chores, ...next] };
    });
    saved();
  };

  return (
    <>
      {/* Open bonus balance cards per member */}
      {memberBalances.length > 0 && (
        <div className="fin-bonus-grid">
          {memberBalances.map(({ member, bonus }) => (
            <section key={member.id} className="fin-bonus-card" style={{ '--member-color': member.color } as React.CSSProperties}>
              <Avatar member={member} size={42} />
              <div className="fin-bonus-info">
                <strong>{member.name}</strong>
                <span className="muted">{t('finance.choreOpenCount', { n: bonus.count })}</span>
              </div>
              <strong className="finance-amount fin-bonus-val">+{money(bonus.cents)}</strong>
              <button
                type="button"
                className="btn primary fin-btn-sm"
                onClick={() => {
                  const ids = payAllChoresForMember(member.id);
                  if (ids.length) {
                    setUndoPaidIds(ids);
                    saved();
                  }
                }}
              >
                {t('finance.payBonus')}
              </button>
            </section>
          ))}
        </div>
      )}

      <div className={choreLogs.some((l) => memberById.has(l.memberId)) && chores.length ? 'fin-split' : 'fin-split-col'}>
        <div className="fin-split-col">
          {/* Chore board header */}
          <div className="fin-section-head">
            <div>
              <h3>{t('finance.choresTitle')}</h3>
              <p className="muted fin-section-sub">{t('finance.choresHint')}</p>
            </div>
            <button type="button" className="btn primary" onClick={() => setEditingChore('new')}>
              + {t('finance.addChore')}
            </button>
          </div>

          {chores.length ? (
            <ul className="fin-chore-grid">
              {chores.map((chore) => (
                <li className="fin-chore-card" key={chore.id}>
                  <div className="fin-chore-top">
                    <span className="fin-chore-icon" aria-hidden>
                      {chore.icon}
                    </span>
                    <div className="fin-chore-copy">
                      <strong>{chore.title}</strong>
                      <span className="fin-pill ok">+{money(chore.cents)}</span>
                    </div>
                    <button
                      type="button"
                      className="btn fin-icon-btn"
                      aria-label={t('common.edit')}
                      title={t('common.edit')}
                      onClick={() => setEditingChore(chore)}
                    >
                      <GlyphIcon name="edit" glyph="✎" />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn primary fin-chore-claim"
                    disabled={!scopedMembers.length}
                    onClick={() => setClaimingChore(chore)}
                  >
                    ✓ {t('finance.choreDone')}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty
              title={t('finance.emptyChores')}
              hint={t('finance.emptyChoresHint')}
              action={
                <button type="button" className="btn primary" onClick={addAllPresets}>
                  ✨ {t('finance.addDefaultChores')}
                </button>
              }
              extra={
                <div className="fin-preset-row">
                  {CHORE_PRESETS.map((preset) => (
                    <button type="button" key={preset.key} className="chip" onClick={() => addPreset(preset)}>
                      <span>{preset.icon}</span>
                      <span>{t(`finance.chorePresets.${preset.key}`)}</span>
                      <span className="muted">+{money(preset.cents)}</span>
                    </button>
                  ))}
                </div>
              }
            />
          )}
        </div>

        {/* Recent completed chores log */}
        {choreLogs.some((l) => memberById.has(l.memberId)) && (
          <section className="fin-log-card">
            <div className="fin-section-head">
              <h3>{t('finance.choreHistory')}</h3>
              {historyMembers.length > 1 && (
                <div className="finance-pills">
                  <button type="button" className={`chip ${historyFilter === '' ? 'on' : ''}`} onClick={() => setHistoryFilter('')}>
                    {t('common.all')}
                  </button>
                  {historyMembers.map((member) => (
                    <button
                      type="button"
                      key={member.id}
                      className={`chip ${historyFilter === member.id ? 'on' : ''}`}
                      onClick={() => setHistoryFilter(member.id)}
                    >
                      <Avatar member={member} size={22} ring={false} /> {member.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <ul className="fin-tx-list">
              {recentLogs.map((log) => {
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
                          <Avatar member={member} size={20} ring={false} /> {member.name}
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
                          setChoreLogPaid(log.id, !log.paidOn);
                          saved();
                        }}
                      >
                        {t(log.paidOn ? 'finance.markOpen' : 'finance.markPaidShort')}
                      </button>
                      <button
                        type="button"
                        className="btn fin-icon-btn danger-ghost"
                        aria-label={t('common.delete')}
                        title={t('common.delete')}
                        onClick={() => {
                          financeStore.set((cur) => ({ ...cur, choreLogs: cur.choreLogs.filter((item) => item.id !== log.id) }));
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
          </section>
        )}
      </div>

      {undoPaidIds && (
        <div className="finance-toast" role="status">
          <span>{t('finance.bonusPaidRecorded')}</span>
          <button
            type="button"
            className="btn fin-btn-sm"
            onClick={() => {
              undoPayChores(undoPaidIds);
              setUndoPaidIds(null);
            }}
          >
            {t('finance.undo')}
          </button>
        </div>
      )}

      {claimingChore && (
        <ChoreClaimModal
          chore={claimingChore}
          members={scopedMembers}
          onPick={(memberId) => {
            completeChore(claimingChore, memberId);
            saved();
            setClaimingChore(null);
          }}
          onClose={() => setClaimingChore(null)}
        />
      )}

      {editingChore && <ChoreEditor chore={editingChore === 'new' ? undefined : editingChore} onClose={() => setEditingChore(null)} />}
    </>
  );
}

function ChoreClaimModal({
  chore,
  members,
  onPick,
  onClose,
}: {
  chore: ChoreTask;
  members: readonly Member[];
  onPick: (memberId: string) => void;
  onClose: () => void;
}) {
  const close = useModalClose(onClose);
  return (
    <Modal onClose={onClose} label={t('finance.choreWhoTitle')}>
      <div className="modal finance-editor">
        <div className="fin-claim-head">
          <span className="fin-chore-icon lg" aria-hidden>
            {chore.icon}
          </span>
          <div>
            <h2>{chore.title}</h2>
            <span className="fin-pill ok">+{money(chore.cents)}</span>
          </div>
        </div>
        <p className="muted">{t('finance.choreWhoHint')}</p>
        <div className="fin-claim-grid">
          {members.map((member) => (
            <button
              type="button"
              key={member.id}
              className="fin-claim-member"
              style={{ '--member-color': member.color } as React.CSSProperties}
              onClick={() => onPick(member.id)}
            >
              <Avatar member={member} size={48} />
              <strong>{member.name}</strong>
            </button>
          ))}
        </div>
        <div className="modal-actions finance-form-actions">
          <button type="button" className="btn" onClick={close}>
            {t('common.cancel')}
          </button>
        </div>
      </div>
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

/* ─────────────────────────── SHARED EXPENSES ─────────────────────────── */

function Expenses() {
  const { members, memberById, config } = useStore();
  const { expenses, splidGroups } = usePersisted(financeStore);
  const [group, setGroup] = useState('');
  const [editor, setEditor] = useState<Expense | 'new' | 'settlement' | null>(null);
  const [splidModal, setSplidModal] = useState(false);
  const [syncingGroupId, setSyncingGroupId] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [splidFailed, setSplidFailed] = useState(false);

  const proxy = useMemo(() => proxyOf(config.settings), [config.settings]);
  const groups = useMemo(
    () => expenseGroups(expenses, splidGroups).sort((a, b) => a.name.localeCompare(b.name, locale()) || a.key.localeCompare(b.key)),
    [expenses, splidGroups],
  );
  const active = groups.find((item) => item.key === group) ?? groups[0];
  const activeSplidLink = splidGroups.find((link) => link.groupId === active?.splidId);
  const entries = useMemo(
    () => expenses.filter((entry) => expenseGroupKey(entry) === active?.key).sort((a, b) => b.date.localeCompare(a.date)),
    [expenses, active],
  );
  const balances = useMemo(() => expenseBalances(entries), [entries]);
  const maxAbsBalance = useMemo(() => Math.max(1, ...balances.map((b) => Math.abs(b.cents))), [balances]);
  const transfers = useMemo(() => suggestedSettlements(balances), [balances]);
  const total = entries.reduce((sum, entry) => sum + (entry.settlement ? 0 : entry.cents), 0);
  const expenseCount = entries.filter((entry) => !entry.settlement).length;

  const person = (ref: FinancePerson): Member =>
    (ref.memberId && memberById.get(ref.memberId)) || { id: ref.id, name: ref.name, avatar: { type: 'initials' }, color: 'var(--accent)' };

  const splidErrorText = (code: SplidErrorCode): string => t(`finance.splidErrors.${code}`);

  const runSplidSync = async (inviteCode: string, existingGroupId?: string) => {
    setSyncMessage(null);
    setSyncingGroupId(existingGroupId ?? '__new__');
    try {
      const result = await syncSplidGroup(inviteCode, proxy, members, t('finance.settlement'));
      const prefix = `splid:${result.link.groupId}:`;
      financeStore.set((cur) => ({
        ...cur,
        expenses: [...cur.expenses.filter((item) => !item.id.startsWith(prefix)), ...result.expenses],
        splidGroups: [...cur.splidGroups.filter((g) => g.groupId !== result.link.groupId), result.link],
      }));
      setGroup('splid:' + result.link.groupId);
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

  const recordSuggestedSettlement = (from: FinancePerson, to: FinancePerson, cents: number) => {
    const entry: Expense = {
      id: uid(),
      group: active?.name ?? '',
      splidGroupId: active?.splidId ?? null,
      title: t('finance.settlement'),
      date: todayDate(),
      cents,
      payer: from,
      participants: [to],
      settlement: true,
    };
    financeStore.set((cur) => ({ ...cur, expenses: [...cur.expenses, entry] }));
    saved();
  };

  const newExpense = (
    <button type="button" className="btn primary" disabled={!members.length} onClick={() => setEditor('new')}>
      + {t('finance.addExpense')}
    </button>
  );

  return (
    <>
      <div className="fin-expense-bar">
        {groups.length > 0 && (
          <div className="finance-pills" role="group" aria-label={t('finance.group')}>
            {groups.map(({ name, key, splidId }) => (
              <button
                type="button"
                key={key}
                className={`chip ${active?.key === key ? 'on' : ''}`}
                aria-pressed={active?.key === key}
                onClick={() => setGroup(key)}
              >
                {name || t('finance.household')}
                {splidId && groups.some((other) => other.key !== key && other.name === name) ? ' · ' + splidId : ''}
              </button>
            ))}
          </div>
        )}
        <div className="fin-expense-actions">
          {entries.length > 0 && newExpense}
          {entries.length > 0 && members.length > 1 && (
            <button type="button" className="btn" onClick={() => setEditor('settlement')}>
              {t('finance.addSettlement')}
            </button>
          )}
          <button type="button" className="btn fin-splid-btn" onClick={() => setSplidModal(true)}>
            <GlyphIcon name="refresh" glyph="↻" />
            <span>{t('finance.splidSyncBtn')}</span>
          </button>
          <ExpenseImport
            members={members}
            onImport={(items) => {
              financeStore.set((cur) => {
                const ids = new Set(cur.expenses.map((entry) => entry.id));
                return { ...cur, expenses: [...cur.expenses, ...items.filter((entry) => !ids.has(entry.id))] };
              });
              if (items[0]) setGroup(expenseGroupKey(items[0]));
              saved();
            }}
          />
          {isNative ? (
            <button
              type="button"
              className="btn fin-splid-btn"
              onClick={() => void launchApp({ packageName: 'splid.teamturtle.com.splid', activity: '' }).catch(() => setSplidFailed(true))}
            >
              <GlyphIcon name="external" glyph="↗" />
              <span>{t('finance.openSplid')}</span>
            </button>
          ) : (
            <a className="btn fin-splid-btn" href="https://splid.app/" target="_blank" rel="noreferrer">
              <GlyphIcon name="external" glyph="↗" />
              <span>{t('finance.openSplid')}</span>
            </a>
          )}
        </div>
      </div>

      {activeSplidLink && (
        <div className="fin-splid-banner">
          <div className="fin-splid-meta">
            <span className="fin-pill accent">Splid · {formatSplidCode(activeSplidLink.inviteCode)}</span>
            {activeSplidLink.lastSync && (
              <span className="muted">
                {t('finance.splidLastSync', {
                  time: fmt(new Date(activeSplidLink.lastSync), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
                })}
              </span>
            )}
          </div>
          <button
            type="button"
            className="btn fin-btn-sm fin-splid-btn"
            disabled={syncingGroupId !== null}
            onClick={() => void runSplidSync(activeSplidLink.inviteCode, activeSplidLink.groupId)}
          >
            <GlyphIcon name="refresh" glyph="↻" />
            <span>{syncingGroupId === activeSplidLink.groupId ? t('common.loading') : t('finance.splidRefreshNow')}</span>
          </button>
        </div>
      )}

      {syncMessage && !splidModal && (
        <div className={`fin-splid-banner ${syncMessage.kind === 'err' ? 'is-err' : 'is-ok'}`} role="status">
          <span>{syncMessage.text}</span>
          <button type="button" className="btn fin-btn-sm" onClick={() => setSyncMessage(null)}>
            ×
          </button>
        </div>
      )}

      {splidFailed && (
        <div className="fin-splid-banner" role="status">
          <span>{t('finance.splidNotInstalled')}</span>
          <a
            className="btn fin-splid-btn"
            href="https://play.google.com/store/apps/details?id=splid.teamturtle.com.splid"
            target="_blank"
            rel="noreferrer"
          >
            {t('finance.installSplid')}
          </a>
        </div>
      )}

      {entries.length ? (
        <div className="fin-split">
          <div className="fin-split-col">
            <div className="fin-expense-hero">
              {/* Total & visual balance bars */}
              <section className="finance-card fin-balance-card">
                <div className="finance-card-head">
                  <div>
                    <span className="fin-kpi-label">{t('finance.expenseTotal')}</span>
                    <strong className="fin-kpi-val">{money(total)}</strong>
                  </div>
                  <span className="fin-pill subtle">{t('finance.expenseCount', { n: expenseCount })}</span>
                </div>
                <ul className="fin-balance-list">
                  {balances.map(({ person: ref, cents }) => {
                    const m = person(ref);
                    const tone = cents > 0 ? 'pos' : cents < 0 ? 'neg' : 'zero';
                    const pct = cents === 0 ? 0 : Math.max(8, Math.round((Math.abs(cents) / maxAbsBalance) * 100));
                    return (
                      <li key={ref.id} className="fin-balance-row">
                        <Avatar member={m} size={32} ring={false} />
                        <div className="fin-balance-mid">
                          <div className="fin-balance-top">
                            <strong>{m.name}</strong>
                            <span className={`fin-balance-amt ${tone}`}>
                              {t(cents < 0 ? 'finance.owes' : cents > 0 ? 'finance.gets' : 'finance.settled', {
                                amount: money(Math.abs(cents)),
                              })}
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
              </section>

              {/* Suggested settlements with 1-click settle */}
              <section className="finance-card fin-settle-card">
                <h3>{t('finance.suggestedSettlements')}</h3>
                {transfers.length > 0 ? (
                  <ul className="fin-transfer-list">
                    {transfers.map(({ from, to, cents }) => (
                      <li key={JSON.stringify([from.id, to.id])} className="fin-transfer-row">
                        <div className="fin-transfer-people">
                          <Avatar member={person(from)} size={28} ring={false} />
                          <span>{person(from).name}</span>
                          <span className="muted" aria-hidden>
                            →
                          </span>
                          <Avatar member={person(to)} size={28} ring={false} />
                          <span>{person(to).name}</span>
                        </div>
                        <div className="fin-transfer-right">
                          <strong className="finance-amount">{money(cents)}</strong>
                          <button
                            type="button"
                            className="btn fin-btn-sm primary"
                            onClick={() => recordSuggestedSettlement(from, to, cents)}
                          >
                            {t('finance.settleNow')}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="fin-all-settled">
                    <span className="fin-pill ok">✓ {t('finance.allSettled')}</span>
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Transaction ledger */}
          <section className="fin-log-card">
            <h3>{t('finance.transactions')}</h3>
            <ul className="fin-tx-list">
              {entries.map((entry) => (
                <li key={entry.id} className={`fin-tx-row ${entry.settlement ? 'is-settlement' : ''}`}>
                  <div className="fin-tx-date">{compactDate(entry.date)}</div>
                  <div className="fin-tx-main">
                    <div className="fin-tl-title-row">
                      <strong>{entry.title}</strong>
                      {entry.settlement && <span className="fin-pill subtle">{t('finance.settlement')}</span>}
                    </div>
                    <div className="fin-tl-meta muted">
                      <span className="finance-person">
                        <Avatar member={person(entry.payer)} size={20} ring={false} /> {person(entry.payer).name}
                      </span>
                      <span>→</span>
                      <AvatarStack members={entry.participants.map(person)} />
                    </div>
                  </div>
                  <strong className="finance-amount">{money(entry.cents)}</strong>
                  <button type="button" className="btn fin-btn-sm" onClick={() => setEditor(entry)}>
                    {t('common.edit')}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : (
        <Empty title={t('finance.emptyExpenses')} hint={t('finance.emptyExpensesHint')} action={newExpense} />
      )}

      {splidModal && (
        <SplidSyncModal
          links={splidGroups}
          busyId={syncingGroupId}
          message={syncMessage}
          hasProxy={!!proxy.url.trim()}
          onSync={runSplidSync}
          onUnlink={(groupId) => {
            financeStore.set((cur) => ({ ...cur, splidGroups: cur.splidGroups.filter((g) => g.groupId !== groupId) }));
            saved();
          }}
          onClose={() => {
            setSplidModal(false);
            setSyncMessage(null);
          }}
        />
      )}

      {editor && (
        <ExpenseEditor
          entry={typeof editor === 'object' ? editor : undefined}
          settlement={editor === 'settlement' || (typeof editor === 'object' && !!editor.settlement)}
          group={active?.name ?? ''}
          members={members}
          groupEntries={entries}
          onSave={(draft) => {
            const entry = { ...draft, splidGroupId: draft.group === active?.name ? active.splidId : null };
            financeStore.set((cur) => ({ ...cur, expenses: [...cur.expenses.filter((item) => item.id !== entry.id), entry] }));
            setGroup(expenseGroupKey(entry));
            saved();
            setEditor(null);
          }}
          onClose={() => setEditor(null)}
        />
      )}
    </>
  );
}

function SplidSyncModal({
  links,
  busyId,
  message,
  hasProxy,
  onSync,
  onUnlink,
  onClose,
}: {
  links: readonly SplidGroupLink[];
  busyId: string | null;
  message: { kind: 'ok' | 'err'; text: string } | null;
  hasProxy: boolean;
  onSync: (inviteCode: string, existingGroupId?: string) => Promise<boolean>;
  onUnlink: (groupId: string) => void;
  onClose: () => void;
}) {
  const close = useModalClose(onClose);
  const [code, setCode] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!code.trim() || busyId) return;
    const ok = await onSync(code);
    if (ok) setCode('');
  };
  return (
    <Modal onClose={onClose} label={t('finance.splidModalTitle')}>
      <form className="modal finance-editor" onSubmit={(e) => void submit(e)}>
        <div className="fin-tl-title-row">
          <h2>{t('finance.splidModalTitle')}</h2>
          <span className={`fin-pill ${isNative || hasProxy ? 'ok' : 'danger'}`}>
            {t(isNative ? 'finance.splidModeNative' : hasProxy ? 'finance.splidModeProxy' : 'finance.splidModeNoProxy')}
          </span>
        </div>
        <p className="muted">{t('finance.splidModalHint')}</p>
        <div className="fin-splid-input-row">
          <input
            type="text"
            value={code}
            placeholder={t('finance.splidCodePlaceholder')}
            aria-label={t('finance.splidCodeLabel')}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setCode(e.target.value)}
          />
          <button type="submit" className="btn primary" disabled={!code.trim() || busyId !== null}>
            {busyId === '__new__' ? t('common.loading') : t('finance.splidConnectBtn')}
          </button>
        </div>

        {message && (
          <div className={`fin-splid-banner ${message.kind === 'err' ? 'is-err' : 'is-ok'}`} role="status">
            <span>{message.text}</span>
          </div>
        )}

        {links.length > 0 && (
          <fieldset>
            <legend>{t('finance.splidLinkedGroups')}</legend>
            <ul className="fin-tx-list">
              {links.map((link) => (
                <li key={link.groupId} className="fin-tx-row">
                  <div className="fin-tx-main">
                    <strong>{link.groupName}</strong>
                    <span className="muted">
                      {formatSplidCode(link.inviteCode)}
                      {link.lastSync
                        ? ` · ${fmt(new Date(link.lastSync), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
                        : ''}
                    </span>
                  </div>
                  <div className="fin-tx-actions">
                    <button
                      type="button"
                      className="btn fin-btn-sm"
                      disabled={busyId !== null}
                      onClick={() => void onSync(link.inviteCode, link.groupId)}
                    >
                      {busyId === link.groupId ? t('common.loading') : t('finance.splidRefreshNow')}
                    </button>
                    <button
                      type="button"
                      className="btn fin-btn-sm danger"
                      disabled={busyId !== null}
                      onClick={() => onUnlink(link.groupId)}
                    >
                      {t('finance.splidUnlink')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </fieldset>
        )}

        <div className="modal-actions finance-form-actions">
          <button type="button" className="btn" onClick={close}>
            {t('common.done')}
          </button>
        </div>
      </form>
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
  group: string;
  members: Member[];
  groupEntries: readonly Expense[];
  onSave: (entry: Expense) => void;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(entry ? String(entry.cents / 100) : '');
  const [label, setLabel] = useState(entry?.title ?? (settlement ? t('finance.settlement') : ''));
  const [groupName, setGroupName] = useState(group);
  const [date, setDate] = useState(entry?.date ?? todayDate);
  const [payer, setPayer] = useState(entry?.payer.id ?? members[0]?.id ?? '');
  const [splits, setSplits] = useState(
    entry?.participants.map((person) => person.id) ?? (settlement ? [] : members.map((member) => member.id)),
  );
  const [remove, setRemove] = useState(false);
  const knownRefs = useMemo(() => {
    const map = new Map<string, FinancePerson>();
    for (const row of entry ? [entry, ...groupEntries] : groupEntries) {
      map.set(row.payer.id, row.payer);
      for (const p of row.participants) map.set(p.id, p);
    }
    return map;
  }, [entry, groupEntries]);
  const people = useMemo(() => {
    const all = new Map(members.map((member) => [member.id, member]));
    for (const person of knownRefs.values()) {
      if (!all.has(person.id))
        all.set(person.id, { id: person.id, name: person.name, avatar: { type: 'initials' }, color: 'var(--accent)' });
    }
    return [...all.values()];
  }, [knownRefs, members]);
  const ref = (id: string): FinancePerson | undefined => {
    const member = members.find((item) => item.id === id);
    return member ? { id, memberId: id, name: member.name } : knownRefs.get(id);
  };
  const cents = centsFromInput(amount);
  const title = t(entry ? 'common.edit' : settlement ? 'finance.addSettlement' : 'finance.addExpense');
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
    const participants = splits.map(ref).filter((person): person is FinancePerson => !!person);
    if (!source || participants.length !== splits.length) return;
    onSave({ id: entry?.id ?? uid(), group: groupName.trim(), title: label.trim(), date, cents, payer: source, participants, settlement });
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
            {t('finance.group')}
            <input
              readOnly={entry?.id.startsWith('splid:')}
              value={groupName}
              placeholder={t('finance.household')}
              onChange={(event) => setGroupName(event.target.value)}
            />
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

import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal, useModalClose } from '../components/Modal';
import { PersonPicker } from '../components/PersonPicker';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import {
  addAllowanceTransaction,
  allowanceBalanceCents,
  allowanceTimeline,
  centsFromInput,
  completeAdHocChore,
  financeStore,
  removeAllowanceTransaction,
  setChoreLogPaid,
  type AllowanceDue,
  type AllowanceFrequency,
  type AllowancePlan,
  type AllowanceTransaction,
  type AllowanceTxKind,
  type ChoreTask,
} from '../lib/finance';
import { uid } from '../lib/id';
import { usePersisted } from '../lib/persisted';
import { useStore } from '../store';
import type { Member } from '../types';
import { CHORE_ICONS, CHORE_PRESETS, compactDate, FormButtons, money, relativeDaysLabel, saved, todayDate } from './financeShared';

export function AllowanceHistoryModal({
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

  const accountTxs = useMemo(
    () => (data.allowanceTxs ?? []).filter((tx) => memberById.has(tx.memberId) && filterSet.has(tx.memberId)).slice(0, 20),
    [data.allowanceTxs, memberById, filterSet],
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
          {accountTxs.length > 0 && (
            <div className="fin-modal-subsec">
              <h3>{t('finance.accountHistoryTitle')}</h3>
              <ul className="fin-tx-list">
                {accountTxs.map((tx) => {
                  const member = memberById.get(tx.memberId);
                  if (!member) return null;
                  return (
                    <li key={tx.id} className="fin-tx-row">
                      <span className="fin-tx-icon" aria-hidden>
                        {tx.kind === 'credit' ? '➕' : '➖'}
                      </span>
                      <div className="fin-tx-main">
                        <strong>{tx.note || t(tx.kind === 'credit' ? 'finance.accountDeposit' : 'finance.accountPayout')}</strong>
                        <div className="fin-tl-meta muted">
                          <span className="finance-person">
                            <Avatar member={member} size={18} ring={false} /> {member.name}
                          </span>
                          <span>·</span>
                          <span>{compactDate(tx.date)}</span>
                        </div>
                      </div>
                      <strong className={`finance-amount fin-tx-amt ${tx.kind}`}>
                        {tx.kind === 'credit' ? '+' : '−'}
                        {money(tx.cents)}
                      </strong>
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

export function AllowanceAccountModal({
  member,
  onDeleted,
  onClose,
}: {
  member: Member;
  onDeleted: (tx: AllowanceTransaction) => void;
  onClose: () => void;
}) {
  const close = useModalClose(onClose);
  const data = usePersisted(financeStore);
  const txs = useMemo(() => (data.allowanceTxs ?? []).filter((tx) => tx.memberId === member.id), [data.allowanceTxs, member.id]);
  const balanceCents = useMemo(() => allowanceBalanceCents(txs, member.id), [txs, member.id]);

  const [kind, setKind] = useState<AllowanceTxKind>('credit');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayDate);

  const cents = centsFromInput(amount);
  const valid = Boolean(cents && date);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid || !cents) return;
    addAllowanceTransaction({ memberId: member.id, date, cents, kind, note });
    saved();
    setAmount('');
    setNote('');
  };

  return (
    <Modal onClose={onClose} label={`${member.name} · ${t('finance.accountTitle')}`}>
      <div className="modal finance-history-modal">
        <div className="fin-modal-head">
          <div className="fin-lane-ident">
            <Avatar member={member} size={36} ring={false} />
            <div>
              <h2>
                {member.name} · {t('finance.accountTitle')}
              </h2>
              <p className="muted fin-section-sub">{t('finance.accountHint')}</p>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={close}>
            ✕
          </button>
        </div>

        <div className="fin-account-hero">
          <span className="muted">{t('finance.accountBalanceLabel')}</span>
          <strong className={balanceCents < 0 ? 'neg' : ''}>{money(balanceCents)}</strong>
        </div>

        <form className="fin-account-form" onSubmit={submit}>
          <div className="fin-account-seg" role="group" aria-label={t('finance.accountKindLabel')}>
            <button
              type="button"
              className={`btn ${kind === 'credit' ? 'primary' : ''}`}
              aria-pressed={kind === 'credit'}
              onClick={() => setKind('credit')}
            >
              + {t('finance.accountDeposit')}
            </button>
            <button
              type="button"
              className={`btn ${kind === 'payout' ? 'primary' : ''}`}
              aria-pressed={kind === 'payout'}
              onClick={() => setKind('payout')}
            >
              − {t('finance.accountPayout')}
            </button>
          </div>
          <div className="finance-fields">
            <label>
              {t('finance.amount')}
              <input
                type="text"
                inputMode="decimal"
                placeholder="5,00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </label>
            <label>
              {t('finance.date')}
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </label>
          </div>
          <div className="fin-account-note-row">
            <input
              type="text"
              aria-label={t('finance.description')}
              maxLength={120}
              placeholder={t(kind === 'credit' ? 'finance.accountDepositPlaceholder' : 'finance.accountPayoutPlaceholder')}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <button type="submit" className="btn primary" disabled={!valid}>
              {t('common.save')}
            </button>
          </div>
        </form>

        <div className="fin-modal-scroll">
          {txs.length === 0 ? (
            <p className="muted">{t('finance.accountEmpty')}</p>
          ) : (
            <ul className="fin-tx-list">
              {txs.slice(0, 30).map((tx) => (
                <li key={tx.id} className="fin-tx-row">
                  <span className="fin-tx-icon" aria-hidden>
                    {tx.kind === 'credit' ? '➕' : '➖'}
                  </span>
                  <div className="fin-tx-main">
                    <strong>{tx.note || t(tx.kind === 'credit' ? 'finance.accountDeposit' : 'finance.accountPayout')}</strong>
                    <div className="fin-tl-meta muted">
                      <span>{compactDate(tx.date)}</span>
                    </div>
                  </div>
                  <strong className={`finance-amount fin-tx-amt ${tx.kind}`}>
                    {tx.kind === 'credit' ? '+' : '−'}
                    {money(tx.cents)}
                  </strong>
                  <button
                    type="button"
                    className="btn fin-icon-btn danger-ghost"
                    aria-label={t('common.delete')}
                    onClick={() => {
                      const removed = removeAllowanceTransaction(tx.id);
                      if (removed) onDeleted(removed);
                    }}
                  >
                    ×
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

export function SporadicChoreModal({
  members,
  chores,
  initialMemberId,
  initialChoreId,
  onEditChore,
  onClose,
}: {
  members: readonly Member[];
  chores: readonly ChoreTask[];
  initialMemberId: string;
  initialChoreId?: string;
  onEditChore?: (chore: ChoreTask | 'new', activeMemberId: string) => void;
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
        <div className="fin-presets-block">
          <div className="fin-presets-head">
            <span className="muted small">{t('finance.templatesLabel')}</span>
            {onEditChore && (
              <button type="button" className="btn fin-btn-sm" onClick={() => onEditChore('new', memberId)}>
                {t('finance.addChoreTemplate')}
              </button>
            )}
          </div>
          <div className="fin-quick-presets">
            {chores.map((c) => (
              <div key={c.id} className="fin-chore-chip-wrap">
                <button type="button" className="fin-chore-chip" onClick={() => pickPreset(c.title, c.cents, c.icon)}>
                  <span aria-hidden>{c.icon}</span>
                  <span>{c.title}</span>
                  <strong className="fin-chore-chip-val">+{money(c.cents)}</strong>
                </button>
                {onEditChore && (
                  <button
                    type="button"
                    className="fin-chore-chip-edit"
                    aria-label={t('finance.editChore')}
                    onClick={() => onEditChore(c, memberId)}
                  >
                    ✎
                  </button>
                )}
              </div>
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

export function PlanEditor({ members, plan, onClose }: { members: Member[]; plan?: AllowancePlan; onClose: () => void }) {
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

export function ChoreEditor({ chore, onClose }: { chore?: ChoreTask; onClose: () => void }) {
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

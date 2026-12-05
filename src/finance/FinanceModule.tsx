import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Avatar, AvatarStack } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import { locale, t } from '../i18n';
import { useToday } from '../lib/clock';
import { dayKey, fmt } from '../lib/dates';
import {
  centsFromInput,
  currentAllowance,
  expenseBalances,
  financeStore,
  setAllowancePaid,
  suggestedSettlements,
  type AllowanceDue,
  type AllowanceFrequency,
  type AllowancePlan,
  type Expense,
  type FinancePerson,
} from '../lib/finance';
import { onFinanceTabRequest, type FinanceTab } from '../lib/financeNav';
import { haptic } from '../lib/haptics';
import { uid } from '../lib/id';
import { parseYmd } from '../lib/localEvents';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import { softly } from '../lib/transition';
import { isNative, launchApp } from '../native/launcher';
import { useStore } from '../store';
import type { Member } from '../types';
import { ExpenseImport } from './ExpenseImport';
import './finance.css';

const tabs: readonly FinanceTab[] = ['allowance', 'expenses'];
const todayDate = () => dayKey(new Date());
const shortDate = (date: string) => fmt(parseYmd(date), { day: 'numeric', month: 'short', year: 'numeric' });
const money = (cents: number) => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR' }).format(cents / 100);

function saved() {
  haptic('tap');
  playSound('eventSaved');
}

export function FinanceModule() {
  const [tab, setTab] = useState<FinanceTab>('allowance');
  useEffect(() => onFinanceTabRequest(setTab), []);
  return (
    <div className="finance-module">
      <div className="segmented finance-tabs" role="group" aria-label={t('titles.finance')}>
        {tabs.map((id) => (
          <button
            type="button"
            className={tab === id ? 'active' : ''}
            aria-pressed={tab === id}
            key={id}
            onClick={() => softly(() => setTab(id))}
          >
            {t(`finance.${id}`)}
          </button>
        ))}
      </div>
      <div className="finance-scroll">{tab === 'allowance' ? <Allowances /> : <Expenses />}</div>
    </div>
  );
}

function Empty({ title, hint, action }: { title: string; hint: string; action?: ReactNode }) {
  return (
    <div className="finance-empty">
      <span className="finance-orb" aria-hidden>
        <GlyphIcon name="finance" glyph="💶" />
      </span>
      <h3>{title}</h3>
      <p className="muted">{hint}</p>
      {action}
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

function Allowances() {
  const { members, memberById } = useStore();
  const { plans, paid } = usePersisted(financeStore);
  const today = useToday();
  const [editing, setEditing] = useState<AllowancePlan | 'new' | null>(null);
  const [undo, setUndo] = useState<AllowanceDue | null>(null);
  const items = useMemo(
    () =>
      plans.flatMap((plan) => {
        const member = memberById.get(plan.memberId);
        return member ? [{ plan, member, due: currentAllowance(plan, today, paid) }] : [];
      }),
    [plans, today, paid, memberById],
  );
  const openCount = items.filter(({ due }) => !due.paidOn).length;
  const add = members.some((member) => !plans.some((plan) => plan.memberId === member.id)) && (
    <button className="btn primary" onClick={() => setEditing('new')}>
      {t('finance.addPlan')}
    </button>
  );
  return (
    <>
      {items.length ? (
        <>
          <div className="finance-toolbar">
            <span className="finance-badge">{t('finance.openCount', { n: openCount })}</span>
            {add}
          </div>
          <ul className="finance-grid">
            {items.map(({ plan, member, due }) => (
              <li className="finance-card" key={plan.memberId} style={{ borderInlineStartColor: member.color }}>
                <div className="finance-card-head">
                  <Avatar member={member} size={42} />
                  <div>
                    <strong>{member.name}</strong>
                    <div className="muted">{t(`finance.${plan.frequency}`)}</div>
                  </div>
                  <strong className="finance-amount">{money(due.cents)}</strong>
                </div>
                <div className="finance-card-meta">
                  <span>{t('finance.dueOn', { date: shortDate(due.date) })}</span>
                  <span className={`finance-badge ${due.paidOn ? 'paid' : ''}`}>
                    {due.paidOn ? t('finance.paidOn', { date: shortDate(due.paidOn) }) : t('finance.open')}
                  </span>
                </div>
                <div className="finance-actions">
                  <button className="btn" onClick={() => setEditing(plan)}>
                    {t('common.edit')}
                  </button>
                  <button
                    className={`btn ${due.paidOn ? '' : 'primary'}`}
                    onClick={() => {
                      setAllowancePaid(due, !due.paidOn);
                      setUndo(due.paidOn ? null : due);
                      saved();
                    }}
                  >
                    {t(due.paidOn ? 'finance.markOpen' : 'finance.markPaid')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty title={t('finance.emptyAllowance')} hint={t('finance.emptyAllowanceHint')} action={add} />
      )}
      {undo && (
        <div className="finance-toast" role="status">
          {t('finance.payoutRecorded')}{' '}
          <button
            className="btn"
            onClick={() => {
              setAllowancePaid(undo, false);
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
              ? members.filter((member) => !plans.some((plan) => plan.memberId === member.id))
              : members.filter((member) => member.id === editing.memberId)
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

function Expenses() {
  const { members, memberById } = useStore();
  const { expenses } = usePersisted(financeStore);
  const [group, setGroup] = useState('');
  const [editor, setEditor] = useState<Expense | 'new' | 'settlement' | null>(null);
  const [splidFailed, setSplidFailed] = useState(false);
  const groups = useMemo(() => [...new Set(expenses.map((entry) => entry.group))].sort((a, b) => a.localeCompare(b, locale())), [expenses]);
  const active = groups.includes(group) ? group : (groups[0] ?? '');
  const entries = useMemo(
    () => expenses.filter((entry) => entry.group === active).sort((a, b) => b.date.localeCompare(a.date)),
    [expenses, active],
  );
  const balances = useMemo(() => expenseBalances(entries), [entries]);
  const transfers = useMemo(() => suggestedSettlements(balances), [balances]);
  const total = entries.reduce((sum, entry) => sum + (entry.settlement ? 0 : entry.cents), 0);
  const person = (ref: FinancePerson): Member =>
    (ref.memberId && memberById.get(ref.memberId)) || { id: ref.id, name: ref.name, avatar: { type: 'initials' }, color: 'var(--accent)' };
  const newExpense = (
    <button className="btn primary" disabled={!members.length} onClick={() => setEditor('new')}>
      {t('finance.addExpense')}
    </button>
  );
  return (
    <>
      <div className="finance-toolbar">
        {groups.length > 0 && (
          <select aria-label={t('finance.group')} value={active} onChange={(event) => setGroup(event.target.value)}>
            {groups.map((name) => (
              <option key={name} value={name}>
                {name || t('finance.household')}
              </option>
            ))}
          </select>
        )}
        {entries.length > 0 && newExpense}
        {entries.length > 0 && members.length > 1 && (
          <button className="btn" onClick={() => setEditor('settlement')}>
            {t('finance.addSettlement')}
          </button>
        )}
        {isNative ? (
          <button
            className="btn"
            onClick={() => void launchApp({ packageName: 'splid.teamturtle.com.splid', activity: '' }).catch(() => setSplidFailed(true))}
          >
            {t('finance.openSplid')}
          </button>
        ) : (
          <a className="btn" href="https://splid.app/" target="_blank" rel="noreferrer">
            {t('finance.openSplid')}
          </a>
        )}
        {splidFailed && (
          <a
            className="btn"
            href="https://play.google.com/store/apps/details?id=splid.teamturtle.com.splid"
            target="_blank"
            rel="noreferrer"
          >
            {t('finance.installSplid')}
          </a>
        )}
        <ExpenseImport
          members={members}
          onImport={(items) => {
            financeStore.set((cur) => {
              const ids = new Set(cur.expenses.map((entry) => entry.id));
              return { ...cur, expenses: [...cur.expenses, ...items.filter((entry) => !ids.has(entry.id))] };
            });
            if (items[0]) setGroup(items[0].group);
            saved();
          }}
        />
      </div>
      {entries.length ? (
        <>
          <section className="finance-card">
            <div className="finance-card-head">
              <h3>{t('finance.expenseTotal')}</h3>
              <strong className="finance-amount">{money(total)}</strong>
            </div>
            <div className="finance-pills">
              {balances.map(({ person: ref, cents }) => (
                <span className="finance-balance" key={ref.id}>
                  <Avatar member={person(ref)} size={28} ring={false} />{' '}
                  <span>
                    {person(ref).name}
                    <small>
                      {t(cents < 0 ? 'finance.owes' : cents > 0 ? 'finance.gets' : 'finance.settled', { amount: money(Math.abs(cents)) })}
                    </small>
                  </span>
                </span>
              ))}
            </div>
          </section>
          {transfers.length > 0 && (
            <section className="finance-card">
              <h3>{t('finance.suggestedSettlements')}</h3>
              {transfers.map(({ from, to, cents }) => (
                <div key={JSON.stringify([from.id, to.id])} className="finance-card-meta">
                  <span className="finance-person">
                    <Avatar member={person(from)} size={26} ring={false} />
                    {person(from).name} → <Avatar member={person(to)} size={26} ring={false} />
                    {person(to).name}
                  </span>
                  <strong>{money(cents)}</strong>
                </div>
              ))}
            </section>
          )}
          <ul className="finance-grid">
            {entries.map((entry) => (
              <li className="finance-card" key={entry.id}>
                <div className="finance-card-head">
                  <strong>{entry.title}</strong>
                  <strong className="finance-amount">{money(entry.cents)}</strong>
                </div>
                <div className="finance-card-meta">
                  <span className="finance-person">
                    <Avatar member={person(entry.payer)} size={26} ring={false} /> {person(entry.payer).name}
                  </span>
                  <span>{shortDate(entry.date)}</span>
                </div>
                <div className="finance-card-meta">
                  <AvatarStack members={entry.participants.map(person)} />
                  <button className="btn" onClick={() => setEditor(entry)}>
                    {t('common.edit')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty title={t('finance.emptyExpenses')} hint={t('finance.emptyExpensesHint')} action={newExpense} />
      )}
      {editor && (
        <ExpenseEditor
          entry={typeof editor === 'object' ? editor : undefined}
          settlement={editor === 'settlement' || (typeof editor === 'object' && !!editor.settlement)}
          group={active}
          members={members}
          onSave={(entry) => {
            financeStore.set((cur) => ({ ...cur, expenses: [...cur.expenses.filter((item) => item.id !== entry.id), entry] }));
            setGroup(entry.group);
            saved();
            setEditor(null);
          }}
          onClose={() => setEditor(null)}
        />
      )}
    </>
  );
}

function ExpenseEditor({
  entry,
  settlement,
  group,
  members,
  onSave,
  onClose,
}: {
  entry?: Expense;
  settlement: boolean;
  group: string;
  members: Member[];
  onSave: (entry: Expense) => void;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(entry ? String(entry.cents / 100) : '');
  const [label, setLabel] = useState(entry?.title ?? (settlement ? t('finance.settlement') : ''));
  const [groupName, setGroupName] = useState(entry?.group ?? group);
  const [date, setDate] = useState(entry?.date ?? todayDate);
  const [payer, setPayer] = useState(entry?.payer.id ?? members[0]?.id ?? '');
  const [splits, setSplits] = useState(
    entry?.participants.map((person) => person.id) ?? (settlement ? [] : members.map((member) => member.id)),
  );
  const [remove, setRemove] = useState(false);
  const people = useMemo(() => {
    const all = new Map(members.map((member) => [member.id, member]));
    if (entry)
      for (const person of [entry.payer, ...entry.participants]) {
        if (!all.has(person.id))
          all.set(person.id, { id: person.id, name: person.name, avatar: { type: 'initials' }, color: 'var(--accent)' });
      }
    return [...all.values()];
  }, [entry, members]);
  const ref = (id: string): FinancePerson | undefined => {
    const member = members.find((item) => item.id === id);
    return member
      ? { id, memberId: id, name: member.name }
      : [entry?.payer, ...(entry?.participants ?? [])].find((item) => item?.id === id);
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
            <input value={groupName} placeholder={t('finance.household')} onChange={(event) => setGroupName(event.target.value)} />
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

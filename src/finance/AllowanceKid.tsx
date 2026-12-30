import { useRef, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { t } from '../i18n';
import { fmt, parseYmd } from '../lib/dates';
import {
  allowanceBalanceCents,
  allowanceSteps,
  moneyPieces,
  type AllowanceDue,
  type AllowancePlan,
  type AllowanceStep,
  type AllowanceTransaction,
  type ChoreCompletion,
} from '../lib/finance';
import { calm, lift } from '../lib/flight';
import { haptic } from '../lib/haptics';
import type { Member } from '../types';
import { compactDate, inkOn, money } from './financeShared';

const NOTE_FROM = 500;
/** Short enough for a coin: "8", "7,50", "50 ct" is written out only on coins below one euro. */
const plain = (cents: number) => (cents % 100 ? money(cents).replace(/\s?€\s?/, '') : String(cents / 100));
const face = (cents: number) => (cents >= 100 ? `${cents / 100} €` : `${cents} ct`);

function CoinPile({
  cents,
  drop,
  hop,
  onSpend,
}: {
  cents: number;
  /** money just came in: the pieces fall into place */
  drop: boolean;
  hop: number | null;
  onSpend: (cents: number, note: string, pieces: HTMLElement[]) => void;
}) {
  const { pieces, rest } = moneyPieces(cents);
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [note, setNote] = useState('');
  const pile = useRef<HTMLDivElement>(null);
  const sum = [...picked].reduce((total, i) => total + pieces[i], 0);
  const toggle = (i: number) => {
    haptic('tap');
    setPicked((cur) => {
      const next = new Set(cur);
      if (!next.delete(i)) next.add(i);
      return next;
    });
  };
  return (
    <>
      <div ref={pile} className={`fin-pile${drop ? ' is-dropping' : ''}`} role="group" aria-label={t('finance.accountBalanceLabel')}>
        {pieces.map((value, i) => (
          <button
            key={i}
            type="button"
            className={`fin-piece ${value >= NOTE_FROM ? 'is-note' : 'is-coin'} v${value}${picked.has(i) ? ' on' : ''}${hop === i ? ' is-hop' : ''}`}
            style={{ '--i': i } as CSSProperties}
            aria-pressed={picked.has(i)}
            onClick={() => toggle(i)}
          >
            {face(value)}
          </button>
        ))}
        {rest > 0 && <span className="muted">+ {money(rest)}</span>}
        {cents <= 0 && (
          <span className="muted">{cents < 0 ? t('finance.advance', { amount: money(-cents) }) : t('finance.pileEmpty')}</span>
        )}
      </div>
      {sum > 0 && (
        <form
          className="fin-spend"
          onSubmit={(e) => {
            e.preventDefault();
            onSpend(sum, note, [...(pile.current?.querySelectorAll<HTMLElement>('.fin-piece.on') ?? [])]);
          }}
        >
          <input
            value={note}
            maxLength={120}
            placeholder={t('finance.spendNote')}
            aria-label={t('finance.spendNote')}
            onChange={(e) => setNote(e.target.value)}
          />
          <button type="submit" className="btn primary">
            {t('finance.spend', { amount: money(sum) })}
          </button>
        </form>
      )}
    </>
  );
}

function standOf(steps: readonly AllowanceStep[], plan: AllowancePlan, daysLabel: (date: string) => string) {
  const current = steps.at(-1);
  const missed = steps.filter((step) => step.state === 'open').at(-1);
  const week = plan.frequency === 'weekly';
  if (missed && missed === current) return { open: true, text: t(week ? 'finance.notYetWeek' : 'finance.notYetMonth') };
  if (missed) return { open: true, text: t('finance.notYetFrom', { date: compactDate(missed.date) }) };
  if (current?.state === 'got') return { open: false, text: t(week ? 'finance.gotWeek' : 'finance.gotMonth') };
  return { open: false, text: current ? t('finance.comesOn', { date: compactDate(current.date), when: daysLabel(current.date) }) : '' };
}

/** A child's money: did they already get their allowance, and what do they have? */
export function AllowanceKid({
  member,
  plan,
  paid,
  txs,
  bonuses,
  today,
  hop,
  choresEnabled,
  isCompleting,
  daysLabel,
  onGive,
  onSpend,
  onAccount,
  onEditPlan,
  onAddBonus,
  onPayBonus,
  onRemoveBonus,
}: {
  member: Member;
  plan?: AllowancePlan;
  paid: readonly AllowanceDue[];
  txs: readonly AllowanceTransaction[];
  bonuses: readonly ChoreCompletion[];
  today: Date;
  /** which coin shows a sign of life */
  hop: number | null;
  choresEnabled: boolean;
  isCompleting: (id: string) => boolean;
  daysLabel: (date: string) => string;
  /** true once it is booked, false while a question is still open */
  onGive: (due: AllowanceDue, withBonus: boolean, toAccount: boolean) => boolean;
  onSpend: (cents: number, note: string) => void;
  onAccount: () => void;
  onEditPlan: () => void;
  onAddBonus: () => void;
  onPayBonus: (log: ChoreCompletion) => void;
  onRemoveBonus: (log: ChoreCompletion) => void;
}) {
  const card = useRef<HTMLElement>(null);
  const balance = allowanceBalanceCents(txs, member.id);
  const [seen, setSeen] = useState(balance);
  const [drop, setDrop] = useState(false);
  if (seen !== balance) {
    setDrop(balance > seen);
    setSeen(balance);
  }

  const steps = plan ? allowanceSteps(plan, today, paid) : [];
  const [chosen, setChosen] = useState<string | null>(null);
  const target =
    steps.find((step) => step.period === chosen && step.state !== 'got') ??
    steps.filter((step) => step.state === 'open').at(-1) ??
    steps.find((step) => step.state === 'soon');
  const withBonus = target === steps.at(-1) && bonuses.length > 0;
  const amount = (target?.cents ?? 0) + (withBonus ? bonuses.reduce((sum, log) => sum + log.cents, 0) : 0);
  const stand = plan ? standOf(steps, plan, daysLabel) : null;

  const give = (toAccount: boolean) => {
    if (!target) return;
    const coin = card.current?.querySelector<HTMLElement>('.fin-step.is-target i');
    const place = card.current?.querySelector(toAccount ? '.fin-pile' : '.avatar');
    const send = coin && place && !calm() ? lift(coin) : null;
    if (!onGive(target, withBonus, toAccount)) return;
    setChosen(null);
    if (send && place) send(place.getBoundingClientRect(), { scale: 0.7 });
  };
  const spend = (cents: number, note: string, pieces: HTMLElement[]) => {
    const place = card.current?.querySelector('.avatar')?.getBoundingClientRect();
    if (place && !calm()) pieces.forEach((piece, i) => lift(piece)(place, { scale: 0.4, delay: i * 50 }));
    onSpend(cents, note);
  };

  return (
    <section
      ref={card}
      id={'finance-allowance-' + member.id}
      tabIndex={-1}
      className="fin-kid"
      aria-label={member.name}
      style={{ '--c': member.color, '--c-ink': inkOn(member.color) } as CSSProperties}
    >
      <header className="fin-kid-head">
        <Avatar member={member} size={48} ring={false} />
        <div className="fin-kid-name">
          <h3>{member.name}</h3>
          <span className="muted">{plan ? `${money(plan.cents)} · ${t(`finance.${plan.frequency}`)}` : t('finance.noPlanShort')}</span>
        </div>
        <div className="fin-kid-saldo">
          <strong className="fin-kpi-val">{money(balance)}</strong>
        </div>
      </header>

      {plan && stand ? (
        <div className="fin-kid-plan">
          <p className={`fin-kid-stand${stand.open ? ' is-open' : ''}`}>
            <strong>{stand.text}</strong>
          </p>
          <div className="fin-steps">
            {steps.map((step) => {
              const date = fmt(parseYmd(step.date), { day: 'numeric', month: 'numeric' });
              const body = (
                <>
                  <i aria-hidden>{step.state === 'got' ? '✓' : plain(step.cents)}</i>
                  <span>{date}</span>
                </>
              );
              const label = `${compactDate(step.date)}, ${money(step.cents)}, ${t(`finance.step.${step.state}`)}`;
              return step.state === 'got' ? (
                <span key={step.period} className="fin-step is-got" role="img" aria-label={label}>
                  {body}
                </span>
              ) : (
                <button
                  key={step.period}
                  type="button"
                  className={`fin-step is-${step.state}${step === target ? ' is-target' : ''}`}
                  aria-label={label}
                  aria-pressed={step === target}
                  onClick={() => {
                    haptic('tap');
                    setChosen(step.period);
                  }}
                >
                  {body}
                </button>
              );
            })}
            <button
              type="button"
              className="btn fin-icon-btn fin-quiet"
              aria-label={t('finance.editPlan')}
              title={t('finance.editPlan')}
              onClick={onEditPlan}
            >
              <GlyphIcon name="edit" glyph="✎" />
            </button>
          </div>
          {target && (
            <div className="fin-kid-give">
              <button type="button" className={`btn${target.state === 'open' ? ' primary' : ''}`} onClick={() => give(false)}>
                {t('finance.giveCash', { amount: money(amount) })}
              </button>
              <button type="button" className="btn" onClick={() => give(true)}>
                {t('finance.creditToAccountBtn')}
              </button>
            </div>
          )}
        </div>
      ) : (
        <button type="button" className="btn" onClick={onEditPlan}>
          {t('finance.addPlan')}
        </button>
      )}

      {(bonuses.length > 0 || choresEnabled) && (
        <ul className="fin-bonuses">
          {bonuses.map((log) => (
            <li key={log.id} className={isCompleting(log.id) ? 'hw-completing' : undefined}>
              <span aria-hidden>{log.icon}</span>
              <strong>{log.title}</strong>
              <button
                type="button"
                className="btn fin-btn-sm"
                aria-label={`${t('finance.paySingleBonus')}: ${log.title}, ${money(log.cents)}`}
                disabled={isCompleting(log.id)}
                onClick={() => onPayBonus(log)}
              >
                +{money(log.cents)}
              </button>
              <button
                type="button"
                className="btn fin-icon-btn danger-ghost"
                aria-label={`${t('finance.deleteBonus')} ${log.title}`}
                disabled={isCompleting(log.id)}
                onClick={() => onRemoveBonus(log)}
              >
                ×
              </button>
            </li>
          ))}
          {choresEnabled && (
            <li>
              <button type="button" className="btn fin-btn-sm fin-quiet" onClick={onAddBonus}>
                {t('finance.addBonusShort')}
              </button>
            </li>
          )}
        </ul>
      )}

      <div className="fin-kid-money">
        <CoinPile key={balance} cents={balance} drop={drop} hop={hop} onSpend={spend} />
        <div className="fin-kid-foot">
          <span className="muted">{balance > 0 && t('finance.spendHint')}</span>
          <button type="button" className="btn fin-btn-sm" onClick={onAccount}>
            {t('finance.accountBtn')}
          </button>
        </div>
      </div>
    </section>
  );
}

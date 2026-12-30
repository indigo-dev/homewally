import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { locale, t } from '../i18n';
import {
  allocatePayment,
  financeStore,
  personKey,
  pulledCents,
  visibleTransfers,
  type Expense,
  type FinanceData,
  type Transfer,
} from '../lib/finance';
import { calm } from '../lib/flight';
import { haptic } from '../lib/haptics';
import { useSize } from '../lib/hooks';
import { useLifeSign } from '../lib/useLifeSign';
import { compactDate, money } from './financeShared';
import type { ExpenseCard } from './useExpenseCards';

const HEAD = 56;
/** Someone who is not even stands visibly beside the line, however small the amount. */
const MIN_AWAY = 12;
const PULL_START = 6;
const NOBODY: ReadonlyMap<string, number> = new Map();

interface Ask {
  payments: Transfer[];
  snapshot: FinanceData;
}

/**
 * Everyone of a group around one line: above it they get money back, below it they still give some.
 * Rolling through the entries moves them along. Pulling someone up to the line is how they settle.
 */
export function ZeroLine({
  card,
  filter,
  readOnly,
  onSettle,
  onEditPayment,
  onOpenEntry,
}: {
  card: ExpenseCard;
  filter: ReadonlySet<string> | null;
  readOnly: boolean;
  onSettle: (payments: Transfer[], snapshot: FinanceData) => void;
  onEditPayment: (proposal?: Transfer) => void;
  onOpenEntry: (entry: Expense) => void;
}) {
  const { history, people } = card;
  const last = history.length - 1;
  const [centre, setCentre] = useState(last);
  const at = Math.min(centre, last);
  const now = at === last;
  const [pull, setPull] = useState<{ key: string; raw: number; cents: number } | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const transfers = useMemo(() => visibleTransfers(card.transfers, filter), [card.transfers, filter]);

  const [stageRef, { height }] = useSize<HTMLDivElement>();
  const strip = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const pos = useRef(last);
  const silent = useRef(false);
  const grip = useRef<{ id: number; y: number; away: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);

  const travel = Math.max(24, height / 2 - HEAD / 2 - 6);
  const max = useMemo(() => {
    let top = 1;
    for (const { balances } of history) for (const cents of balances.values()) top = Math.max(top, Math.abs(cents));
    return top;
  }, [history]);
  const away = useCallback(
    (cents: number) => (cents ? Math.sign(cents) * (MIN_AWAY + (Math.abs(cents) / max) * (travel - MIN_AWAY)) : 0),
    [max, travel],
  );

  /** Balances after a payment that is not recorded yet. */
  const preview = useCallback(
    (payments: readonly Transfer[]) => {
      const balances = new Map(history.at(-1)?.balances);
      for (const { from, to, cents } of payments) {
        balances.set(personKey(from), (balances.get(personKey(from)) ?? 0) + cents);
        balances.set(personKey(to), (balances.get(personKey(to)) ?? 0) - cents);
      }
      return balances;
    },
    [history],
  );
  const own = useCallback((key: string) => transfers.filter((transfer) => personKey(transfer.from) === key), [transfers]);

  /** Written straight to the elements, so that rolling and pulling render nothing. */
  const place = useCallback(
    (valueOf: (key: string) => number, live: boolean) => {
      const el = stageRef.current;
      if (!el) return;
      el.classList.toggle('is-live', live);
      people.forEach(({ key }, i) =>
        el.querySelector<HTMLElement>(`[data-i="${i}"]`)?.style.setProperty('--fin-y', `${valueOf(key).toFixed(1)}px`),
      );
    },
    [people, stageRef],
  );
  const placeAt = useCallback(
    (index: number, live: boolean) => {
      const a = history[Math.floor(index)]?.balances;
      const b = history[Math.ceil(index)]?.balances;
      const part = index - Math.floor(index);
      place((key) => {
        const from = away(a?.get(key) ?? 0);
        return from + (away(b?.get(key) ?? 0) - from) * part;
      }, live);
    },
    [away, history, place],
  );

  const step = () => {
    const [a, b] = strip.current?.children ?? [];
    return a && b ? (b as HTMLElement).offsetLeft - (a as HTMLElement).offsetLeft : 1;
  };
  const follow = () => {
    const el = strip.current;
    if (!el || last < 0) return;
    pos.current = Math.max(0, Math.min(last, el.scrollLeft / step()));
    const quiet = silent.current;
    silent.current = false;
    if (!quiet) {
      setAsk(null);
      placeAt(pos.current, true);
    }
    setCentre(Math.round(pos.current));
  };
  const roll = (index: number) => {
    const el = strip.current;
    if (!el) return;
    haptic('tap');
    el.scrollTo({ left: index * step(), behavior: calm() ? 'instant' : 'smooth' });
  };

  // A new entry or payment: the strip stands at today again and everyone glides to their new place.
  const known = useRef<typeof history>(undefined);
  useLayoutEffect(() => {
    const el = strip.current;
    if (known.current !== history) {
      known.current = history;
      pos.current = last;
      if (el) {
        silent.current = true;
        el.scrollTo({ left: el.scrollWidth, behavior: 'instant' });
      }
      setCentre(last);
      setAsk(null);
      setPull(null);
      // A question or a pull belonged to the state before, so it must not count again.
      placeAt(last, false);
      return;
    }
    if (pull) {
      const balances = preview(allocatePayment(own(pull.key), pull.raw));
      place((key) => away(balances.get(key) ?? 0), true);
    } else if (ask) {
      const balances = preview(ask.payments);
      place((key) => away(balances.get(key) ?? 0), false);
    } else placeAt(pos.current, false);
  }, [ask, away, history, last, own, place, placeAt, preview, pull]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const cancel = () => {
    setPull(null);
    setAsk(null);
  };
  const propose = (payments: Transfer[]) => {
    haptic('tap');
    setPull(null);
    setAsk({ payments, snapshot: financeStore.get() });
  };

  const onDown = (key: string) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    skipClick.current = false;
    grip.current = { id: e.pointerId, y: e.clientY, away: Math.abs(away(history.at(-1)?.balances.get(key) ?? 0)), moved: false };
  };
  const onMove = (key: string) => (e: PointerEvent<HTMLButtonElement>) => {
    const g = grip.current;
    if (g?.id !== e.pointerId) return;
    const up = g.y - e.clientY;
    if (!g.moved && Math.abs(up) < PULL_START) return;
    g.moved = true;
    const total = own(key).reduce((sum, transfer) => sum + transfer.cents, 0);
    const ratio = Math.max(0, Math.min(1, up / g.away));
    const cents = pulledCents(total, ratio);
    if (cents === total && pull && pull.cents !== total) haptic('tap');
    setAsk(null);
    setPull({ key, raw: cents === total ? total : Math.round(total * ratio), cents });
  };
  const onUp = (key: string) => (e: PointerEvent<HTMLButtonElement>) => {
    const g = grip.current;
    if (g?.id !== e.pointerId) return;
    grip.current = null;
    if (!g.moved) return;
    skipClick.current = true;
    if (e.type === 'pointerup' && pull?.cents) propose(allocatePayment(own(key), pull.cents));
    else cancel();
  };

  const balances =
    pull && pull.cents
      ? preview(allocatePayment(own(pull.key), pull.cents))
      : ask
        ? preview(ask.payments)
        : (history[at]?.balances ?? NOBODY);
  const even = people.every(({ key }) => !balances.get(key));
  const name = (person: Transfer['from']) => people.find((p) => p.key === personKey(person))?.member.name ?? person.name;
  const listOf = (payments: readonly Transfer[]) =>
    new Intl.ListFormat(locale(), { type: 'conjunction' }).format(payments.map(({ to, cents }) => `${name(to)} ${money(cents)}`));

  const sign = useLifeSign(people.length > 0 && now, () => ({
    i: Math.floor(Math.random() * people.length),
    move: Math.random() < 0.5 ? 'hop' : 'turn',
  }));

  return (
    <>
      <div ref={stageRef} className={`fin-stage${even ? ' is-even' : ''}`} style={{ '--n': Math.max(1, people.length) } as CSSProperties}>
        <span className="fin-zero" aria-hidden />
        {people.map(({ key, member }, i) => {
          const cents = balances.get(key) ?? 0;
          const debts = now && !readOnly && !ask ? own(key) : [];
          const text = cents > 0 ? t('finance.lineGets') : cents < 0 ? t('finance.lineGives') : t('finance.settled');
          const head = <Avatar member={member} size={HEAD} ring={false} />;
          const className = `fin-head${sign?.i === i ? ` is-${sign.move}` : ''}`;
          return (
            <div
              key={key}
              data-i={i}
              className={`fin-person${filter && !filter.has(key) ? ' is-aside' : ''}${pull?.key === key ? ' is-pulled' : ''}`}
              style={{ '--c': member.color } as CSSProperties}
            >
              <span className="fin-stem" aria-hidden />
              {debts.length ? (
                <button
                  type="button"
                  className={`${className} can-pull`}
                  aria-label={t('finance.settleHead', { name: member.name, list: listOf(debts) })}
                  onPointerDown={onDown(key)}
                  onPointerMove={onMove(key)}
                  onPointerUp={onUp(key)}
                  onPointerCancel={onUp(key)}
                  onClick={() => {
                    if (skipClick.current) skipClick.current = false;
                    else propose(debts);
                  }}
                >
                  {head}
                </button>
              ) : (
                <span className={className}>{head}</span>
              )}
              <span className={`fin-stand${cents < 0 ? ' is-above' : ''}`}>
                <strong>{member.name}</strong>
                {cents !== 0 && <b className="fin-amount-lg">{money(Math.abs(cents))}</b>}
                <span>{text}</span>
              </span>
            </div>
          );
        })}
      </div>

      {last >= 0 && (
        <div
          ref={strip}
          className="fin-strip"
          role="group"
          aria-label={t('finance.transactions')}
          onScroll={() => {
            cancelAnimationFrame(frame.current);
            frame.current = requestAnimationFrame(follow);
          }}
        >
          {history.map(({ entry }, i) => {
            const payer = people.find((p) => p.key === personKey(entry.payer))?.member;
            return (
              <button
                key={entry.id}
                type="button"
                className={`fin-entry${i === at ? ' on' : ''}`}
                style={{ '--c': payer?.color } as CSSProperties}
                aria-current={i === at || undefined}
                aria-label={`${entry.title}, ${money(entry.cents)}, ${payer?.name ?? entry.payer.name}, ${compactDate(entry.date)}`}
                onFocus={(e) => {
                  if (i !== at && e.currentTarget.matches(':focus-visible')) roll(i);
                }}
                onClick={() => (i === at && !readOnly ? onOpenEntry(entry) : roll(i))}
              >
                {payer && <Avatar member={payer} size={30} ring={false} />}
                <span>
                  <strong>{entry.title}</strong>
                  <span className="muted">{money(entry.cents)}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="fin-say" aria-live="polite">
        {ask ? (
          <>
            <strong>{t('finance.settleAsk', { name: name(ask.payments[0].from), list: listOf(ask.payments) })}</strong>
            <button type="button" className="btn primary" onClick={() => onSettle(ask.payments, ask.snapshot)}>
              {t('finance.settleYes')}
            </button>
            {ask.payments.length === 1 && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const [proposal] = ask.payments;
                  cancel();
                  onEditPayment(proposal);
                }}
              >
                {t('finance.settleChange')}
              </button>
            )}
            <button type="button" className="btn" onClick={cancel}>
              {t('finance.settleNo')}
            </button>
          </>
        ) : pull ? (
          <strong>
            {pull.cents
              ? t('finance.gives', { name: name(own(pull.key)[0].from), list: listOf(allocatePayment(own(pull.key), pull.cents)) })
              : t('finance.pullHint')}
          </strong>
        ) : last < 0 ? (
          <span className="muted">{t('finance.groupNoEntries')}</span>
        ) : !now ? (
          <>
            <span className="muted">
              {t('finance.standAfter', { title: history[at].entry.title, date: compactDate(history[at].entry.date) })}
            </span>
            <button type="button" className="btn" onClick={() => roll(last)}>
              {t('common.today')}
            </button>
          </>
        ) : (
          <>
            {transfers.map((transfer, i) => {
              const label = t('finance.gives', { name: name(transfer.from), list: listOf([transfer]) });
              return readOnly ? (
                <strong key={i}>{label}</strong>
              ) : (
                <button key={i} type="button" className="btn fin-give" onClick={() => propose([transfer])}>
                  {label}
                </button>
              );
            })}
            {!transfers.length && <strong>{t(card.transfers.length ? 'finance.filteredSettled' : 'finance.allSettled')}</strong>}
            {!readOnly && people.length > 1 && (
              <button type="button" className="btn fin-quiet" onClick={() => onEditPayment()}>
                {t('finance.otherPayment')}
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}

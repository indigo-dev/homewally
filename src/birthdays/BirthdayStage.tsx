import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { addPastGift, giftAccess, lifeYears, upcomingCelebration, type UpcomingBirthday } from '../lib/birthdays';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { useLifeSign } from '../lib/useLifeSign';
import type { PetLookupEntry } from '../modules/petLookup';
import { useStore } from '../store';
import type { Member } from '../types';
import { BirthdayCandles } from './BirthdayCandles';
import { countdownLabel, formatCelebrationDate } from './format';

const NONE: ReadonlySet<number> = new Set();
/** time until all candles have gone out one after the other */
const BLOW_MS = 600;
/** Now and then the last candle does not want to stay out. */
const CHEEKY = 0.3;

/** One person and all their birthdays so far, as a row of candles. */
export function BirthdayStage({
  item,
  member,
  pet,
  today,
  blown,
  initialAge,
  onBlown,
  onOpen,
  onAddGift,
  onSaved,
}: {
  item: UpcomingBirthday;
  member?: Member;
  pet?: PetLookupEntry;
  today: Date;
  /** the candles of today were already blown out */
  blown: boolean;
  /** start at this year of life instead of the new one */
  initialAge?: number;
  onBlown: (blown: boolean) => void;
  onOpen: () => void;
  onAddGift: (title: string) => void;
  onSaved: (message: string) => void;
}) {
  const { deviceMemberId, settings } = useStore();
  const { birthday, isToday, age } = item;
  const years = lifeYears(birthday, today);
  const n = years.length;
  const newest = n - 1;
  const startAt = () => {
    const at = initialAge ? years.findIndex((y) => y.age === initialAge) : -1;
    return at < 0 ? newest : at;
  };
  const startOut = () => (blown ? new Set(years.keys()) : NONE);
  const [picked, setPicked] = useState(startAt);
  const [out, setOut] = useState<ReadonlySet<number>>(startOut);
  const [draft, setDraft] = useState('');
  // The candles stay mounted from one person to the next, so that they can move over. Everything else starts afresh.
  const subject = `${birthday.id}:${item.date.getTime()}:${initialAge ?? ''}`;
  const [shown, setShown] = useState(subject);
  if (shown !== subject) {
    setShown(subject);
    setPicked(startAt);
    setOut(startOut);
    setDraft('');
  }
  const selected = Math.min(picked, newest);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    },
    [subject],
  );
  const spark = useLifeSign(!isToday, () => true) === true;

  const allOut = isToday && out.size >= n;
  const year = years[selected];
  const isNew = selected === newest;
  const access = giftAccess(birthday, deviceMemberId);
  const gifts = birthday.gifts ?? [];
  const ready = gifts.filter((g) => g.status !== 'idea').length;
  const party = upcomingCelebration(birthday, today);

  const blow = (indexes: number[]) => {
    const next = new Set([...out, ...indexes]);
    setOut(next);
    if (next.size < n) return;
    playSound('todoDone');
    haptic('match');
    onBlown(true);
    if (settings.surprises && Math.random() < CHEEKY)
      timers.current.push(
        setTimeout(() => {
          setOut(new Set([...next].filter((i) => i !== newest)));
          onBlown(false);
        }, 1800),
      );
  };
  const blowAll = () => {
    const left = years.map((_, i) => i).filter((i) => !out.has(i));
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return blow(left);
    left.forEach((_, k) => {
      const part = left.slice(0, k + 1);
      timers.current.push(
        setTimeout(() => (k === left.length - 1 ? blow(left) : setOut((o) => new Set([...o, ...part]))), (k * BLOW_MS) / left.length),
      );
    });
  };
  const relight = () => {
    setOut(NONE);
    setPicked(newest);
    onBlown(false);
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    if (isNew) onAddGift(draft);
    else addPastGift(birthday.id, year.year!, draft);
    setDraft('');
    playSound('shopPop');
    haptic('tap');
    onSaved(t(isNew ? 'birthdays.ideaSaved' : 'birthdays.memorySaved'));
  };

  const yearTitle = isNew
    ? age === undefined
      ? t('birthdays.nextOne')
      : t('birthdays.newYear', { age })
    : t('birthdays.lifeYear', { age: year.age!, year: year.year! });
  const yearText = !isNew
    ? year.gifts.length
      ? year.gifts.join(', ')
      : t('birthdays.noMemory')
    : access === 'hidden'
      ? t('birthdays.giftsSecret')
      : access === 'covered'
        ? t('birthdays.giftsCovered')
        : gifts.length
          ? `${t('birthdays.giftCount', { n: gifts.length })}${ready ? ` · ${t('birthdays.giftsReady', { n: ready })}` : ''}`
          : t('birthdays.noGifts');
  const burning = isToday && !allOut;

  return (
    <section className={`bday-stage ${isToday ? 'today' : ''}`} aria-label={birthday.name}>
      <header className="bday-stage-head">
        {member ? (
          <Avatar member={member} size={52} ring={false} />
        ) : (
          <span className="bday-hero-orb" aria-hidden>
            {pet?.icon ?? '🎂'}
          </span>
        )}
        <div className="bday-stage-who">
          <h2 className="bday-hero-name">
            {birthday.name}
            {age !== undefined && ` ${t('birthdays.turnsAge', { age })}`}
          </h2>
          <span className="muted">
            {fmt(item.date, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              ...(item.date.getFullYear() !== today.getFullYear() ? { year: 'numeric' as const } : {}),
            })}
          </span>
        </div>
        <strong className="bday-hero-count">{countdownLabel(item.daysUntil)}</strong>
      </header>

      <BirthdayCandles
        years={years}
        color={member?.color}
        selected={selected}
        lit={isToday}
        out={out}
        spark={spark}
        label={t('birthdays.candles', { n })}
        valueText={`${yearTitle}: ${yearText}`}
        onSelect={(index) => {
          setPicked(index);
          setDraft('');
        }}
        onBlow={blow}
      />

      <div className="bday-year-info">
        <div className="bday-year-text" aria-live="polite">
          <strong>
            {burning ? t('birthdays.heroToday') : allOut && isNew ? t('birthdays.wishes', { name: birthday.name }) : yearTitle}
          </strong>
          <span className="muted">{burning ? t('birthdays.blowHint') : yearText}</span>
        </div>
        {burning ? (
          <button type="button" className="btn primary" onClick={blowAll}>
            {t('birthdays.blow')}
          </button>
        ) : (
          (!isNew || access !== 'hidden') && (
            <form className="bday-quick" onSubmit={save}>
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t(isNew ? 'birthdays.giftPlaceholder' : 'birthdays.memoryPlaceholder')}
                aria-label={t(isNew ? 'birthdays.giftPlaceholder' : 'birthdays.memoryPlaceholder')}
              />
              <button type="submit" className="btn" disabled={!draft.trim()}>
                {t('common.add')}
              </button>
            </form>
          )
        )}
      </div>

      <footer className="bday-stage-foot">
        <span className="muted">
          {party
            ? [t('birthdays.celebrationHeading'), formatCelebrationDate(party.date), party.startTime, party.location]
                .filter(Boolean)
                .join(' · ')
            : birthday.notes}
        </span>
        {allOut && (
          <button type="button" className="btn ghost" onClick={relight}>
            {t('birthdays.relight')}
          </button>
        )}
        <button type="button" className="btn" onClick={onOpen}>
          {t(access === 'hidden' ? 'birthdays.details' : 'birthdays.giftsAndDetails')}
        </button>
      </footer>
    </section>
  );
}

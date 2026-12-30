import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { birthdaysInYearByDay, type Birthday } from '../lib/birthdays';
import { contrastInk } from '../lib/colors';
import { addDays, fmt, isSameDay, startOfDay, startOfWeek, weekdayNames } from '../lib/dates';
import { haptic } from '../lib/haptics';
import type { PetLookupEntry } from '../modules/petLookup';
import type { Member } from '../types';

const MONTHS = Array.from({ length: 12 }, (_, m) => m);
const tint = (member?: Member) => (member ? ({ '--c': member.color, '--c-ink': contrastInk(member.color) } as CSSProperties) : undefined);

/**
 * The year as one movement: the list snaps to a mark in its middle, and the calendar shows where in the year that
 * birthday is. Tapping a month moves the list there.
 */
export function BirthdayYear({
  year,
  today,
  weekStartsOn,
  birthdays,
  memberById,
  petById,
  onYearChange,
  onSelectBirthday,
}: {
  year: number;
  today: Date;
  weekStartsOn: 0 | 1;
  birthdays: readonly Birthday[];
  memberById: ReadonlyMap<string, Member>;
  petById: ReadonlyMap<string, PetLookupEntry>;
  onYearChange: (year: number) => void;
  onSelectBirthday: (id: string) => void;
}) {
  const byDay = useMemo(() => birthdaysInYearByDay(birthdays, year), [birthdays, year]);
  const weekdays = useMemo(() => weekdayNames(weekStartsOn, 'narrow'), [weekStartsOn]);
  const currentYear = today.getFullYear();
  const entries = useMemo(
    () =>
      [...byDay]
        .flatMap(([key, list]) => {
          const [y, m, d] = key.split('-').map(Number);
          const date = new Date(y, m - 1, d);
          return list.map(({ birthday, age }) => ({ date, birthday, age, isPast: date < startOfDay(today) }));
        })
        .sort((a, b) => a.date.getTime() - b.date.getTime() || a.birthday.name.localeCompare(b.birthday.name)),
    [byDay, today],
  );

  const wheel = useRef<HTMLUListElement>(null);
  const frame = useRef(0);
  const [centre, setCentre] = useState(0);
  const at = Math.min(centre, entries.length - 1);
  const focus = entries.at(at);
  const focusMember = focus?.birthday.memberId ? memberById.get(focus.birthday.memberId) : undefined;

  /** Rows shrink with their distance from the mark. Written straight to the elements, so that scrolling renders nothing. */
  const follow = useCallback(() => {
    const el = wheel.current;
    const rows = el?.children;
    if (!el || !rows?.length) return;
    const step = (rows[0] as HTMLElement).offsetHeight;
    const pos = el.scrollTop / step;
    for (let i = 0; i < rows.length; i++) {
      const away = Math.min(1, Math.abs(pos - i) / 3);
      (rows[i] as HTMLElement).style.setProperty('--away', away.toFixed(2));
    }
    setCentre(Math.max(0, Math.min(rows.length - 1, Math.round(pos))));
  }, []);
  const roll = useCallback((index: number, smooth = true) => {
    const el = wheel.current;
    const row = el?.children[0] as HTMLElement | undefined;
    if (!el || !row) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: index * row.offsetHeight, behavior: smooth && !calm ? 'smooth' : 'instant' });
  }, []);

  // Opening rolls from January to the next birthday; another year keeps the person in the mark.
  const kept = useRef<string>(undefined);
  useLayoutEffect(() => {
    const same = kept.current ? entries.findIndex((e) => e.birthday.id === kept.current) : -1;
    if (same >= 0) roll(same, false);
    else
      roll(
        Math.max(
          0,
          entries.findIndex((e) => !e.isPast),
        ),
      );
    follow();
  }, [entries, follow, roll]);
  useEffect(() => {
    kept.current = focus?.birthday.id;
  }, [focus]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const goYear = (to: number) => {
    haptic('tap');
    onYearChange(to);
  };
  const goMonth = (m: number) => {
    haptic('tap');
    // Another tap on the same month moves on to its next birthday.
    const next = focus?.date.getMonth() === m && entries[at + 1]?.date.getMonth() === m ? at + 1 : -1;
    roll(next >= 0 ? next : entries.findIndex((e) => e.date.getMonth() === m));
  };

  return (
    <div className="bday-ycal">
      <div className="bday-ycal-nav">
        <button type="button" className="icon-btn" aria-label={String(year - 1)} onClick={() => goYear(year - 1)}>
          ‹
        </button>
        <strong className="bday-ycal-year">{year}</strong>
        <button type="button" className="icon-btn" aria-label={String(year + 1)} onClick={() => goYear(year + 1)}>
          ›
        </button>
        {year !== currentYear && (
          <button type="button" className="btn small" onClick={() => goYear(currentYear)}>
            {currentYear}
          </button>
        )}
      </div>

      <div className="bday-ycal-split">
        <div className="bday-wheel" style={tint(focusMember)}>
          <ul
            ref={wheel}
            aria-label={t('birthdays.yearListTitle', { year })}
            onScroll={() => {
              cancelAnimationFrame(frame.current);
              frame.current = requestAnimationFrame(follow);
            }}
          >
            {entries.map(({ date, birthday, age, isPast }, i) => {
              const member = birthday.memberId ? memberById.get(birthday.memberId) : undefined;
              const pet = birthday.petId ? petById.get(birthday.petId) : undefined;
              return (
                <li key={birthday.id}>
                  <button
                    type="button"
                    className={i === at ? 'on' : ''}
                    aria-current={i === at || undefined}
                    onFocus={() => {
                      if (i !== at) roll(i);
                    }}
                    onClick={() => (i === at ? onSelectBirthday(birthday.id) : roll(i))}
                  >
                    {member ? (
                      <Avatar member={member} size={32} ring={false} />
                    ) : (
                      <span className="bday-dot" aria-hidden>
                        {pet?.icon}
                      </span>
                    )}
                    <span className="bday-wheel-main">
                      <strong>{birthday.name}</strong>
                      <span className="muted">
                        {fmt(date, { day: 'numeric', month: 'long' })}
                        {age !== undefined && ` · ${t(isPast ? 'birthdays.turnedAge' : 'birthdays.turnsAge', { age })}`}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="bday-ycal-grid">
          {MONTHS.map((m) => {
            const first = new Date(year, m, 1);
            const start = startOfWeek(first, weekStartsOn);
            const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
            const count = entries.filter((e) => e.date.getMonth() === m).length;
            const here = focus?.date.getMonth() === m;
            const name = fmt(first, { month: 'long' });
            const content = (
              <>
                <strong className="bday-ycal-mhead">{name}</strong>
                <span className="bday-ycal-days" aria-hidden>
                  {weekdays.map((wd, i) => (
                    <span key={`w${i}`} className="bday-ycal-wd">
                      {wd}
                    </span>
                  ))}
                  {(days[35].getMonth() === m ? days : days.slice(0, 35)).map((d, i) => {
                    if (d.getMonth() !== m) return <span key={i} />;
                    const list = byDay.get(`${year}-${m + 1}-${d.getDate()}`);
                    const on = !!list && !!focus && isSameDay(d, focus.date);
                    const whose = on ? focus.birthday : list?.[0].birthday;
                    return (
                      <span
                        key={i}
                        className={`bday-ycal-day ${list ? 'has-bday' : ''} ${on ? 'on' : ''} ${isSameDay(d, today) ? 'today' : ''}`}
                        style={tint(whose?.memberId ? memberById.get(whose.memberId) : undefined)}
                      >
                        {d.getDate()}
                      </span>
                    );
                  })}
                </span>
              </>
            );
            const className = `bday-ycal-month ${here ? 'on' : ''}`;
            return count ? (
              <button
                key={m}
                type="button"
                className={className}
                aria-pressed={here}
                aria-label={`${name}: ${count}`}
                onClick={() => goMonth(m)}
              >
                {content}
              </button>
            ) : (
              <section key={m} className={className} aria-label={name}>
                {content}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

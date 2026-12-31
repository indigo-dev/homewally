import { memo, useLayoutEffect, useMemo, useRef, type CSSProperties, type RefObject } from 'react';
import { useStore } from '../store';
import { Avatar, AvatarStack } from '../components/Avatar';
import { LocalMark } from '../components/Icon';
import { t } from '../i18n';
import { fitLane, type WeekDay } from '../lib/calendarWeek';
import { addDays, dayKey, fmt, fmtHHMM, fmtTime, isoWeek, isSameDay } from '../lib/dates';
import { calm } from '../lib/flight';
import { useSourceData, type SchoolHours } from '../modules/dataSources';
import '../modules/registerDataSources';
import type { CalEvent, Member } from '../types';
import { markClass, membersOf, tint, type ViewProps } from './common';
import { DayWeather } from './DayWeather';
import { OPEN_HEAD, peopleBand, type TapeWeek } from './tapeWeeks';
import { UNFOLD_EASE, UNFOLD_MS } from './useWeekTape';

/** gutter with the faces; the same as `--ov-gutter` in overview.css */
const GUTTER = 60;
/** the other days while one is open */
const SLIM = 48;
const SHARED_H = 28;

/** One thing in a person's row: an appointment or the hours at school. */
type LaneItem = { key: string; routine: boolean; at: number; e?: CalEvent; school?: SchoolHours };

interface Props {
  week: TapeWeek;
  height: number;
  width: number;
  people: Member[];
  day: Date | null;
  today: number;
  onDay: (day: Date | null) => void;
  /** back to the whole month */
  onClose: () => void;
  onEvent: (e: CalEvent) => void;
  onOpen: ViewProps['onOpen'];
  onOpenTimetable?: (memberId: string) => void;
}

/** The unfolded week: a row for each person. Where nothing is written, somebody is free. */
export const OpenWeek = memo(function OpenWeek({
  week,
  height,
  width,
  people,
  day,
  today,
  onDay,
  onClose,
  onEvent,
  onOpen,
  onOpenTimetable,
}: Props) {
  const { settings, memberById } = useStore();
  const { start, plan } = week;
  const { data: weather, feed: weatherFeed } = useSourceData('weather');
  const { data: school, feed: schoolFeed } = useSourceData('school', { from: start, days: 7 });
  const wx = useMemo(() => new Map(weather?.days.map((d) => [d.date, d])), [weather]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(start, i)), [start]);
  // before anybody is entered the week is one list for all
  const rows: (Member | null)[] = people.length ? people : [null];
  const solo = rows.length === 1;

  const openCol = day ? days.findIndex((d) => isSameDay(d, day)) : -1;
  const inner = Math.max(0, width - GUTTER);
  const widths = days.map((_, i) => (openCol < 0 ? inner / 7 : i === openCol ? inner - 6 * SLIM : SLIM));
  const ref = useRef<HTMLDivElement>(null);
  useColumnMotion(ref, openCol, inner);

  // what concerns everybody gets a line of its own above the people
  const sharedOf = (d: WeekDay) => (solo ? [] : d.main.filter((e) => e.memberIds.length === 0));
  const sharedRows = Math.min(2, Math.max(0, ...plan.days.map((d) => sharedOf(d).length)));
  const laneH = (height - OPEN_HEAD - sharedRows * SHARED_H - 6) / rows.length;

  const lane = (d: WeekDay, i: number, m: Member | null): LaneItem[] => {
    const hours = settings.showSchoolInCalendar ? school?.get(dayKey(days[i]))?.find((s) => s.memberId === m?.id) : undefined;
    const items: LaneItem[] = d.main
      .filter((e) => !m || e.memberIds.includes(m.id) || (solo && e.memberIds.length === 0))
      .map((e) => ({ key: e.key, routine: plan.routine.has(e.key), at: e.allDay ? 0 : e.start.getTime(), e }));
    if (hours) {
      const [h, min] = hours.start.split(':').map(Number);
      items.push({ key: `school:${hours.memberId}`, routine: true, at: new Date(days[i]).setHours(h, min), school: hours });
    }
    return items.sort((a, b) => a.at - b.at);
  };

  return (
    <div
      ref={ref}
      className={`ov-row month-row is-open ${solo ? 'is-solo' : ''}`}
      style={
        {
          height,
          gridTemplateColumns: `${GUTTER}px ${widths.map((w) => `${w}px`).join(' ')}`,
          '--ov-lane': `${laneH}px`,
          '--ov-shared': `${sharedRows * SHARED_H}px`,
          '--ov-head': `${OPEN_HEAD}px`,
        } as CSSProperties
      }
    >
      <div className="ov-gutter">
        {weatherFeed}
        {settings.showSchoolInCalendar && schoolFeed}
        <button
          type="button"
          className="ov-kw"
          onClick={onClose}
          aria-expanded
          aria-label={t('calendar.wholeMonth', { week: isoWeek(start) })}
        >
          {t('calendar.weekNo')} {isoWeek(start)}
          <i aria-hidden />
        </button>
        {sharedRows > 0 && <span className="ov-everyone">{t('common.all')}</span>}
        {people.map((m) => (
          <span key={m.id} className="ov-face">
            <Avatar member={m} size={34} ring={false} />
            {laneH >= 62 && <small aria-hidden>{m.name}</small>}
          </span>
        ))}
      </div>
      {plan.days.map((d, i) => {
        const date = days[i];
        const mk = week.marks[i];
        const isOpen = i === openCol;
        const slim = openCol >= 0 && !isOpen;
        const lanes = rows.map((m) => ({ m, items: lane(d, i, m) }));
        const shared = sharedOf(d);
        // Something everybody does together, and nothing else that day: one block across all rows.
        const only = lanes[0]?.items.length === 1 ? lanes[0].items[0].e : undefined;
        const together =
          !solo && only && people.length > 1 && lanes.every(({ items }) => items.length === 1 && items[0].e === only) ? only : undefined;
        // the name of the holidays stands once, on their first day in this week
        const goesOn = !isOpen && i > 0 && openCol < 0 && week.marks[i - 1]?.schoolNames.join() === mk?.schoolNames.join();
        const holiday = [...(mk?.publicNames ?? []), ...(goesOn ? [] : (mk?.schoolNames ?? []))].join(' · ');
        const cls = `ov-day month-cell ${date.getTime() === today ? 'today' : ''} ${date.getTime() < today ? 'past' : ''} ${isOpen ? 'on' : ''} ${slim ? 'slim' : ''} ${markClass(mk)}`;
        return (
          <div key={i} className={cls} data-at={date.getTime()} onClick={() => onDay(isOpen ? null : date)}>
            <div className="ov-head">
              <button
                type="button"
                className="ov-date"
                aria-expanded={isOpen}
                aria-label={[fmt(date, { dateStyle: 'full' }), t('calendar.count', { n: d.main.length }), holiday]
                  .filter(Boolean)
                  .join(' · ')}
              >
                {!slim && <span className="ov-wd">{fmt(date, { weekday: isOpen ? 'long' : 'short' })}</span>}
                <span className="month-dn">{date.getDate()}</span>
              </button>
              {!slim && <DayWeather day={wx.get(dayKey(date))} />}
              {!slim && holiday && (
                <span className={`hol-label ${mk?.publicNames.length ? '' : 'school'}`} title={holiday}>
                  {holiday}
                </span>
              )}
              {!slim && !isOpen && d.aside.length > 0 && (
                <span className="ov-plus" title={t('calendar.asideCount', { n: d.aside.length })}>
                  +{d.aside.length}
                </span>
              )}
              {isOpen && (
                <button
                  type="button"
                  className="btn ov-hours"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    onOpen('day', date);
                  }}
                >
                  {t('calendar.views.hours')}
                </button>
              )}
            </div>
            <div className="ov-body">
              {sharedRows > 0 && (
                <div className="ov-shared">
                  {slim
                    ? shared.length > 0 && <i className="ov-dot" />
                    : shared.slice(0, sharedRows).map((e) => <SharedChip key={e.key} e={e} onEvent={onEvent} />)}
                </div>
              )}
              {together && !slim ? (
                <button
                  type="button"
                  className="ov-chip ov-together"
                  style={{ background: peopleBand(membersOf(together, memberById), 180), height: laneH * people.length - 4 }}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    onEvent(together);
                  }}
                >
                  <ChipText e={together} tall wide={isOpen} />
                </button>
              ) : (
                lanes.map(({ m, items }) => (
                  <div key={m?.id ?? 'all'} className="ov-lane">
                    {slim ? (
                      items
                        .slice(0, 3)
                        .map((it) => <i key={it.key} className={`ov-dot ${it.routine ? 'soft' : ''}`} style={{ background: m?.color }} />)
                    ) : (
                      <Lane
                        items={items}
                        m={m}
                        laneH={laneH}
                        wide={isOpen}
                        solo={solo}
                        onEvent={onEvent}
                        onOpenTimetable={onOpenTimetable}
                      />
                    )}
                  </div>
                ))
              )}
            </div>
            {isOpen && d.aside.length > 0 && (
              <div className="ov-aside" onClick={(ev) => ev.stopPropagation()}>
                <h3>{t('calendar.aside')}</h3>
                {d.aside.map((e) => (
                  <button key={e.key} type="button" className="ov-aside-item" onClick={() => onEvent(e)}>
                    <span>
                      {!e.allDay && <small>{fmtTime(e.start)}</small>} {e.title}
                    </span>
                    <AvatarStack members={membersOf(e, memberById)} size={22} />
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
});

function SharedChip({ e, onEvent }: { e: CalEvent; onEvent: (e: CalEvent) => void }) {
  return (
    <button
      type="button"
      className={`ov-chip ov-shared-chip ${e.birthdayId ? 'birthday' : ''}`}
      onClick={(ev) => {
        ev.stopPropagation();
        onEvent(e);
      }}
    >
      {e.birthdayId && <span aria-hidden>🎂 </span>}
      {!e.allDay && <small>{fmtTime(e.start)} </small>}
      {e.title}
    </button>
  );
}

function ChipText({ e, tall, tight, wide }: { e: CalEvent; tall: boolean; tight?: boolean; wide: boolean }) {
  const time = e.allDay ? '' : wide ? `${fmtTime(e.start)} – ${fmtTime(e.end)}` : fmtTime(e.start);
  return (
    <>
      {!tall && time && <small>{time} </small>}
      <span className={`ov-title ${tight ? 'tight' : ''}`}>
        {e.localId && <LocalMark title={t('calendar.local.badge')} />}
        {e.title}
      </span>
      {tall && time && <small>{time}</small>}
      {tall && wide && e.location && <small>📍 {e.location}</small>}
    </>
  );
}

interface LaneProps {
  items: LaneItem[];
  m: Member | null;
  laneH: number;
  wide: boolean;
  solo: boolean;
  onEvent: (e: CalEvent) => void;
  onOpenTimetable?: (memberId: string) => void;
}

function Lane({ items, m, laneH, wide, solo, onEvent, onOpenTimetable }: LaneProps) {
  // side by side in the open day, one below the other in the week
  const across = wide && !solo;
  const room = across ? 5 : Math.max(1, Math.floor((laneH - 4) / 25));
  const { shown, more } = fitLane(items, items.length > room ? Math.max(1, room - (across ? 0 : 1)) : room);
  const each = across ? laneH : solo ? 48 : laneH / Math.max(1, shown.length + (more ? 0.7 : 0));
  return (
    <>
      {shown.map(({ key, routine, e, school }) => (
        <button
          key={key}
          type="button"
          className={`ov-chip ${routine ? 'routine' : ''} ${each < 42 ? 'line' : ''}`}
          style={{ background: tint(m?.color ?? 'var(--accent)', routine ? 11 : 36) }}
          onClick={(ev) => {
            ev.stopPropagation();
            if (e) onEvent(e);
            else if (m) onOpenTimetable?.(m.id);
          }}
        >
          {e ? (
            <ChipText e={e} tall={each >= 42} tight={each >= 42 && each < 64} wide={wide} />
          ) : (
            school && (
              <>
                {each < 42 && <small>{fmtHHMM(school.start)} </small>}
                <span className="ov-title">{t('dashboard.school')}</span>
                {each >= 42 && (
                  <small>
                    {wide ? `${fmtHHMM(school.start)} – ${fmtHHMM(school.end)}` : t('calendar.until', { time: fmtHHMM(school.end) })}
                  </small>
                )}
              </>
            )
          )}
        </button>
      ))}
      {more > 0 && <span className="ov-more">+{more}</span>}
    </>
  );
}

/** The other days slide aside (transform only) and uncover the one that opens. */
function useColumnMotion(ref: RefObject<HTMLDivElement | null>, openCol: number, inner: number) {
  const last = useRef(openCol);
  useLayoutEffect(() => {
    const before = last.current;
    last.current = openCol;
    const row = ref.current;
    if (!row || before === openCol || calm()) return;
    const left = (col: number, i: number) => (col < 0 ? (inner / 7) * i : i <= col ? SLIM * i : inner - SLIM * (7 - i));
    const cells = row.querySelectorAll<HTMLElement>(':scope > .ov-day');
    row.classList.add('is-sliding');
    const running = [...cells].flatMap((cell, i) => {
      const dx = left(before, i) - left(openCol, i);
      const timing = { duration: UNFOLD_MS, easing: UNFOLD_EASE };
      const out = [cell.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], timing)];
      const body = cell.querySelector('.ov-body');
      if (body && i === openCol) out.push(body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }));
      return out;
    });
    void Promise.allSettled(running.map((a) => a.finished)).then(() => row.classList.remove('is-sliding'));
    return () => running.forEach((a) => a.cancel());
  }, [ref, openCol, inner]);
}

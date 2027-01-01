import type { CalEvent, Member } from '../../types';
import { useStore } from '../../store';
import { agendaDay } from '../../lib/agendaDay';
import { addDays, fmt, startOfDay } from '../../lib/dates';
import { AvatarStack } from '../../components/Avatar';
import { Icon, LocalMark } from '../../components/Icon';
import { Head, hhmm, stop, useDash, type WidgetProps } from './shared';
import { useMinute } from '../../lib/clock';
import { t } from '../../i18n';
import { CalendarPreview } from './CalendarPreview';

/** Tomorrow is only an outlook. */
const TOMORROW_ROWS = 4;
/** The days after fill what is left of a tall widget. */
const LATER_DAYS = 5;
const LATER_ROWS = 3;

function Title({ e }: { e: CalEvent }) {
  return (
    <>
      {e.birthdayId && (
        <span className="bday-mark" aria-hidden>
          🎂
        </span>
      )}
      {e.localId && <LocalMark title={t('calendar.local.badge')} />}
      {e.title}
    </>
  );
}

const people = (e: CalEvent, byId: Map<string, Member>) => e.memberIds.flatMap((id) => byId.get(id) ?? []);

function EventRow({ e, now, byId }: { e: CalEvent; now: Date; byId: Map<string, Member> }) {
  const running = !e.allDay && e.start <= now && e.end > now;
  return (
    <div className={`dw-event ${running ? 'running' : ''}`}>
      <span className={`dw-event-time ${e.allDay ? 'all-day' : ''}`}>
        {e.allDay ? t('common.allDay') : running ? t('dashboard.now') : hhmm(e.start)}
      </span>
      <span className="dw-event-title">
        <Title e={e} />
      </span>
      <AvatarStack members={people(e, byId)} size={20} />
    </div>
  );
}

/** The one appointment that matters now, readable from across the room. */
function NextEvent({ e, now, byId }: { e: CalEvent; now: Date; byId: Map<string, Member> }) {
  const running = e.start <= now;
  return (
    <div className="dw-event dw-next">
      <span className="dw-next-main">
        <span className="dw-next-when">
          {running
            ? `${t('dashboard.now')} · ${t('dashboard.until', { time: hhmm(e.end) })}`
            : `${t('dashboard.nextUp')} · ${hhmm(e.start)}`}
        </span>
        <strong className="dw-next-title">
          <Title e={e} />
        </strong>
      </span>
      <AvatarStack members={people(e, byId)} size={28} />
    </div>
  );
}

export function EventsWidget({ size }: WidgetProps) {
  const { events, eventsStale, preview } = useDash();
  const now = useMinute();
  const { memberById } = useStore();
  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);
  const todays = events.filter((e) => e.end > now && e.start < tomorrow);
  const tomorrows = events.filter((e) => e.start < addDays(tomorrow, 1) && e.end > tomorrow);
  const current = agendaDay(todays, now);
  const outlook = agendaDay(tomorrows);
  const tomorrowLabel = t('dashboard.tomorrowDay', { day: fmt(tomorrow, { weekday: 'long' }) });
  const row = (e: CalEvent) => <EventRow key={e.key} e={e} now={now} byId={memberById} />;

  const restLine = (parts: string[], count: number, openAll: () => void) =>
    count > 0 && (
      <button
        type="button"
        className="dw-tasks"
        data-count={count}
        disabled={!!preview}
        onClick={(e) => {
          stop(e);
          openAll();
        }}
      >
        <Icon name="pinboard" />
        <span>{parts.filter(Boolean).join(' · ')}</span>
      </button>
    );

  const fullGroup = (label: string, list: CalEvent[], none: string) => (
    <div className="dw-group">
      <div className="dw-group-label">{label}</div>
      {list.length ? list.map(row) : <div className="dw-none">{none}</div>}
    </div>
  );
  const later = Array.from({ length: LATER_DAYS }, (_, i) => addDays(tomorrow, i + 1)).flatMap((day) => {
    const { rows } = agendaDay(events.filter((e) => e.start < addDays(day, 1) && e.end > day));
    return rows.length ? [{ day, rows }] : [];
  });
  const moreTomorrow = Math.max(0, outlook.rows.length - TOMORROW_ROWS);

  return (
    <div className={`dw-events ${size}`}>
      <Head
        icon="📅"
        iconName="calendar"
        title={t('dashboard.widgets.events.title')}
        meta={
          eventsStale
            ? `⚠ ${t('weather.stale')}`
            : size === 't'
              ? undefined
              : fmt(now, { weekday: 'short', day: 'numeric', month: 'short' })
        }
      />
      <CalendarPreview
        title={t('dashboard.widgets.events.title')}
        layout={size === 'xl' ? 'two-col' : ''}
        full={
          <>
            {fullGroup(t('common.today'), todays, t('dashboard.nothingPlanned'))}
            {fullGroup(tomorrowLabel, tomorrows, t('dashboard.stillFree'))}
          </>
        }
      >
        {(openAll) => (
          <>
            <div className="dw-group">
              {current.next && <NextEvent e={current.next} now={now} byId={memberById} />}
              {current.rows.map(row)}
              {!current.next && !current.rows.length && <div className="dw-none">{t('dashboard.nothingPlanned')}</div>}
              {restLine([t('dashboard.tasksToday', { n: current.tasks.length })], current.tasks.length, openAll)}
            </div>
            <div className="dw-group dw-outlook">
              <div className="dw-group-label">{tomorrowLabel}</div>
              {outlook.rows.length ? (
                outlook.rows.slice(0, TOMORROW_ROWS).map(row)
              ) : (
                <div className="dw-none">{t('dashboard.stillFree')}</div>
              )}
              {restLine(
                [
                  moreTomorrow ? t('dashboard.moreEvents', { n: moreTomorrow }) : '',
                  outlook.tasks.length ? t('dashboard.tasksCount', { n: outlook.tasks.length }) : '',
                ],
                moreTomorrow + outlook.tasks.length,
                openAll,
              )}
            </div>
            {later.map(({ day, rows }) => (
              <div key={day.getTime()} className="dw-group dw-outlook dw-later">
                <div className="dw-group-label">
                  {fmt(day, { weekday: 'long' })}
                  {rows.length > LATER_ROWS && ` · ${t('dashboard.moreEvents', { n: rows.length - LATER_ROWS })}`}
                </div>
                {rows.slice(0, LATER_ROWS).map(row)}
              </div>
            ))}
          </>
        )}
      </CalendarPreview>
    </div>
  );
}

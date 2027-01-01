import { useLayoutEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { nextBirthdayInfo, sortBirthdaysUpcoming, upcomingCelebration, useBirthdays, type Birthday } from '../../lib/birthdays';
import { useToday } from '../../lib/clock';
import { fmt } from '../../lib/dates';
import { Empty, Figure, Head, useDash, type WidgetProps } from './shared';

function daysBadge(days: number): string {
  if (days === 0) return t('birthdays.today');
  if (days === 1) return t('birthdays.tomorrow');
  return t('birthdays.inDaysShort', { n: days });
}

function formatPartyDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return fmt(new Date(y, m - 1, d), { day: 'numeric', month: 'short', year: 'numeric' });
}

export function BirthdaysWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return <BirthdaysView size={size} list={preview.birthdays} now={preview.now} onOpen={() => openModule('birthdays')} />;
  }
  return <BirthdaysLive size={size} />;
}

function BirthdaysLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { birthdays } = useBirthdays();
  const now = useToday();
  return <BirthdaysView size={size} list={birthdays} now={now} onOpen={() => openModule('birthdays')} />;
}

function BirthdaysView({ size, list, now, onOpen }: { size: WidgetProps['size']; list: Birthday[]; now: Date; onOpen: () => void }) {
  const upcoming = sortBirthdaysUpcoming(list, now);
  const rows = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState(0);
  const next = upcoming[0];
  const count = upcoming.filter((u) => u.daysUntil === next.daysUntil).length;
  const single = size === 's' && count === 1;
  const compact = size === 's' || size === 'm';
  useLayoutEffect(() => {
    const el = rows.current;
    if (!el) return;
    const measure = () => {
      const style = getComputedStyle(el);
      const gap = parseFloat(style.rowGap);
      setLimit(Math.floor((el.clientHeight + gap) / (parseFloat(style.gridAutoRows) + gap)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [single, compact, upcoming.length]);
  if (upcoming.length === 0) {
    return (
      <div className={`dw-bday ${size}`}>
        <Head icon="🎂" iconName="birthdays" title={t('dashboard.widgets.birthdays.title')} />
        <Empty action={t('birthdays.addAction')} onAction={onOpen}>
          {t('birthdays.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  if (single) {
    return (
      <div className={`dw-bday s ${next.isToday ? 'today' : ''}`}>
        <Head title={t('dashboard.widgets.birthdays.title')} meta={upcoming.length > 1 ? `+${upcoming.length - 1}` : undefined} />
        <Figure
          over={t(next.isToday ? 'birthdays.today' : 'dashboard.still')}
          value={next.isToday ? '🎂' : next.daysUntil}
          label={
            next.isToday
              ? `${next.birthday.name}${next.age !== undefined ? ` (${next.age})` : ''}`
              : t('birthdays.daysUntilName', { n: next.daysUntil, name: next.birthday.name })
          }
        />
      </div>
    );
  }

  const visible = Math.min(limit, size === 's' ? count : upcoming.length);
  return (
    <div className={`dw-bday ${size}`}>
      <Head title={t('dashboard.widgets.birthdays.title')} meta={visible < upcoming.length ? `+${upcoming.length - visible}` : undefined} />
      <strong className="dw-bday-first">
        {daysBadge(next.daysUntil)} · {count}
      </strong>
      <div className={`dw-bday-list ${compact ? 'compact' : ''}`} ref={rows}>
        {upcoming.slice(0, visible).map((u, index) => {
          const party = upcomingCelebration(u.birthday, now);
          return (
            <div key={u.birthday.id} className={`dw-bday-row ${index < count ? 'today' : ''}`}>
              <div className="dw-bday-row-main">
                <span className="dw-bday-row-name">{u.birthday.name}</span>
                {u.age !== undefined && <small>{u.age}</small>}
                {!compact && (
                  <span className="dw-bday-row-sub muted">
                    {fmt(u.date, { day: 'numeric', month: 'short' })}
                    {party && (size === 't' ? ' 🎉' : ` · 🎉 ${formatPartyDate(party.date)}`)}
                  </span>
                )}
                {index >= count && <span className={`dw-bday-badge ${u.daysUntil <= 7 ? 'soon' : ''}`}>{daysBadge(u.daysUntil)}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BirthdayPersonWidget({ size, widget }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    const target = widget?.birthdayId ? preview.birthdays.find((b) => b.id === widget.birthdayId) : preview.birthdays[0];
    return <BirthdayPersonView size={size} birthday={target ?? null} now={preview.now} onOpen={() => openModule('birthdays')} />;
  }
  return <BirthdayPersonLive size={size} birthdayId={widget?.birthdayId} />;
}

function BirthdayPersonLive({ size, birthdayId }: { size: WidgetProps['size']; birthdayId?: string }) {
  const { openModule } = useDash();
  const { birthdays } = useBirthdays();
  const now = useToday();
  const target = birthdays.find((b) => b.id === birthdayId) ?? null;
  return <BirthdayPersonView size={size} birthday={target} now={now} onOpen={() => openModule('birthdays')} />;
}

function BirthdayPersonView({
  size,
  birthday,
  now,
  onOpen,
}: {
  size: WidgetProps['size'];
  birthday: Birthday | null;
  now: Date;
  onOpen: () => void;
}) {
  if (!birthday) {
    return (
      <div className={`dw-bday dw-bday-person ${size}`}>
        <Head icon="🎂" iconName="birthdays" title={t('dashboard.widgets.birthdayPerson.title')} />
        <Empty action={t('birthdays.openAction')} onAction={onOpen}>
          {t('birthdays.personMissing')}
        </Empty>
      </div>
    );
  }
  const info = nextBirthdayInfo(birthday, now);
  const party = upcomingCelebration(birthday, now);
  if (size === 's')
    return (
      <div className={`dw-bday dw-bday-person s ${info.isToday ? 'today' : ''}`}>
        <Head title={birthday.name} />
        <Figure
          value={info.isToday ? '🎂' : info.daysUntil}
          label={info.isToday ? t('birthdays.today') : t('birthdays.daysUntilPerson', { n: info.daysUntil })}
          foot={
            info.isToday
              ? info.age !== undefined && t('birthdays.turnsAge', { age: info.age })
              : fmt(info.date, { day: 'numeric', month: 'long' })
          }
        />
      </div>
    );
  return (
    <div className={`dw-bday dw-bday-person ${size} ${info.isToday ? 'today' : ''}`}>
      <Head title={birthday.name} />
      <div className="dw-cd-split">
        <div className="dw-cd-main">
          <div className="dw-cd-num">{info.isToday ? '🎂' : info.daysUntil}</div>
          <div className="dw-cd-label">{info.isToday ? t('birthdays.today') : t('birthdays.daysUntilPerson', { n: info.daysUntil })}</div>
        </div>
        <div className="dw-cd-side dw-bday-person-side">
          <div className="dw-bday-person-date">
            {fmt(info.date, { weekday: 'short', day: 'numeric', month: 'long' })}
            {info.age !== undefined && <span className="muted"> · {t('birthdays.turnsAge', { age: info.age })}</span>}
          </div>
          {party && (
            <div className="dw-bday-person-party">
              🎉 {formatPartyDate(party.date)}
              {party.startTime ? ` · ${party.startTime}` : ''}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

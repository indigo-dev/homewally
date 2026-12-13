import { t } from '../../i18n';
import { nextBirthdayInfo, sortBirthdaysUpcoming, useBirthdays, type Birthday } from '../../lib/birthdays';
import { useToday } from '../../lib/clock';
import { fmt } from '../../lib/dates';
import { Empty, Head, useDash, type WidgetProps } from './shared';

function daysBadge(days: number): string {
  if (days === 0) return t('birthdays.today');
  if (days === 1) return t('birthdays.tomorrow');
  return t('birthdays.inDaysShort', { n: days });
}

function formatPartyDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return fmt(new Date(y, m - 1, d), { weekday: 'short', day: 'numeric', month: 'short' });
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

  const next = upcoming[0];

  if (size === 's') {
    return (
      <div className={`dw-bday s ${next.isToday ? 'today' : ''}`}>
        <Head icon="🎂" iconName="birthdays" title={t('dashboard.widgets.birthdays.title')} />
        <div className="dw-cd-main">
          <div className="dw-cd-num">{next.isToday ? '🎂' : next.daysUntil}</div>
          <div className="dw-cd-label">
            {next.isToday
              ? `${next.birthday.name}${next.age !== undefined ? ` (${next.age})` : ''}`
              : t('birthdays.daysUntilName', { n: next.daysUntil, name: next.birthday.name })}
          </div>
        </div>
      </div>
    );
  }

  if (size === 'm') {
    return (
      <div className={`dw-bday m ${next.isToday ? 'today' : ''}`}>
        <Head icon="🎂" iconName="birthdays" title={t('dashboard.widgets.birthdays.title')} meta={upcoming.length} />
        <div className="dw-cd-split">
          <div className="dw-cd-main">
            <div className="dw-cd-num">{next.isToday ? '🎂' : next.daysUntil}</div>
            <div className="dw-cd-label">
              {next.birthday.name}
              {next.age !== undefined && ` · ${next.age}`}
            </div>
          </div>
          <div className="dw-cd-side">
            <div className="dw-group-label">{t('birthdays.upcomingTitle')}</div>
            {upcoming.slice(1, 4).map((u) => (
              <div key={u.birthday.id} className="dw-cd-row">
                <span className="dw-cd-name">
                  {u.birthday.name}
                  {u.age !== undefined && <small className="muted"> ({u.age})</small>}
                </span>
                <span className="dw-cd-when">{daysBadge(u.daysUntil)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const limit = size === 't' ? 5 : 6;
  return (
    <div className={`dw-bday ${size}`}>
      <Head icon="🎂" iconName="birthdays" title={t('dashboard.widgets.birthdays.title')} meta={upcoming.length} />
      <div className="dw-body dw-scroll dw-bday-list">
        {upcoming.slice(0, limit).map((u) => (
          <div key={u.birthday.id} className={`dw-bday-row ${u.isToday ? 'today' : ''}`}>
            <div className="dw-bday-row-main">
              <span className="dw-bday-row-name">
                {u.birthday.name}
                {u.age !== undefined && <small className="muted"> · {u.age}</small>}
              </span>
              <span className="dw-bday-row-sub muted">
                {fmt(u.date, { day: 'numeric', month: 'short' })}
                {u.birthday.celebration && ` · 🎉 ${formatPartyDate(u.birthday.celebration.date)}`}
              </span>
            </div>
            <span className={`dw-bday-badge ${u.isToday ? 'today' : u.daysUntil <= 7 ? 'soon' : ''}`}>{daysBadge(u.daysUntil)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BirthdayPersonWidget({ size, widget }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    const target = preview.birthdays.find((b) => b.id === widget?.birthdayId) ?? preview.birthdays[0];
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
  return (
    <div className={`dw-bday dw-bday-person ${size} ${info.isToday ? 'today' : ''}`}>
      <Head icon="🎂" iconName="birthdays" title={birthday.name} meta={info.isToday ? t('birthdays.today') : undefined} />
      <div className="dw-cd-split">
        <div className="dw-cd-main">
          <div className="dw-cd-num">{info.isToday ? '🎂' : info.daysUntil}</div>
          <div className="dw-cd-label">
            {info.isToday
              ? `${birthday.name}${info.age !== undefined ? ` · ${t('birthdays.turnsAge', { age: info.age })}` : ''}`
              : t('birthdays.daysUntilPerson', { n: info.daysUntil })}
          </div>
        </div>
        {size === 'm' && (
          <div className="dw-cd-side dw-bday-person-side">
            <div className="dw-bday-person-date">
              {fmt(info.date, { weekday: 'short', day: 'numeric', month: 'long' })}
              {info.age !== undefined && <span className="muted"> · {t('birthdays.turnsAge', { age: info.age })}</span>}
            </div>
            {birthday.celebration && (
              <div className="dw-bday-person-party">
                🎉 {formatPartyDate(birthday.celebration.date)}
                {birthday.celebration.startTime ? ` · ${birthday.celebration.startTime}` : ''}
                {birthday.celebration.location ? ` · ${birthday.celebration.location}` : ''}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

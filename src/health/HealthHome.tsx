import { useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { addDays, dayKey } from '../lib/dates';
import { haptic } from '../lib/haptics';
import type { HealthSettings, HealthState } from '../lib/health';
import { careItems, familyCare } from '../lib/healthCare';
import { healthPinStore } from '../lib/healthPin';
import { usePersisted } from '../lib/persisted';
import type { Member } from '../types';
import { CareActions, type CareHandlers } from './CareActions';
import { HealthFigure, figureDots } from './HealthFigure';
import { resetLabel } from './HealthPin';
import { careIcon, careLine, careState, dateLabel } from './wording';

/**
 * The page before any record: the family, and what comes up next. It only knows what was released.
 * Row and figure show the same thing; choosing one lights up the other.
 */
export function HealthHome({
  members,
  state,
  settings,
  today,
  handlers,
  onOpen,
  onEmergency,
}: {
  members: readonly Member[];
  state: HealthState;
  settings: HealthSettings;
  today: Date;
  handlers: CareHandlers;
  onOpen: (id: string) => void;
  onEmergency: (id: string) => void;
}) {
  const pins = usePersisted(healthPinStore);
  const [until, setUntil] = useState<string>();
  const [picked, setPicked] = useState<string>();
  const items = useMemo(() => {
    const ids = new Set(members.map((m) => m.id));
    return careItems(state, settings, today, until || undefined).filter((i) => ids.has(i.memberId));
  }, [members, state, settings, today, until]);
  const rows = useMemo(() => familyCare(items), [items]);
  const selected = rows.find((r) => r.key === picked);
  const emergency = members.filter((m) => state.profiles[m.id]?.emergencyOpen);
  const resets = members.flatMap((m) => (pins[m.id]?.wipeAt ? [{ m, at: pins[m.id].wipeAt! }] : []));

  return (
    <div className="hlth-home">
      <div className="hlth-col">
        <section className="hlth-card hlth-family" aria-label={t('health.family')}>
          {members.map((m) => {
            const mine = rows.filter((r) => r.memberId === m.id);
            const open = items.filter((i) => i.memberId === m.id && i.shared && i.step !== 'calm');
            return (
              <button
                key={m.id}
                type="button"
                className={selected?.memberId === m.id ? 'on' : ''}
                onClick={() => {
                  haptic('tap');
                  onOpen(m.id);
                }}
              >
                <HealthFigure color={m.color} dots={figureDots(open, selected?.item?.id, handlers.isCompleting)} />
                <strong>{m.name}</strong>
                <span className="muted small">{mine.length ? t('health.things', { n: mine.length }) : t('health.allQuiet')}</span>
              </button>
            );
          })}
        </section>
        <section className="hlth-card hlth-emergency-row">
          <div className="hlth-row-text">
            <h3>{t('health.emergency.title')}</h3>
            <span className="muted small">{emergency.length ? t('health.emergency.hint') : t('health.emergency.empty')}</span>
          </div>
          {emergency.length > 0 && (
            <div className="hlth-emergency-people">
              {emergency.map((m) => (
                <button key={m.id} type="button" className="btn" onClick={() => onEmergency(m.id)}>
                  <Avatar member={m} size={28} ring={false} />
                  {m.name}
                </button>
              ))}
            </div>
          )}
        </section>
        {resets.map(({ m, at }) => (
          <p key={m.id} className="hlth-note">
            {t('health.pin.resetNotice', { name: m.name, date: resetLabel(at) })}
          </p>
        ))}
      </div>

      <section className="hlth-card hlth-next">
        <div className="hlth-card-head">
          <h2>{until ? t('health.untilTitle', { date: dateLabel(until) }) : t('health.nextTitle')}</h2>
          {until === undefined ? (
            <button type="button" className="btn" onClick={() => setUntil(dayKey(addDays(today, 180)))}>
              {t('health.beforeTrip')}
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => setUntil(undefined)}>
              {t('common.today')}
            </button>
          )}
        </div>
        {until !== undefined && (
          <label className="hlth-until">
            <span>{t('health.tripDate')}</span>
            <input type="date" min={dayKey(today)} value={until} onChange={(e) => e.target.value && setUntil(e.target.value)} />
          </label>
        )}
        {rows.map((row) => {
          const m = members.find((x) => x.id === row.memberId)!;
          const on = selected?.key === row.key;
          const item = row.item;
          const done = item && handlers.isCompleting(item.id);
          return (
            <div key={row.key} className={`hlth-item ${on ? 'on' : ''} ${done ? 'hw-completing' : ''}`}>
              <button
                type="button"
                className="hlth-row"
                aria-expanded={on}
                onClick={() => {
                  haptic('tap');
                  setPicked(on ? undefined : row.key);
                }}
              >
                <Avatar member={m} size={40} ring={false} />
                <span className="hlth-row-text">
                  <strong>
                    {m.name} · {item ? (item.appointment?.title ?? item.title) : t('health.privateAppointment')}
                  </strong>
                  <span className="muted small">
                    {item && <span aria-hidden>{careIcon(item)} </span>}
                    {item ? careLine(item) : t('health.privateOnlyInside')}
                  </span>
                </span>
                {item && <span className={`hlth-pill is-${item.step}`}>{careState(item, today)}</span>}
              </button>
              {on &&
                (item && !pins[m.id] ? (
                  <CareActions item={item} today={today} handlers={handlers} />
                ) : (
                  <div className="hlth-actions">
                    <button type="button" className="btn" onClick={() => onOpen(m.id)}>
                      {t('health.openArea', { name: m.name })}
                    </button>
                  </div>
                ))}
            </div>
          );
        })}
        <p className="muted small hlth-rest">{rows.length ? t('health.restQuiet') : t('health.nothingDue')}</p>
      </section>
    </div>
  );
}

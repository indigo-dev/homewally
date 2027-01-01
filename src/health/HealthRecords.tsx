import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { t } from '../i18n';
import {
  SPECIALTY_ICON,
  removeHealthDose,
  removeHealthVisit,
  type HealthAppointment,
  type HealthDatePrecision,
  type HealthState,
} from '../lib/health';
import type { CareItem } from '../lib/healthCare';
import { careIcon, careLine, careState, dateLabel, doneLabel } from './wording';

interface Past {
  key: string;
  date: string;
  precision?: HealthDatePrecision;
  /** missing for the only dose: that one is the entry itself */
  remove?: () => void;
}

/** What has already been done, like the stamps in the booklet. A tap on a stamp offers to remove it. */
function Stamps({ title, past, onAdd, addLabel }: { title: string; past: readonly Past[]; onAdd: () => void; addLabel: string }) {
  const [remove, setRemove] = useState<Past>();
  return (
    <div className="hlth-stamps">
      {past.map((p) =>
        p.remove ? (
          <button key={p.key} type="button" className="hlth-stamp" onClick={() => setRemove(p)}>
            {doneLabel(p.date, p.precision)}
          </button>
        ) : (
          <span key={p.key} className="hlth-stamp">
            {doneLabel(p.date, p.precision)}
          </span>
        ),
      )}
      <button type="button" className="hlth-stamp is-add" onClick={onAdd}>
        {addLabel}
      </button>
      {remove && (
        <ConfirmDialog
          title={title}
          confirmLabel={t('common.delete')}
          onClose={() => setRemove(undefined)}
          onConfirm={() => {
            remove.remove?.();
            setRemove(undefined);
          }}
        >
          <p>{t('health.confirmDeleteEntry', { name: doneLabel(remove.date, remove.precision) })}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function Record({
  item,
  today,
  past,
  onEdit,
  onVisited,
}: {
  item: CareItem;
  today: Date;
  past: readonly Past[];
  onEdit: () => void;
  onVisited: () => void;
}) {
  const notes = item.checkup?.notes ?? item.vaccine?.notes;
  return (
    <article className="hlth-card hlth-record">
      <button type="button" className="hlth-row" onClick={onEdit}>
        <span className="hw-tile hw-tile--sm hw-tile--obj" aria-hidden>
          {careIcon(item)}
        </span>
        <span className="hlth-row-text">
          <strong>{item.title}</strong>
          <span className="muted small">
            {item.appointment
              ? careLine(item)
              : [
                  item.next && t('health.nextTime', { date: dateLabel(item.next) }),
                  item.checkup && t('health.everyMonths', { n: item.checkup.intervalMonths }),
                ]
                  .filter(Boolean)
                  .join(' · ') || t('health.noFollowUp')}
          </span>
        </span>
        <span className={`hlth-pill is-${item.step}`}>{careState(item, today)}</span>
      </button>
      {notes && <p className="hlth-notes">{notes}</p>}
      <Stamps
        title={item.title}
        past={past}
        onAdd={onVisited}
        addLabel={item.icon === 'vaccine' ? t('health.addDose') : t('health.addVisit')}
      />
    </article>
  );
}

export function VaccineRecords({
  items,
  today,
  onEdit,
  onVisited,
}: {
  items: readonly CareItem[];
  today: Date;
  onEdit: (item: CareItem) => void;
  onVisited: (item: CareItem) => void;
}) {
  const list = items.filter((i) => i.vaccine);
  if (!list.length)
    return (
      <div className="hlth-empty">
        <span className="hlth-empty-orb" aria-hidden>
          💉
        </span>
        <h3>{t('health.vaccinesEmptyTitle')}</h3>
        <p className="muted">{t('health.vaccinesEmptyHint')}</p>
      </div>
    );
  return (
    <div className="hlth-records">
      {list.map((item) => {
        const v = item.vaccine!;
        const older = v.history ?? [];
        const past: Past[] = [
          ...older.map((d, i) => ({ key: `${i}`, date: d.date, precision: d.precision, remove: () => removeHealthDose(v.id, d.date) })),
          {
            key: 'last',
            date: v.lastDate,
            precision: v.datePrecision,
            ...(older.length ? { remove: () => removeHealthDose(v.id, v.lastDate) } : {}),
          },
        ].reverse();
        return <Record key={v.id} item={item} today={today} past={past} onEdit={() => onEdit(item)} onVisited={() => onVisited(item)} />;
      })}
    </div>
  );
}

export function AppointmentRecords({
  items,
  state,
  today,
  onEdit,
  onVisited,
  onAppointment,
}: {
  items: readonly CareItem[];
  state: HealthState;
  today: Date;
  onEdit: (item: CareItem) => void;
  onVisited: (item: CareItem) => void;
  onAppointment: (a: HealthAppointment) => void;
}) {
  const byDate = (a: HealthAppointment, b: HealthAppointment) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '');
  const open = state.appointments.filter((a) => !a.done).sort(byDate);
  const done = state.appointments.filter((a) => a.done).sort((a, b) => byDate(b, a));
  const card = (a: HealthAppointment) => (
    <button key={a.id} type="button" className="hlth-row" onClick={() => onAppointment(a)}>
      <span className="hw-tile hw-tile--sm hw-tile--obj" aria-hidden>
        {SPECIALTY_ICON[a.specialty]}
      </span>
      <span className="hlth-row-text">
        <strong>{a.title}</strong>
        <span className="muted small">{[dateLabel(a.date), a.time, a.doctor, a.location].filter(Boolean).join(' · ')}</span>
        {a.notes && <span className="hlth-notes">{a.notes}</span>}
      </span>
    </button>
  );
  return (
    <div className="hlth-two">
      <section className="hlth-card hlth-list">
        <h2>{t('health.appointmentsTitle')}</h2>
        {open.map(card)}
        {!open.length && <p className="muted">{t('health.appointmentsEmpty')}</p>}
        {done.length > 0 && (
          <details>
            <summary>{t('health.doneAppointments', { n: done.length })}</summary>
            {done.map(card)}
          </details>
        )}
      </section>
      <div className="hlth-col">
        {items
          .filter((i) => i.checkup)
          .map((item) => (
            <Record
              key={item.id}
              item={item}
              today={today}
              past={[...(item.checkup!.visits ?? [])].reverse().map((v) => ({
                key: v.id,
                date: v.date,
                precision: v.precision,
                remove: () => removeHealthVisit(item.id, v.id),
              }))}
              onEdit={() => onEdit(item)}
              onVisited={() => onVisited(item)}
            />
          ))}
        {!items.some((i) => i.checkup) && <p className="hlth-card muted">{t('health.checkupsEmpty')}</p>}
      </div>
    </div>
  );
}

import { useMemo, useState, type ReactNode } from 'react';
import { Modal, useModalClose } from '../components/Modal';
import { t } from '../i18n';
import { addDays, dayKey, fmt } from '../lib/dates';
import {
  WASTE_KINDS,
  applyWasteImport,
  moveWaste,
  parseYmd,
  planWasteImport,
  type WasteBin,
  type WasteCollection,
  type WasteImportRow,
  type WasteMove,
  type WasteState,
} from '../lib/waste';

function Close({ back }: { back: boolean }) {
  const close = useModalClose(() => {});
  return (
    <button className="icon-btn" type="button" onClick={close} aria-label={t(back ? 'common.back' : 'common.close')}>
      {back ? '‹' : '✕'}
    </button>
  );
}

export function WasteDialog({
  title,
  close,
  children,
  back = false,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  back?: boolean;
  wide?: boolean;
}) {
  return (
    <Modal onClose={close} label={title}>
      <div className={'modal event-editor waste-dialog' + (wide ? ' wide' : '')}>
        <div className="event-editor-head">
          {back && <Close back />}
          <h2>{title}</h2>
          {!back && <Close back={false} />}
        </div>
        {children}
      </div>
    </Modal>
  );
}

export function scheduleSummary(bin: WasteBin) {
  const s = bin.schedule;
  if (s.kind === 'dates') return t('waste.datesCount', { n: s.customDates?.length ?? 0 });
  if (s.kind === 'monthly') return t('waste.monthlyDay', { d: s.dayOfMonth ?? 1 });
  return t(`waste.rhythms.${s.kind}`) + ' · ' + t(`meds.weekdays.${(['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'] as const)[s.weekday ?? 1]}`);
}

function fullDate(date: string) {
  return fmt(parseYmd(date), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export function ShiftDialog({
  col,
  state,
  today,
  close,
  save,
}: {
  col: WasteCollection;
  state: WasteState;
  today: Date;
  close: () => void;
  save: (move: WasteMove) => void;
}) {
  const [to, setTo] = useState(dayKey(addDays(parseYmd(col.date), 1)));
  const move = { original: col.shiftedFrom ?? col.date, binId: col.bin.id, from: col.date, to };
  const valid = to >= dayKey(today) && moveWaste(state, move);
  return (
    <WasteDialog title={t('waste.shift')} close={close}>
      <div className="event-editor-body">
        <strong>{col.bin.name}</strong>
        <span>
          {t('waste.previousDate')} · {fullDate(col.date)}
        </span>
        <label className="event-field">
          <span>{t('waste.newDate')}</span>
          <input type="date" min={dayKey(today)} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        {to && !valid && <span role="alert">{t('waste.moveConflict')}</span>}
        {move.original !== move.from && move.original >= dayKey(today) && (
          <button type="button" className="btn" onClick={() => setTo(move.original)}>
            {t('waste.original')} · {fullDate(move.original)}
          </button>
        )}
      </div>
      <div className="event-editor-foot">
        <button className="btn" type="button" onClick={close}>
          {t('common.cancel')}
        </button>
        <button className="btn primary" type="button" disabled={!valid} onClick={() => save(move)}>
          {t('waste.shift')}
        </button>
      </div>
    </WasteDialog>
  );
}

export function ImportDialog({
  initial,
  state,
  close,
  done,
}: {
  initial: WasteImportRow[];
  state: WasteState;
  close: () => void;
  done: (message: string) => void;
}) {
  const [rows, setRows] = useState(initial);
  const plan = useMemo(() => planWasteImport(state, rows), [state, rows]);
  const update = (i: number, patch: Partial<WasteImportRow>) =>
    setRows((prev) => prev.map((row, j) => (i === j ? { ...row, ...patch } : row)));
  return (
    <WasteDialog title={t('waste.preview')} close={close} back>
      <div className="event-editor-body">
        {rows.map((row, i) => {
          const bin = state.bins.find((b) => 'bin:' + b.id === row.target);
          return (
            <div key={row.title} className="waste-import-row">
              <strong>{row.title}</strong>
              <details>
                <summary>
                  {t('waste.datesCount', { n: row.dates.length })} · {fullDate(row.dates[0])}
                  {row.dates.length > 1 ? ' …' : ''}
                </summary>
                {row.dates.map((date) => (
                  <div key={date}>{fullDate(date)}</div>
                ))}
              </details>
              <label className="event-field">
                <span>{t('waste.assignBin')}</span>
                <select value={row.target} onChange={(e) => update(i, { target: e.target.value, replace: false })}>
                  <option value="">{t('waste.choose')}</option>
                  <option value="skip">{t('waste.skip')}</option>
                  {state.bins.map((b) => (
                    <option key={b.id} value={'bin:' + b.id}>
                      {b.name} · {scheduleSummary(b)}
                    </option>
                  ))}
                  {WASTE_KINDS.map((k) => (
                    <option key={k} value={'new:' + k}>
                      {t('waste.newTitle')} · {t(`waste.kinds.${k}`)}
                    </option>
                  ))}
                </select>
              </label>
              {bin && !bin.active && <span className="muted small">{t('waste.keptPaused')}</span>}
              {bin && bin.schedule.kind !== 'dates' && (
                <label className="waste-replace">
                  <input type="checkbox" checked={row.replace} onChange={(e) => update(i, { replace: e.target.checked })} />
                  {t('waste.replace', { schedule: scheduleSummary(bin) })}
                </label>
              )}
            </div>
          );
        })}
      </div>
      <div className="event-editor-foot">
        <span className="small" role="status">
          {plan.blocked
            ? t('waste.checkImport')
            : plan.datesImported
              ? t('waste.importCount', {
                  dates: t('waste.datesCount', { n: plan.datesImported }),
                  bins: t('waste.binCount', { n: plan.binsUpdated }),
                })
              : t('waste.noChanges')}
        </span>
        <button
          className="btn primary"
          type="button"
          disabled={plan.blocked || !plan.datesImported}
          onClick={() => {
            if (applyWasteImport(state, rows))
              done(
                t('waste.icsImported', {
                  dates: t('waste.datesCount', { n: plan.datesImported }),
                  bins: t('waste.binCount', { n: plan.binsUpdated }),
                }),
              );
          }}
        >
          {t('waste.importIcsBtn')}
        </button>
      </div>
    </WasteDialog>
  );
}

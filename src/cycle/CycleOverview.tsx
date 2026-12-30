import { useMemo, useState } from 'react';
import { t } from '../i18n';
import {
  FLOW_LEVELS,
  analyzeCycle,
  daysBetweenYmd,
  parseYmd,
  type CycleDayLog,
  type CycleSettings,
  type CycleSymptom,
  type FlowLevel,
} from '../lib/cycle';
import { RING_HISTORY, cycleRings, nextStartRange, patternAt, ringScale, symptomsIn, usualBleeding } from '../lib/cycleRings';
import { addDays, dayKey, fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { CycleRings } from './CycleRings';
import { FlowDrop } from './FlowDrop';

const shortDate = (date: string) => fmt(parseYmd(date), { day: 'numeric', month: 'short' });
const fullDate = (date: string) => fmt(parseYmd(date), { weekday: 'long', day: 'numeric', month: 'long' });

/** One complaint at a time is highlighted; `undefined` means nobody has chosen yet, `null` means none. */
export type SymptomFocus = CycleSymptom | null | undefined;

export function SymptomChips({
  symptoms,
  focus,
  onFocus,
}: {
  symptoms: CycleSymptom[];
  focus: CycleSymptom | null;
  onFocus: (focus: CycleSymptom | null) => void;
}) {
  if (!symptoms.length) return null;
  return (
    <div className="cyc-focus" role="group" aria-label={t('cycle.symptomsLabel')}>
      {symptoms.map((id) => (
        <button
          key={id}
          type="button"
          className={focus === id ? 'on' : ''}
          aria-pressed={focus === id}
          onClick={() => {
            haptic('tap');
            onFocus(focus === id ? null : id);
          }}
        >
          <i aria-hidden />
          {t(`cycle.symptoms.${id}`)}
        </button>
      ))}
    </div>
  );
}

export function CycleOverview({
  logs,
  today,
  settings,
  focus: chosen,
  onFocus,
  edit,
  onFlow,
}: {
  logs: CycleDayLog[];
  today: Date;
  settings: CycleSettings;
  focus: SymptomFocus;
  onFocus: (focus: CycleSymptom | null) => void;
  edit: (date: string) => void;
  onFlow: (date: string, flow: FlowLevel) => void;
}) {
  const todayKey = dayKey(today);
  const summary = useMemo(() => analyzeCycle(logs, settings, today), [logs, settings, today]);
  const all = useMemo(() => cycleRings(logs, summary, todayKey), [logs, summary, todayKey]);
  const rings = useMemo(() => all.filter((r) => r.counts).slice(0, RING_HISTORY + 1), [all]);
  const range = useMemo(() => nextStartRange(summary, settings, todayKey), [summary, settings, todayKey]);
  const total = ringScale(rings, range);
  const maxDay = total - 2;
  const start = rings[0]?.start;

  // The picked day is kept as a date: a new entry may begin a new cycle and with it a new count.
  const [picked, setPicked] = useState<string | null>(null);
  const today1 = start ? daysBetweenYmd(start, todayKey) + 1 : 1;
  const todayDay = Math.min(maxDay, today1);
  const pickedDay = picked && start ? daysBetweenYmd(start, picked) + 1 : null;
  const valid = pickedDay !== null && pickedDay >= 1 && pickedDay <= maxDay;
  const date = valid && picked ? picked : todayKey;
  const day = valid ? pickedDay : todayDay;
  const isToday = date === todayKey;
  const future = date > todayKey;
  const pick = (d: number) => setPicked(start && d !== todayDay ? dayKey(addDays(parseYmd(start), d - 1)) : null);

  const log = logs.find((l) => l.date === date);
  const futureLogs = logs.filter((l) => l.date > todayKey);
  const symptoms = useMemo(() => symptomsIn(rings), [rings]);
  const focus = chosen === undefined || (chosen && !symptoms.includes(chosen)) ? (symptoms[0] ?? null) : chosen;
  const pattern = useMemo(() => patternAt(rings, day), [rings, day]);
  const found = [
    ...(pattern.bleeding ? [{ id: 'bleeding', label: t('cycle.flowLabel'), n: pattern.bleeding }] : []),
    ...pattern.symptoms.map((s) => ({ id: s.id as string, label: t(`cycle.symptoms.${s.id}`), n: s.n })),
  ].slice(0, 4);

  const fertileFrom = summary.fertileStart && start ? daysBetweenYmd(start, summary.fertileStart) + 1 : null;
  const fertile =
    fertileFrom && start && summary.fertileEnd && summary.ovulationDate
      ? {
          from: fertileFrom,
          to: daysBetweenYmd(start, summary.fertileEnd) + 1,
          ovulation: daysBetweenYmd(start, summary.ovulationDate) + 1,
        }
      : null;

  const possible = range && range.state !== 'past' && date >= range.from && date <= range.to;
  const dateLabel = isToday ? `${t('common.today')} · ${shortDate(date)}` : fullDate(date);
  const until = range && {
    from: Math.max(0, daysBetweenYmd(todayKey, range.from)),
    to: daysBetweenYmd(todayKey, range.to),
  };
  const bleeding = usualBleeding(all);
  const own = summary.cycleLengths.slice(-RING_HISTORY);

  return (
    <div className="cyc-overview-grid">
      <section className="cyc-card cyc-rings-card">
        <div className="cyc-row cyc-day-head">
          <button
            type="button"
            className="icon-btn"
            aria-label={t('common.back')}
            disabled={!start || day <= 1}
            onClick={() => {
              haptic('tap');
              pick(day - 1);
            }}
          >
            ‹
          </button>
          <div className="cyc-day-name">
            <strong className="cyc-wheel-day">{start ? t('cycle.dayShort', { day: isToday ? today1 : day }) : t('common.today')}</strong>
            <span className="muted">{start ? dateLabel : shortDate(date)}</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('common.forward')}
            disabled={!start || day >= maxDay}
            onClick={() => {
              haptic('tap');
              pick(day + 1);
            }}
          >
            ›
          </button>
        </div>
        <CycleRings
          rings={rings}
          total={total}
          day={day}
          maxDay={maxDay}
          todayDay={todayDay}
          label={isToday ? today1 : day}
          valueText={`${t('cycle.dayShort', { day: isToday ? today1 : day })} · ${dateLabel}`}
          range={range}
          fertile={fertile}
          focus={focus}
          onDay={pick}
          onToday={() => setPicked(null)}
        >
          <FlowDrop
            flow={log?.flow ?? FLOW_LEVELS[0]}
            disabled={future}
            dateLabel={dateLabel}
            onFlow={(flow) => onFlow(date, flow)}
            onOpen={() => edit(date)}
          />
        </CycleRings>
        {!start && <p className="muted small">{t('cycle.ringsEmpty')}</p>}
        {!isToday && (
          <button
            type="button"
            className="btn cyc-back-today"
            onClick={() => {
              haptic('tap');
              setPicked(null);
            }}
          >
            {t('common.today')}
          </button>
        )}
        <SymptomChips symptoms={symptoms} focus={focus} onFocus={onFocus} />
      </section>

      <div className="cyc-column">
        <section className="cyc-card cyc-day-card">
          <div className="cyc-row">
            <h3>{isToday ? t('cycle.recordedToday') : t('cycle.recorded')}</h3>
            {(!future || log) && (
              <button type="button" className="btn" onClick={() => edit(date)}>
                {log ? t('common.edit') : t('cycle.logDay')}
              </button>
            )}
          </div>
          {log ? (
            <div className="cyc-day-tags">
              {log.flow && (
                <span className="cyc-tag period">
                  <span className="cyc-dot period" aria-hidden />
                  {t('cycle.flowLabel')}: {t(`cycle.flows.${log.flow}`)}
                </span>
              )}
              {log.mood && <span className="cyc-tag">{t(`cycle.moods.${log.mood}`)}</span>}
              {log.symptoms?.map((sym) => (
                <span key={sym} className="cyc-tag subtle">
                  {t(`cycle.symptoms.${sym}`)}
                </span>
              ))}
              {log.notes && <p className="cyc-day-note muted small">{log.notes}</p>}
            </div>
          ) : (
            <p className="muted cyc-day-none">
              {future ? (possible ? t('cycle.possibleStart') : t('cycle.notYet')) : isToday ? t('cycle.noEntry') : t('cycle.noEntryDay')}
            </p>
          )}

          {start && (
            <div className="cyc-before">
              <h3>{t('cycle.beforeTitle')}</h3>
              {pattern.of === 0 ? (
                <p className="muted small">{rings.length > 1 ? t('cycle.beforeShorter') : t('cycle.beforeNone')}</p>
              ) : found.length === 0 ? (
                <p className="muted small">{t('cycle.beforeNothing', { n: pattern.of })}</p>
              ) : (
                <ul>
                  {found.map((f) => (
                    <li key={f.id} className={f.id === 'bleeding' ? 'bleed' : f.id === focus ? 'lit' : ''}>
                      <span>{f.label}</span>
                      <span className="cyc-pips" aria-hidden>
                        {Array.from({ length: pattern.of }, (_, i) => (
                          <i key={i} className={i < f.n ? 'on' : ''} />
                        ))}
                      </span>
                      <strong>{t('cycle.nOf', { n: f.n, of: pattern.of })}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        <section className="cyc-card cyc-forecast-card">
          {range && until ? (
            <div className="cyc-next">
              <span className="muted small">{range.state === 'past' ? t('cycle.pastEstimate') : t('cycle.nextPeriod')}</span>
              <strong>
                {shortDate(range.from)} – {shortDate(range.to)}
              </strong>
              <span className="cyc-next-in">
                {range.state === 'past'
                  ? t('cycle.uncertain')
                  : range.state === 'open'
                    ? t('cycle.rangeOpen')
                    : t('cycle.inRange', { from: until.from, to: until.to })}
              </span>
              <span className="muted small">
                {range.basis ? t('cycle.rangeBasis', { n: range.basis }) : t('cycle.fallback', { days: settings.defaultCycleLength })}
              </span>
            </div>
          ) : (
            <p className="muted small">{t('cycle.noStart')}</p>
          )}

          {summary.ovulationDate && summary.fertileStart && summary.fertileEnd && (
            <div className="cyc-milestone fertile">
              <span className="cyc-milestone-dot fertile" aria-hidden />
              <div className="cyc-milestone-body">
                <div className="cyc-row">
                  <strong>{t('cycle.ovulationLabel')}</strong>
                  <span className="cyc-countdown fertile">{shortDate(summary.ovulationDate)}</span>
                </div>
                <span className="muted small">
                  {t('cycle.fertile')}: {shortDate(summary.fertileStart)} – {shortDate(summary.fertileEnd)}
                </span>
                <span className="muted small">{t('cycle.estimateHint')}</span>
              </div>
            </div>
          )}

          {start && (
            <dl className="cyc-facts">
              <div>
                <dt>{t('cycle.lastStart')}</dt>
                <dd>{shortDate(start)}</dd>
              </div>
              <div>
                <dt>{t('cycle.avgCycle')}</dt>
                <dd>{own.length ? t('cycle.daysUnit', { n: summary.avgCycleLength }) : '–'}</dd>
              </div>
              <div>
                <dt>{t('cycle.spread')}</dt>
                <dd>{own.length > 1 ? t('cycle.daysSpan', { from: Math.min(...own), to: Math.max(...own) }) : '–'}</dd>
              </div>
              <div>
                <dt>{t('cycle.avgPeriod')}</dt>
                <dd>{bleeding ? t('cycle.daysUnit', { n: bleeding }) : '–'}</dd>
              </div>
            </dl>
          )}
        </section>

        {futureLogs.length > 0 && (
          <section className="cyc-card">
            <h3>{t('cycle.futureTitle')}</h3>
            <p className="muted small">{t('cycle.futureHint')}</p>
            <div className="cyc-pill-row">
              {futureLogs.map((l) => (
                <button key={l.date} className="btn" type="button" onClick={() => edit(l.date)}>
                  {shortDate(l.date)} · {t('cycle.correct')}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

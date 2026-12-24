import { useEffect, useRef } from 'react';
import { t } from '../i18n';
import { addDays, dayKey, fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { classifyCycleDay, parseYmd, type CycleDayLog, type CyclePhase, type CycleSettings, type CycleSummary } from '../lib/cycle';

const SIZE = 320;
const CX = SIZE / 2;
const CY = SIZE / 2;
const RADIUS = 122;
const STROKE = 24;

function polar(angleDeg: number, r = RADIUS) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) };
}

function dayAngle(day: number, total: number): number {
  return ((day - 0.5) / total) * 360 - 90;
}

function arcPath(startDay: number, endDay: number, total: number, r = RADIUS): string {
  const span = Math.max(0.25, endDay - startDay + 1);
  if (span >= total - 0.1) {
    return `M ${CX} ${CY - r} A ${r} ${r} 0 1 1 ${CX - 0.01} ${CY - r}`;
  }
  const a1 = ((startDay - 1) / total) * 360 - 90;
  const a2 = (endDay / total) * 360 - 90;
  const p1 = polar(a1, r);
  const p2 = polar(a2, r);
  const large = a2 - a1 > 180 ? 1 : 0;
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

export function phaseForCycleDay(day: number, summary: CycleSummary, settings: CycleSettings, hasLoggedBleed: boolean): CyclePhase | null {
  if (settings.discreetMode || !summary.periods.length) return null;
  if ((summary.daysUntilNextPeriod ?? 0) < 0) return null;
  const ovDay = Math.max(summary.avgPeriodLength + 2, summary.avgCycleLength - 14);
  if (hasLoggedBleed || day <= summary.avgPeriodLength) return 'menstruation';
  if (!settings.showFertileWindow) return day < ovDay ? 'follicular' : 'luteal';
  if (day < ovDay - 4) return 'follicular';
  if (day <= ovDay + 1) return 'ovulation';
  return 'luteal';
}

export interface CycleWheelProps {
  summary: CycleSummary;
  settings: CycleSettings;
  logs: CycleDayLog[];
  byDate: ReadonlyMap<string, CycleDayLog>;
  todayKey: string;
  selectedDay: number;
  onSelectDay: (day: number) => void;
  onResetToday: () => void;
}

export function CycleWheel({ summary, settings, logs, byDate, todayKey, selectedDay, onSelectDay, onResetToday }: CycleWheelProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastDayRef = useRef(selectedDay);

  useEffect(() => {
    lastDayRef.current = selectedDay;
  }, [selectedDay]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const lastPeriod = summary.periods.at(-1);
  const late = (summary.daysUntilNextPeriod ?? 0) < 0;
  const totalDays = Math.max(summary.avgCycleLength, summary.currentDay ?? 0, 21);
  const hasCycle = Boolean(lastPeriod && summary.currentDay != null);
  const todayDay = hasCycle ? Math.min(totalDays, Math.max(1, summary.currentDay!)) : 1;
  const activeDay = Math.min(totalDays, Math.max(1, selectedDay));
  const cycleStart = lastPeriod ? parseYmd(lastPeriod.start) : null;

  const dateForDay = (day: number): string => (cycleStart ? dayKey(addDays(cycleStart, day - 1)) : todayKey);
  const selectedDateKey = dateForDay(activeDay);
  const selectedLog = byDate.get(selectedDateKey);
  const selectedPred = selectedDateKey > todayKey && selectedLog ? null : classifyCycleDay(selectedDateKey, logs, summary, settings);
  const selectedPhase = phaseForCycleDay(activeDay, summary, settings, selectedPred === 'loggedPeriod');

  const showFertile = Boolean(hasCycle && !late && settings.showFertileWindow && !settings.discreetMode && summary.ovulationDate);
  const ovDay = Math.max(summary.avgPeriodLength + 2, summary.avgCycleLength - 14);
  const fertileStartDay = Math.max(summary.avgPeriodLength + 1, ovDay - 4);
  const fertileEndDay = Math.min(totalDays, ovDay + 1);

  // Determine actual logged menstruation end within this cycle
  let loggedBleedEnd = 0;
  if (hasCycle) {
    for (let d = 1; d <= Math.min(totalDays, 12); d++) {
      const pred = classifyCycleDay(dateForDay(d), logs, summary, settings);
      if (pred === 'loggedPeriod') loggedBleedEnd = d;
    }
  }
  const periodArcEnd = Math.min(totalDays, Math.max(loggedBleedEnd, summary.avgPeriodLength));

  const dayFromPointer = (clientX: number, clientY: number): number => {
    const svg = svgRef.current;
    if (!svg) return lastDayRef.current;
    const rect = svg.getBoundingClientRect();
    const x = clientX - (rect.left + rect.width / 2);
    const y = clientY - (rect.top + rect.height / 2);
    const deg = ((Math.atan2(y, x) * 180) / Math.PI + 90 + 360) % 360;
    return Math.min(totalDays, Math.max(1, Math.floor((deg / 360) * totalDays) + 1));
  };

  const applyPointer = (clientX: number, clientY: number) => {
    const next = dayFromPointer(clientX, clientY);
    if (next !== lastDayRef.current) {
      lastDayRef.current = next;
      haptic('tap');
      onSelectDay(next);
    }
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!hasCycle) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const distRatio = Math.hypot(dx, dy) / (rect.width / 2);
    // Ignore taps right inside the center readout so buttons remain crisp
    if (distRatio < 0.45) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    applyPointer(e.clientX, e.clientY);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging.current) return;
    const { clientX, clientY } = e;
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      applyPointer(clientX, clientY);
    });
  };

  const stopDrag = () => {
    dragging.current = false;
  };

  const onKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (!hasCycle) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      onSelectDay(activeDay >= totalDays ? 1 : activeDay + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      onSelectDay(activeDay <= 1 ? totalDays : activeDay - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      onResetToday();
    }
  };

  const knobPos = polar(dayAngle(activeDay, totalDays), RADIUS);
  const todayPos = polar(dayAngle(todayDay, totalDays), RADIUS);
  const ovPos = polar(dayAngle(ovDay, totalDays), RADIUS);

  const knobTone =
    selectedPred === 'loggedPeriod' || selectedPhase === 'menstruation'
      ? 'period'
      : selectedPhase === 'ovulation' || selectedPred === 'fertile' || selectedPred === 'ovulation'
        ? 'fertile'
        : 'neutral';

  const centerPhaseLabel = !hasCycle
    ? t('cycle.startHintShort')
    : settings.discreetMode
      ? t('cycle.cycleDayLabel')
      : selectedPhase
        ? t(`cycle.phases.${selectedPhase}`)
        : late
          ? t('cycle.discreetNext')
          : t('cycle.cycleDayLabel');

  const selectedDateLabel =
    selectedDateKey === todayKey
      ? `${t('common.today')} · ${fmt(parseYmd(selectedDateKey), { day: 'numeric', month: 'short' })}`
      : fmt(parseYmd(selectedDateKey), { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <div className="cyc-wheel-wrap">
      <div className="cyc-wheel-stage">
        <svg
          ref={svgRef}
          className={`cyc-wheel-svg ${hasCycle ? 'interactive' : ''}`}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role={hasCycle ? 'slider' : 'img'}
          tabIndex={hasCycle ? 0 : -1}
          aria-label={t('cycle.wheelAria')}
          aria-valuemin={hasCycle ? 1 : undefined}
          aria-valuemax={hasCycle ? totalDays : undefined}
          aria-valuenow={hasCycle ? activeDay : undefined}
          aria-valuetext={hasCycle ? `${t('cycle.dayOfTotal', { day: activeDay, total: totalDays })} · ${selectedDateLabel}` : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
          onKeyDown={onKeyDown}
        >
          {/* Base track */}
          <circle className="cyc-wheel-track" cx={CX} cy={CY} r={RADIUS} strokeWidth={STROKE} />
          <circle className="cyc-wheel-rim" cx={CX} cy={CY} r={RADIUS + STROKE / 2} />
          <circle className="cyc-wheel-rim" cx={CX} cy={CY} r={RADIUS - STROKE / 2} />

          {hasCycle ? (
            <>
              {/* Predicted / typical period arc */}
              {periodArcEnd >= 1 && (
                <path className="cyc-arc-period-soft" d={arcPath(1, periodArcEnd, totalDays)} strokeWidth={STROKE - 4} />
              )}
              {/* Logged menstruation arc */}
              {loggedBleedEnd >= 1 && (
                <path className="cyc-arc-period" d={arcPath(1, loggedBleedEnd, totalDays)} strokeWidth={STROKE - 4} />
              )}

              {/* Fertile window arc & ovulation diamond */}
              {showFertile && fertileEndDay >= fertileStartDay && (
                <path className="cyc-arc-fertile" d={arcPath(fertileStartDay, fertileEndDay, totalDays)} strokeWidth={STROKE - 6} />
              )}

              {/* Daily ticks & logged dots */}
              {Array.from({ length: totalDays }, (_, i) => {
                const day = i + 1;
                const key = dateForDay(day);
                const log = byDate.get(key);
                const pos = polar(dayAngle(day, totalDays), RADIUS);
                const isPeriodLog = Boolean(log?.flow && log.flow !== 'none' && log.flow !== 'spotting');
                return (
                  <circle
                    key={day}
                    cx={pos.x}
                    cy={pos.y}
                    r={log ? 3.2 : 1.5}
                    className={`cyc-wheel-tick ${log ? 'logged' : ''} ${isPeriodLog ? 'period' : ''}`}
                  />
                );
              })}

              {/* Ovulation diamond */}
              {showFertile && ovDay <= totalDays && (
                <g transform={`translate(${ovPos.x.toFixed(2)}, ${ovPos.y.toFixed(2)})`} className="cyc-ov-marker">
                  <rect x="-4.5" y="-4.5" width="9" height="9" rx="1.5" transform="rotate(45)" />
                </g>
              )}

              {/* Today anchor marker when exploring another day */}
              {activeDay !== todayDay && <circle className="cyc-today-anchor" cx={todayPos.x} cy={todayPos.y} r="7" />}

              {/* Tactile draggable day knob */}
              <g className={`cyc-wheel-knob tone-${knobTone}`} transform={`translate(${knobPos.x.toFixed(2)}, ${knobPos.y.toFixed(2)})`}>
                <circle r="17" className="cyc-knob-bg" />
                <text className="cyc-knob-num" textAnchor="middle" dominantBaseline="central" y="0.5">
                  {activeDay}
                </text>
              </g>
            </>
          ) : (
            <circle className="cyc-wheel-empty-ring" cx={CX} cy={CY} r={RADIUS} strokeWidth={6} />
          )}
        </svg>

        <div className="cyc-wheel-center">
          <span className={`cyc-phase-badge tone-${knobTone}`}>{centerPhaseLabel}</span>
          {hasCycle ? (
            <>
              <div className="cyc-wheel-day">
                <strong>{t('cycle.dayShort', { day: activeDay })}</strong>
                <span className="muted">/ {totalDays}</span>
              </div>
              <span className="cyc-wheel-date muted">{selectedDateLabel}</span>
            </>
          ) : (
            <span className="cyc-wheel-empty-text muted small">{t('cycle.noStart')}</span>
          )}
        </div>
      </div>

      {hasCycle && (
        <div className="cyc-wheel-controls">
          <button
            type="button"
            className="icon-btn"
            aria-label={t('common.back')}
            onClick={() => {
              haptic('tap');
              onSelectDay(activeDay <= 1 ? totalDays : activeDay - 1);
            }}
          >
            ‹
          </button>
          {activeDay !== todayDay ? (
            <button type="button" className="btn cyc-today-jump" onClick={onResetToday}>
              {t('common.today')}
            </button>
          ) : (
            <span className="muted small cyc-wheel-hint">{t('cycle.wheelHint')}</span>
          )}
          <button
            type="button"
            className="icon-btn"
            aria-label={t('common.forward')}
            onClick={() => {
              haptic('tap');
              onSelectDay(activeDay >= totalDays ? 1 : activeDay + 1);
            }}
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}

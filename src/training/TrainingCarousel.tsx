import { useCallback, useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { locale, t } from '../i18n';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { CATEGORY_META, plannedLog, type TrainingRollingDay, type WorkoutLog, type WorkoutPlanItem } from '../lib/training';

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function relativeDayLabel(day: TrainingRollingDay): string {
  if (day.offset === 0) return fmt(day.date, { weekday: 'long' });
  if (day.offset === -1) return t('training.yesterday');
  if (day.offset === 1) return t('training.tomorrow');
  if (day.offset < 0) return t('training.daysAgo', { n: Math.abs(day.offset) });
  return t('training.inDays', { n: day.offset });
}

function CheckSvg() {
  return (
    <svg
      viewBox="0 0 20 20"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4.5 10.5l3.5 3.5 7.5-8" />
    </svg>
  );
}

interface TrainingCarouselProps {
  days: TrainingRollingDay[];
  todayIndex: number;
  index: number;
  logs: WorkoutLog[];
  justCheckedKey: string | null;
  onSelectIndex: (index: number) => void;
  onTogglePlanned: (item: WorkoutPlanItem, day: TrainingRollingDay, recorded?: WorkoutLog) => void;
  onOpenDetail: (item: WorkoutPlanItem, date: Date) => void;
  onDeleteAdHoc: (log: WorkoutLog) => void;
  renderPerson: (item: WorkoutPlanItem | WorkoutLog) => ReactNode;
}

/**
 * Floating horizontal day carousel modeled 1-to-1 after `WasteCarousel`:
 * - Today centered at start, 1–2 days before & after visible depending on width.
 * - Native touch momentum + scroll-snap, mouse drag, wheel stepping, arrow keys & fixed jump-free `‹ Heute ›` controls.
 * - Live rAF depth staging (`scale` + `opacity`) and immediate `.is-current` sync while scrolling (zero settle delay).
 */
export function TrainingCarousel({
  days,
  todayIndex,
  index,
  logs,
  justCheckedKey,
  onSelectIndex,
  onTogglePlanned,
  onOpenDetail,
  onDeleteAdHoc,
  renderPerson,
}: TrainingCarouselProps) {
  const track = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLElement | null)[]>([]);
  const drag = useRef<{ id: number; startX: number; startScroll: number; startIndex: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const animRaf = useRef(0);
  const visualRaf = useRef(0);
  const scrollSettle = useRef(0);
  const programmatic = useRef(false);
  const indexRef = useRef(index);
  const syncedIndex = useRef(index);

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  const cardTargetScroll = useCallback((i: number) => {
    const el = track.current;
    const card = cards.current[i];
    if (!el || !card) return 0;
    return Math.max(0, card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2);
  }, []);

  const syncVisuals = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const reduced = prefersReducedMotion();
    const center = el.scrollLeft + el.clientWidth / 2;
    const sample = cards.current[0];
    const stride = sample ? Math.max(220, sample.offsetWidth + 16) : 320;
    for (let i = 0; i < days.length; i++) {
      const card = cards.current[i];
      if (!card) continue;
      if (reduced) {
        const isCurrent = i === indexRef.current;
        card.style.setProperty('--trn-scale', isCurrent ? '1' : '0.9');
        card.style.setProperty('--trn-opacity', isCurrent ? '1' : '0.62');
        continue;
      }
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const dist = Math.min(2.2, Math.abs(cardCenter - center) / stride);
      const scale = Math.max(0.84, 1 - 0.08 * dist);
      const opacity = Math.max(0.48, 1 - 0.24 * dist);
      card.style.setProperty('--trn-scale', scale.toFixed(4));
      card.style.setProperty('--trn-opacity', opacity.toFixed(4));
    }
  }, [days.length]);

  const stopAnim = useCallback(() => {
    if (animRaf.current) {
      cancelAnimationFrame(animRaf.current);
      animRaf.current = 0;
    }
  }, []);

  const scrollToCard = useCallback(
    (targetIdx: number, instant = false) => {
      const el = track.current;
      if (!el || targetIdx < 0 || targetIdx >= days.length) return;
      stopAnim();
      const target = cardTargetScroll(targetIdx);
      if (instant || prefersReducedMotion() || Math.abs(el.scrollLeft - target) < 1) {
        programmatic.current = true;
        el.scrollLeft = target;
        syncVisuals();
        window.requestAnimationFrame(() => {
          programmatic.current = false;
        });
        return;
      }
      const from = el.scrollLeft;
      const delta = target - from;
      // Deliberate calm WasteCarousel ease-out quartic curve
      const duration = Math.min(440, Math.max(240, Math.abs(delta) * 0.55));
      const t0 = performance.now();
      programmatic.current = true;
      el.style.scrollSnapType = 'none';
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - (1 - p) ** 4;
        el.scrollLeft = from + delta * eased;
        syncVisuals();
        if (p < 1) {
          animRaf.current = requestAnimationFrame(tick);
        } else {
          animRaf.current = 0;
          el.scrollLeft = target;
          el.style.scrollSnapType = '';
          programmatic.current = false;
          syncVisuals();
        }
      };
      animRaf.current = requestAnimationFrame(tick);
    },
    [cardTargetScroll, days.length, stopAnim, syncVisuals],
  );

  // Align on initial mount and whenever external index changes (arrows, jump to Today, deep-link)
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      syncedIndex.current = index;
      scrollToCard(index, true);
      return;
    }
    if (syncedIndex.current !== index) {
      syncedIndex.current = index;
      scrollToCard(index, false);
    }
  }, [index, scrollToCard]);

  // Keep centered on viewport / container resize without fighting active drags
  useEffect(() => {
    const el = track.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!drag.current && !animRaf.current) {
        scrollToCard(indexRef.current, true);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [scrollToCard]);

  const findNearest = useCallback(() => {
    const el = track.current;
    if (!el) return indexRef.current;
    const center = el.scrollLeft + el.clientWidth / 2;
    let best = indexRef.current;
    let bestDist = Infinity;
    for (let i = 0; i < days.length; i++) {
      const card = cards.current[i];
      if (!card) continue;
      const d = Math.abs(card.offsetLeft + card.offsetWidth / 2 - center);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }, [days.length]);

  // Native scroll handler: live 60fps depth staging AND immediate `.is-current` sync while scrolling
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => {
      if (!visualRaf.current) {
        visualRaf.current = requestAnimationFrame(() => {
          visualRaf.current = 0;
          syncVisuals();
        });
      }
      if (programmatic.current) return;
      window.clearTimeout(scrollSettle.current);
      const nearest = findNearest();
      if (nearest !== syncedIndex.current) {
        syncedIndex.current = nearest;
        onSelectIndex(nearest);
      }
      scrollSettle.current = window.setTimeout(() => {
        const settled = findNearest();
        if (settled !== indexRef.current) {
          syncedIndex.current = settled;
          onSelectIndex(settled);
        }
      }, 90);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.clearTimeout(scrollSettle.current);
      if (visualRaf.current) cancelAnimationFrame(visualRaf.current);
      stopAnim();
    };
  }, [findNearest, onSelectIndex, stopAnim, syncVisuals]);

  const step = useCallback(
    (direction: number) => {
      const next = indexRef.current + direction;
      if (days[next]) {
        syncedIndex.current = next;
        onSelectIndex(next);
        scrollToCard(next, false);
        haptic('tap');
      }
    },
    [days, onSelectIndex, scrollToCard],
  );

  // Mouse drag-to-scroll (touch uses native browser momentum & scroll-snap, identical to WasteCarousel!)
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !e.isPrimary || e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest('button')) return;
    const el = track.current;
    if (!el) return;
    stopAnim();
    programmatic.current = false;
    drag.current = { id: e.pointerId, startX: e.clientX, startScroll: el.scrollLeft, startIndex: indexRef.current, moved: false };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = track.current;
    if (!d || !el || d.id !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    if (!d.moved) {
      if (Math.abs(dx) < 6) return;
      d.moved = true;
      el.classList.add('dragging');
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    el.scrollLeft = d.startScroll - dx;
  };

  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = track.current;
    if (!d || !el || d.id !== e.pointerId) return;
    const moved = d.moved;
    const dx = e.clientX - d.startX;
    const startIdx = d.startIndex;
    drag.current = null;
    el.classList.remove('dragging');
    if (moved) {
      suppressClick.current = true;
      window.requestAnimationFrame(() => {
        suppressClick.current = false;
      });
      const nearest = findNearest();
      const target =
        nearest !== startIdx
          ? nearest
          : Math.abs(dx) > 48
            ? Math.max(0, Math.min(days.length - 1, startIdx + (dx < 0 ? 1 : -1)))
            : startIdx;
      syncedIndex.current = target;
      if (target !== indexRef.current) onSelectIndex(target);
      scrollToCard(target, false);
    }
  };

  // Smooth mouse-wheel stepping (horizontal trackpad glides natively)
  const lastWheel = useRef(-Infinity);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let total = 0;
    function wheel(e: WheelEvent) {
      const vertical = Math.abs(e.deltaY) > Math.abs(e.deltaX);
      const scroll = e.target instanceof Element ? e.target.closest('.trn-day-list') : null;
      if (e.ctrlKey || (vertical && scroll && scroll.scrollHeight > scroll.clientHeight)) return;
      if (!vertical) return;
      e.preventDefault();
      if (performance.now() - lastWheel.current < 320) return;
      total += e.deltaY;
      if (Math.abs(total) < 32 && e.deltaMode === 0) return;
      step(Math.sign(total));
      total = 0;
      lastWheel.current = performance.now();
    }
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [step]);

  const jumpToday = () => {
    if (indexRef.current === todayIndex) return;
    syncedIndex.current = todayIndex;
    onSelectIndex(todayIndex);
    scrollToCard(todayIndex, false);
    haptic('tap');
  };

  const isOnToday = index === todayIndex;

  return (
    <section
      className="trn-card trn-stage"
      aria-label={t('training.timelineTitle')}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          step(e.key === 'ArrowRight' ? 1 : -1);
        }
      }}
    >
      <div className="trn-stage-head">
        <div className="trn-stage-title">
          <h3>{t('training.timelineTitle')}</h3>
          <span className="muted small trn-stage-hint">{t('training.timelineHint')}</span>
        </div>

        {/* Permanent, fixed-width ‹ Heute › stepper: zero layout jump on narrow or wide screens */}
        <div className="trn-stage-controls">
          <button
            type="button"
            className="icon-btn trn-step-btn"
            aria-label={t('training.prevDay')}
            disabled={index <= 0}
            onClick={() => step(-1)}
          >
            ‹
          </button>
          <button
            type="button"
            className={`btn trn-today-btn ${isOnToday ? 'is-active' : 'is-away'}`}
            aria-current={isOnToday ? 'date' : undefined}
            disabled={isOnToday}
            onClick={jumpToday}
          >
            {t('common.today')}
          </button>
          <button
            type="button"
            className="icon-btn trn-step-btn"
            aria-label={t('training.nextDay')}
            disabled={index >= days.length - 1}
            onClick={() => step(1)}
          >
            ›
          </button>
        </div>
      </div>

      <div
        className="trn-track"
        ref={track}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(e) => {
          if (e.detail && suppressClick.current) {
            suppressClick.current = false;
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        {days.map((day, i) => {
          const isCurrent = i === index;
          const totalItems = day.planned.length + day.adHoc.length;
          const isRest = totalItems === 0;
          const allDone = !isRest && day.planned.every((p) => Boolean(plannedLog(logs, p, day.ymd)));

          return (
            <article
              key={day.ymd}
              ref={(el) => {
                cards.current[i] = el;
              }}
              className={`trn-day-card ${isCurrent ? 'is-current' : 'is-peek'} ${isRest ? 'is-rest' : ''}`}
              aria-current={isCurrent ? 'date' : undefined}
              onClickCapture={(e) => {
                if (!isCurrent) {
                  e.preventDefault();
                  e.stopPropagation();
                  syncedIndex.current = i;
                  onSelectIndex(i);
                  scrollToCard(i, false);
                  haptic('tap');
                }
              }}
            >
              <header className="trn-day-head">
                <div className="trn-day-ident">
                  <div className="trn-day-row">
                    {day.isToday ? (
                      <span className="trn-day-today-pill">{t('common.today')}</span>
                    ) : (
                      <span className={`trn-day-wd ${isCurrent ? 'is-focused' : ''}`}>{fmt(day.date, { weekday: 'short' })}</span>
                    )}
                    <span className="muted small trn-day-date">{fmt(day.date, { day: 'numeric', month: 'short' })}</span>
                  </div>
                  <span className="muted small trn-day-rel">{relativeDayLabel(day)}</span>
                </div>
                {!isRest && <span className="muted small trn-day-min">{t('training.minutes', { n: day.totalMinutes })}</span>}
              </header>

              {isRest ? (
                <div className="trn-day-rest">
                  <span className="trn-day-orb" aria-hidden>
                    🌿
                  </span>
                  <strong>{t('training.restDay')}</strong>
                  <span className="muted small">{t('training.recovery')}</span>
                </div>
              ) : totalItems === 1 && day.planned.length === 1 ? (
                (() => {
                  const item = day.planned[0];
                  const meta = CATEGORY_META[item.category];
                  const recorded = day.isFuture ? undefined : plannedLog(logs, item, day.ymd);
                  const checkKey = `${day.ymd}:${item.id}`;
                  const anim = justCheckedKey === checkKey;
                  return (
                    <div className="trn-day-single">
                      <button
                        type="button"
                        className={`trn-single-body ${recorded ? 'is-done' : ''}`}
                        onClick={() => onOpenDetail(item, day.date)}
                      >
                        <span className="trn-day-orb" aria-hidden>
                          {meta.icon}
                        </span>
                        <span className="muted small">{t(`training.categories.${item.category}`)}</span>
                        <strong className="trn-single-title">{item.title}</strong>
                        <span className="trn-single-meta muted">
                          {renderPerson(item)}
                          <span aria-hidden>·</span>
                          <span>{t('training.minutes', { n: recorded ? recorded.durationMin : item.durationMin })}</span>
                          {recorded?.distanceKm !== undefined && (
                            <>
                              <span aria-hidden>·</span>
                              <span>
                                {recorded.distanceKm.toLocaleString(locale(), { maximumFractionDigits: 1 })} {t('training.distanceUnit')}
                              </span>
                            </>
                          )}
                        </span>
                        {recorded?.notes && <span className="trn-log-note muted small">{recorded.notes}</span>}
                      </button>

                      <div className="trn-single-foot">
                        {day.isFuture ? (
                          <span className="muted small trn-planned-note">{t('training.plannedBadge')}</span>
                        ) : (
                          <button
                            type="button"
                            className={`trn-chk-btn is-hero ${recorded ? 'is-done' : isCurrent ? 'is-open-focus' : 'is-open'} ${
                              anim ? 'just-checked' : ''
                            }`}
                            aria-pressed={Boolean(recorded)}
                            aria-label={t(recorded ? 'training.uncheckWorkoutAria' : 'training.checkWorkoutAria', { title: item.title })}
                            onClick={() => onTogglePlanned(item, day, recorded)}
                          >
                            <span className="trn-chk-circle">{recorded && <CheckSvg />}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()
              ) : totalItems === 1 && day.adHoc.length === 1 ? (
                (() => {
                  const log = day.adHoc[0];
                  const meta = CATEGORY_META[log.category];
                  return (
                    <div className="trn-day-single">
                      <div className="trn-single-body is-done">
                        <span className="trn-day-orb" aria-hidden>
                          {meta.icon}
                        </span>
                        <span className="muted small">{t(`training.categories.${log.category}`)}</span>
                        <strong className="trn-single-title">{log.title}</strong>
                        <span className="trn-single-meta muted">
                          {renderPerson(log)}
                          <span aria-hidden>·</span>
                          <span>{t('training.minutes', { n: log.durationMin })}</span>
                          {log.distanceKm !== undefined && (
                            <>
                              <span aria-hidden>·</span>
                              <span>
                                {log.distanceKm.toLocaleString(locale(), { maximumFractionDigits: 1 })} {t('training.distanceUnit')}
                              </span>
                            </>
                          )}
                        </span>
                        {log.notes && <span className="trn-log-note muted small">{log.notes}</span>}
                      </div>
                      <div className="trn-single-foot">
                        <button
                          type="button"
                          className="trn-chk-btn is-hero is-done"
                          aria-pressed="true"
                          aria-label={`${t('common.delete')}: ${log.title}`}
                          onClick={() => onDeleteAdHoc(log)}
                        >
                          <span className="trn-chk-circle">
                            <CheckSvg />
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="trn-day-list">
                  {day.planned.map((item) => {
                    const meta = CATEGORY_META[item.category];
                    const recorded = day.isFuture ? undefined : plannedLog(logs, item, day.ymd);
                    const checkKey = `${day.ymd}:${item.id}`;
                    const anim = justCheckedKey === checkKey;
                    return (
                      <div key={item.id} className={`trn-day-row-item ${recorded ? 'is-done' : ''}`}>
                        <button type="button" className="trn-row-main" onClick={() => onOpenDetail(item, day.date)}>
                          <span className="trn-row-ico" aria-hidden>
                            {meta.icon}
                          </span>
                          <span className="trn-row-copy">
                            <strong>{item.title}</strong>
                            <small className="muted">
                              {renderPerson(item)}
                              <span aria-hidden>·</span>
                              <span>{t('training.minutes', { n: item.durationMin })}</span>
                            </small>
                          </span>
                        </button>
                        {!day.isFuture && (
                          <button
                            type="button"
                            className={`trn-chk-btn ${recorded ? 'is-done' : isCurrent ? 'is-open-focus' : 'is-open'} ${
                              anim ? 'just-checked' : ''
                            }`}
                            aria-pressed={Boolean(recorded)}
                            aria-label={t(recorded ? 'training.uncheckWorkoutAria' : 'training.checkWorkoutAria', { title: item.title })}
                            onClick={() => onTogglePlanned(item, day, recorded)}
                          >
                            <span className="trn-chk-circle">{recorded && <CheckSvg />}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {day.adHoc.map((log) => {
                    const meta = CATEGORY_META[log.category];
                    return (
                      <div key={log.id} className="trn-day-row-item is-done">
                        <div className="trn-row-main">
                          <span className="trn-row-ico" aria-hidden>
                            {meta.icon}
                          </span>
                          <span className="trn-row-copy">
                            <strong>{log.title}</strong>
                            <small className="muted">
                              {renderPerson(log)}
                              <span aria-hidden>·</span>
                              <span>{t('training.minutes', { n: log.durationMin })}</span>
                              {log.distanceKm !== undefined && (
                                <>
                                  <span aria-hidden>·</span>
                                  <span>
                                    {log.distanceKm.toLocaleString(locale(), { maximumFractionDigits: 1 })} {t('training.distanceUnit')}
                                  </span>
                                </>
                              )}
                            </small>
                          </span>
                        </div>
                        <button
                          type="button"
                          className="trn-chk-btn is-done"
                          aria-pressed="true"
                          aria-label={`${t('common.delete')}: ${log.title}`}
                          onClick={() => onDeleteAdHoc(log)}
                        >
                          <span className="trn-chk-circle">
                            <CheckSvg />
                          </span>
                        </button>
                      </div>
                    );
                  })}
                  {day.isFuture ? (
                    <span className="muted small trn-planned-note trn-list-foot">{t('training.plannedBadge')}</span>
                  ) : (
                    allDone && <span className="muted small trn-list-foot">{t('training.allDoneToday')}</span>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      <div className="trn-dots" aria-hidden="true">
        {days.map((d, i) => (
          <button
            key={d.ymd}
            type="button"
            tabIndex={-1}
            className={`trn-dot ${i === index ? 'is-active' : d.isToday ? 'is-today' : ''}`}
            onClick={() => {
              syncedIndex.current = i;
              onSelectIndex(i);
              scrollToCard(i, false);
              haptic('tap');
            }}
          />
        ))}
      </div>
    </section>
  );
}

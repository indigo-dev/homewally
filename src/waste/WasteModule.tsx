import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ChangeEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt, startOfDay, startOfWeek } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import {
  WASTE_PRESETS,
  collectionsInRange,
  importWasteFromIcs,
  newWasteBin,
  nextCollectionForBin,
  recentPastCollectionDays,
  upcomingCollections,
  useWaste,
  useWasteSettings,
  wasteBinBodyColor,
  type WasteBin,
  type WasteBinKind,
  type WasteCollection,
  type WasteView,
} from '../lib/waste';
import { useStore } from '../store';
import { WasteBinSvg } from './WasteBinSvg';
import { WasteEditor } from './WasteEditor';
import './waste.css';

const QUICK_SET: WasteBinKind[] = ['residual', 'paper', 'plastic', 'bio'];
const CAROUSEL_ANIM_MS = 420;
const WHEEL_THRESHOLD = 40;
const WHEEL_COOLDOWN_MS = 280;

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function daysUntil(today: Date, ymd: string): number {
  return Math.round((startOfDay(parseYmd(ymd)).getTime() - startOfDay(today).getTime()) / 86_400_000);
}

function countdownLabel(days: number): string {
  if (days < 0) {
    if (days === -1) return t('common.yesterday');
    return t('waste.daysAgo', { n: Math.abs(days) });
  }
  if (days === 0) return t('common.today');
  if (days === 1) return t('common.tomorrow');
  return t('dashboard.inDays', { n: days });
}

const WEEKDAY_KEYS = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'] as const;
const MONTH_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;

function scheduleSummary(bin: WasteBin): string {
  const s = bin.schedule;
  if (s.kind === 'dates') return t('waste.datesCount', { n: s.customDates?.length ?? 0 });
  if (s.kind === 'monthly') return t('waste.monthlyDay', { d: s.dayOfMonth ?? 1 });
  const day = t(`meds.weekdays.${WEEKDAY_KEYS[s.weekday ?? 1] ?? 'd1'}`);
  return `${t(`waste.rhythms.${s.kind}`)} · ${day}`;
}

export function WasteModule() {
  const { state, bins, upsertBin, removeBin, toggleActive, togglePutOut, shiftCollection, addQuickSet } = useWaste();
  const { settings } = useWasteSettings();
  const { memberById } = useStore();
  const today = useToday();
  const todayKey = dayKey(today);
  const tomorrowKey = dayKey(addDays(today, 1));
  const fileRef = useRef<HTMLInputElement>(null);
  const hcalRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const binCardRefs = useRef<Map<string, HTMLElement>>(new Map());
  const centerIdxRef = useRef(0);
  const animRafRef = useRef(0);
  const paintFrameRef = useRef<() => void>(() => {});
  const [activeIdx, setActiveIdx] = useState(0);

  const [tab, setTab] = useState<WasteView>(() => settings.defaultView);
  const [seenDefaultView, setSeenDefaultView] = useState<WasteView>(() => settings.defaultView);
  if (seenDefaultView !== settings.defaultView) {
    setSeenDefaultView(settings.defaultView);
    setTab(settings.defaultView);
  }
  const [monthOffset, setMonthOffset] = useState(0);
  const [editing, setEditing] = useState<{ bin: WasteBin; isNew: boolean } | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [newlyAddedBinId, setNewlyAddedBinId] = useState<string | null>(null);

  useEffect(() => {
    if (!importMsg) return;
    const id = window.setTimeout(() => setImportMsg(null), 3200);
    return () => window.clearTimeout(id);
  }, [importMsg]);

  useEffect(() => {
    if (!newlyAddedBinId || tab !== 'bins') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const raf = requestAnimationFrame(() => {
      binCardRefs.current.get(newlyAddedBinId)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
    });
    const timer = window.setTimeout(() => setNewlyAddedBinId(null), 1700);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [newlyAddedBinId, tab]);

  const defaultNewMemberId = undefined;

  const visibleBins = bins;

  const upcoming = useMemo(() => upcomingCollections(state, today, 35), [state, today]);

  const pastGrouped = useMemo(() => recentPastCollectionDays(state, today, 3), [state, today]);

  const spotlight = useMemo(() => upcoming.filter((c) => c.date === todayKey || c.date === tomorrowKey), [upcoming, todayKey, tomorrowKey]);

  const groupedUpcoming = useMemo(() => {
    const map = new Map<string, WasteCollection[]>();
    for (const col of upcoming) {
      const list = map.get(col.date);
      if (list) list.push(col);
      else map.set(col.date, [col]);
    }
    return [...map.entries()];
  }, [upcoming]);

  /** Carousel combines the last 3 past collection days (greyed out on the left) with upcoming collections. */
  const carouselItems = useMemo(
    () => [
      ...pastGrouped.map(([ymd, list]) => ({ ymd, list, past: true })),
      ...groupedUpcoming.map(([ymd, list]) => ({ ymd, list, past: false })),
    ],
    [pastGrouped, groupedUpcoming],
  );
  const firstUpcomingIdx = groupedUpcoming.length > 0 ? pastGrouped.length : Math.max(0, carouselItems.length - 1);

  /** List view omits bins already featured in the Today/Tomorrow spotlight and focuses on the next 21 days. */
  const listGroupedUpcoming = useMemo(() => {
    const spotKeys = new Set(spotlight.map((c) => `${c.bin.id}:${c.date}`));
    const out: [string, WasteCollection[]][] = [];
    for (const [ymd, list] of groupedUpcoming) {
      if (daysUntil(today, ymd) > 21) continue;
      const rest = list.filter((c) => !spotKeys.has(`${c.bin.id}:${c.date}`));
      if (rest.length > 0) out.push([ymd, rest]);
    }
    return out;
  }, [groupedUpcoming, spotlight, today]);

  const carouselItemsRef = useRef(carouselItems);
  useEffect(() => {
    carouselItemsRef.current = carouselItems;
  }, [carouselItems]);

  const clampedActiveIdx = carouselItems.length > 0 ? Math.min(activeIdx, carouselItems.length - 1) : 0;

  const cancelCarouselAnim = useCallback(() => {
    if (animRafRef.current) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = 0;
    }
    const track = hcalRef.current;
    if (track && track.style.scrollSnapType === 'none') {
      track.style.scrollSnapType = '';
    }
  }, []);

  const centerCard = useCallback(
    (idx: number, instant = false) => {
      const track = hcalRef.current;
      const card = cardRefs.current[idx];
      if (!track || !card) return;
      cancelCarouselAnim();
      const targetLeft = Math.max(0, card.offsetLeft + card.offsetWidth / 2 - track.clientWidth / 2);
      const reduced = instant || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const startLeft = track.scrollLeft;
      const distance = targetLeft - startLeft;

      if (reduced || Math.abs(distance) < 1) {
        track.scrollLeft = targetLeft;
        paintFrameRef.current();
        centerIdxRef.current = idx;
        setActiveIdx(idx);
        return;
      }

      // Temporarily suspend scroll-snap while driving a smooth rAF glide so WebViews never snap abruptly
      track.style.scrollSnapType = 'none';
      const startTime = performance.now();
      const step = (now: number) => {
        const elapsed = now - startTime;
        const p = Math.min(1, elapsed / CAROUSEL_ANIM_MS);
        const eased = 1 - Math.pow(1 - p, 3);
        track.scrollLeft = startLeft + distance * eased;
        paintFrameRef.current();
        if (p < 1) {
          animRafRef.current = requestAnimationFrame(step);
        } else {
          animRafRef.current = 0;
          track.scrollLeft = targetLeft;
          track.style.scrollSnapType = '';
          paintFrameRef.current();
          centerIdxRef.current = idx;
          setActiveIdx(idx);
        }
      };
      animRafRef.current = requestAnimationFrame(step);
    },
    [cancelCarouselAnim],
  );

  const scrollHorizontal = (dir: -1 | 1) => {
    if (carouselItems.length === 0) return;
    const next = Math.max(0, Math.min(carouselItems.length - 1, centerIdxRef.current + dir));
    if (next === centerIdxRef.current) return;
    centerCard(next);
    haptic('tap');
  };

  // Continuous 60fps GPU-only wheel interpolation during scrolling (zero React re-renders & zero layout reads per frame).
  useEffect(() => {
    if (tab !== 'upcoming') return;
    const track = hcalRef.current;
    const viewport = viewportRef.current;
    if (!track) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let centers: number[] = [];
    let stepPx = 300;
    let raf = 0;
    let settleTimer: number | undefined;
    let wheelAcc = 0;
    let lastWheelStep = 0;

    const measure = () => {
      const n = carouselItemsRef.current.length;
      centers = new Array<number>(n);
      for (let i = 0; i < n; i++) {
        const el = cardRefs.current[i];
        centers[i] = el ? el.offsetLeft + el.offsetWidth / 2 : 0;
      }
      if (n >= 2 && centers[1] > centers[0]) stepPx = centers[1] - centers[0];
      else if (cardRefs.current[0]) stepPx = Math.max(240, cardRefs.current[0].offsetWidth + 14);
    };

    const paintFrame = () => {
      raf = 0;
      const list = carouselItemsRef.current;
      const n = list.length;
      if (n === 0) return;
      if (centers.length !== n) measure();

      const mid = track.scrollLeft + track.clientWidth / 2;
      let best = 0;
      let bestDist = Infinity;

      for (let i = 0; i < n; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;
        const distPx = Math.abs(centers[i] - mid);
        if (distPx < bestDist) {
          bestDist = distPx;
          best = i;
        }
        const isPast = list[i]?.past;
        if (reducedMotion) {
          el.style.transform = distPx < stepPx * 0.5 ? 'scale(1)' : 'scale(0.92)';
          const baseOp = distPx < stepPx * 0.5 ? 1 : 0.74;
          el.style.opacity = (isPast ? baseOp * 0.62 : baseOp).toFixed(3);
        } else {
          const d = Math.min(1.8, distPx / stepPx);
          const near = Math.min(1, d);
          const far = Math.max(0, d - 1);
          const scale = 1 - 0.13 * near - 0.04 * far;
          const baseOp = 1 - 0.28 * near - 0.14 * far;
          el.style.transform = `scale(${scale.toFixed(4)})`;
          el.style.opacity = (isPast ? baseOp * 0.62 : baseOp).toFixed(3);
        }
      }

      if (best !== centerIdxRef.current) {
        const prevEl = cardRefs.current[centerIdxRef.current];
        if (prevEl) prevEl.dataset.center = '0';
        const nextEl = cardRefs.current[best];
        if (nextEl) nextEl.dataset.center = '1';
        centerIdxRef.current = best;
        if (viewport) {
          const curItem = list[best];
          const color = curItem?.past ? 'var(--muted)' : (curItem?.list[0]?.bin.color ?? 'var(--accent)');
          viewport.style.setProperty('--active-bin-c', color);
        }
        if (counterRef.current) {
          counterRef.current.textContent = `${best + 1} / ${n}`;
        }
      }
    };
    paintFrameRef.current = paintFrame;

    const scheduleSettle = () => {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (!animRafRef.current) {
          setActiveIdx((prev) => (prev === centerIdxRef.current ? prev : centerIdxRef.current));
        }
      }, 110);
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(paintFrame);
      scheduleSettle();
    };

    // Pace mouse-wheel / trackpad gestures to one calm card step at a time instead of zipping past multiple cards
    const onWheel = (ev: WheelEvent) => {
      const delta = Math.abs(ev.deltaX) >= Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
      if (Math.abs(delta) < 1) return;
      ev.preventDefault();
      const now = performance.now();
      if (now - lastWheelStep < WHEEL_COOLDOWN_MS) return;
      wheelAcc += delta;
      if (Math.abs(wheelAcc) >= WHEEL_THRESHOLD) {
        const dir: -1 | 1 = wheelAcc > 0 ? 1 : -1;
        wheelAcc = 0;
        lastWheelStep = now;
        const n = carouselItemsRef.current.length;
        const next = Math.max(0, Math.min(n - 1, centerIdxRef.current + dir));
        if (next !== centerIdxRef.current) {
          centerCard(next);
          haptic('tap');
        }
      }
    };

    const onManualTouch = () => {
      if (animRafRef.current) cancelCarouselAnim();
    };

    const onResize = () => {
      measure();
      paintFrame();
    };

    track.addEventListener('scroll', onScroll, { passive: true });
    track.addEventListener('wheel', onWheel, { passive: false });
    track.addEventListener('touchstart', onManualTouch, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    const initRaf = requestAnimationFrame(() => {
      measure();
      centerIdxRef.current = firstUpcomingIdx;
      centerCard(firstUpcomingIdx, true);
      const startEl = cardRefs.current[firstUpcomingIdx];
      if (startEl) startEl.dataset.center = '1';
      paintFrame();
    });

    return () => {
      track.removeEventListener('scroll', onScroll);
      track.removeEventListener('wheel', onWheel);
      track.removeEventListener('touchstart', onManualTouch);
      window.removeEventListener('resize', onResize);
      if (raf) cancelAnimationFrame(raf);
      cancelAnimationFrame(initRaf);
      cancelCarouselAnim();
      window.clearTimeout(settleTimer);
    };
  }, [tab, carouselItems.length, firstUpcomingIdx, centerCard, cancelCarouselAnim]);

  // Month grid data
  const monthDate = useMemo(() => new Date(today.getFullYear(), today.getMonth() + monthOffset, 1), [today, monthOffset]);
  const monthCells = useMemo(() => {
    const first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
    const gridStart = startOfWeek(first, 1);
    const gridEnd = addDays(gridStart, 42);
    const cols = collectionsInRange(state, { start: gridStart, end: gridEnd });
    const byDay = new Map<string, WasteCollection[]>();
    for (const c of cols) {
      const list = byDay.get(c.date);
      if (list) list.push(c);
      else byDay.set(c.date, [c]);
    }
    return Array.from({ length: 42 }, (_, i) => {
      const date = addDays(gridStart, i);
      const ymd = dayKey(date);
      return {
        date,
        ymd,
        inMonth: date.getMonth() === monthDate.getMonth(),
        isToday: ymd === todayKey,
        collections: byDay.get(ymd) ?? [],
      };
    });
  }, [monthDate, state, todayKey]);

  const onIcsFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = importWasteFromIcs(text, today);
      if (res.datesImported === 0) {
        setImportMsg(t('waste.icsEmpty'));
      } else {
        playSound('eventSaved');
        haptic('tap');
        setImportMsg(t('waste.icsImported', { bins: res.binsUpdated, dates: res.datesImported }));
      }
    } catch {
      setImportMsg(t('waste.icsError'));
    }
  };

  return (
    <div className="waste-mod">
      <input ref={fileRef} type="file" accept=".ics,text/calendar" hidden onChange={onIcsFile} />
      <WappToolbar<WasteView>
        tabs={[
          { id: 'upcoming', label: t('waste.tabUpcoming') },
          { id: 'list', label: t('waste.tabList') },
          { id: 'month', label: t('waste.tabMonth') },
          { id: 'bins', label: t('waste.tabBins') },
        ]}
        value={tab}
        ariaLabel={t('waste.settingsViewMode')}
        onChange={setTab}
        secondary={
          <button type="button" className="btn waste-ics-btn" onClick={() => fileRef.current?.click()}>
            📥 {t('waste.importIcsBtn')}
          </button>
        }
        primary={{
          label: t('waste.addBtn'),
          icon: 'wappPlus',
          onClick: () => {
            haptic('tap');
            setEditing({ bin: newWasteBin('residual', today, defaultNewMemberId), isNew: true });
          },
        }}
      />

      {importMsg && (
        <OverlayToast tone="ok" onClose={() => setImportMsg(null)}>
          {importMsg}
        </OverlayToast>
      )}

      <div className={`waste-scroll ${tab === 'upcoming' && bins.length > 0 ? 'is-hcal' : ''}`}>
        {bins.length === 0 ? (
          <div className="waste-empty">
            <div className="waste-empty-bins" aria-hidden>
              {QUICK_SET.map((k) => (
                <WasteBinSvg key={k} color={WASTE_PRESETS[k].color} kind={k} size={62} />
              ))}
            </div>
            <h3>{t('waste.emptyTitle')}</h3>
            <p className="muted">{t('waste.emptyHint')}</p>
            <div className="waste-empty-actions">
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  addQuickSet(QUICK_SET, today);
                  playSound('eventSaved');
                  haptic('tap');
                }}
              >
                ✨ {t('waste.quickStartBtn')}
              </button>
              <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
                📥 {t('waste.importIcsBtn')}
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Spotlight banner for Today / Tomorrow (list view only; items shown here are omitted from the list below) */}
            {tab === 'list' && spotlight.length > 0 && (
              <section className="waste-spotlight" aria-label={t('waste.spotlightTitle')}>
                <div className="waste-spot-head">
                  <span className="waste-spot-kicker">🚛 {t('waste.spotlightTitle')}</span>
                </div>
                <div className="waste-spot-grid">
                  {spotlight.map((col) => {
                    const isToday = col.date === todayKey;
                    const member = settings.assignMembers && col.bin.memberId ? memberById.get(col.bin.memberId) : undefined;
                    const origDate = col.shiftedFrom ?? col.date;
                    return (
                      <article
                        key={`${col.bin.id}:${col.date}`}
                        className={`waste-spot-card ${col.putOut ? 'is-out' : ''}`}
                        style={{ '--bin-c': col.bin.color } as CSSProperties}
                      >
                        <span className="waste-spot-bar" aria-hidden />
                        <span className="waste-list-aura" aria-hidden />
                        <div className="waste-list-stage spot">
                          <WasteBinSvg
                            color={col.bin.color}
                            bodyColor={wasteBinBodyColor(col.bin)}
                            kind={col.bin.kind}
                            emblem={col.bin.emblem}
                            size={70}
                            putOut={col.putOut}
                          />
                          <span className="waste-list-floor" aria-hidden />
                        </div>
                        <div className="waste-spot-info">
                          <div className="waste-col-top">
                            <span className={`waste-when-badge ${isToday ? 'today' : 'tomorrow'}`}>
                              {!col.putOut && <span className="waste-hcal-live-dot" aria-hidden />}
                              {isToday ? t('common.today') : t('common.tomorrow')} · {fmt(parseYmd(col.date), { weekday: 'long' })}
                            </span>
                            <span className="waste-spot-date muted small">
                              {fmt(parseYmd(col.date), { day: 'numeric', month: 'short' })}
                            </span>
                            {col.shiftedFrom && <span className="waste-shift-pill">{t('waste.shiftedBadge')}</span>}
                          </div>
                          <strong>{col.bin.name}</strong>
                          {(member || col.bin.notes) && (
                            <div className="waste-spot-meta">
                              {member && (
                                <span className="waste-person-tag">
                                  <Avatar member={member} size={20} ring={false} />
                                  {member.name}
                                </span>
                              )}
                              {col.bin.notes && <span className="muted small">{col.bin.notes}</span>}
                            </div>
                          )}
                        </div>
                        <div className="waste-col-actions">
                          <button
                            type="button"
                            className={`btn waste-list-put-btn ${col.putOut ? 'is-done' : 'primary'}`}
                            aria-pressed={col.putOut}
                            onClick={() => {
                              const nowOut = togglePutOut(col.bin.id, col.date);
                              playSound(nowOut ? 'todoDone' : 'shopPop');
                              haptic('tap');
                            }}
                          >
                            {col.putOut ? `✓ ${t('waste.putOutDone')}` : t('waste.markPutOut')}
                          </button>
                          <button
                            type="button"
                            className="btn waste-list-shift-btn"
                            title={t('waste.shiftOneDayHint')}
                            onClick={() => {
                              const nextDay = dayKey(addDays(parseYmd(col.date), 1));
                              shiftCollection(col.bin.id, origDate, nextDay);
                              playSound('shopPop');
                              haptic('tap');
                            }}
                          >
                            +1d
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {tab === 'upcoming' && (
              <div className="waste-hcal-stage">
                {carouselItems.length === 0 ? (
                  <p className="muted waste-none">{t('waste.noneUpcoming')}</p>
                ) : (
                  <>
                    <div className="waste-hcal-bar">
                      <div className="waste-hcal-summary">
                        <span className="waste-spot-kicker">🚛 {t('waste.tabUpcoming')}</span>
                        {spotlight.length > 0 && (
                          <span className="waste-hcal-urgent-note">
                            {spotlight.map((c) => c.bin.name).join(' · ')} ({countdownLabel(daysUntil(today, spotlight[0].date))})
                          </span>
                        )}
                      </div>
                      <div className="waste-hcal-nav">
                        <span ref={counterRef} className="waste-hcal-counter muted small">
                          {clampedActiveIdx + 1} / {carouselItems.length}
                        </span>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={t('waste.scrollLeft')}
                          disabled={clampedActiveIdx <= 0}
                          onClick={() => scrollHorizontal(-1)}
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={t('waste.scrollRight')}
                          disabled={clampedActiveIdx >= carouselItems.length - 1}
                          onClick={() => scrollHorizontal(1)}
                        >
                          ›
                        </button>
                      </div>
                    </div>

                    <div className="waste-hcal-body">
                      <div
                        ref={viewportRef}
                        className="waste-hcal-viewport"
                        style={
                          {
                            '--active-bin-c': carouselItems[clampedActiveIdx]?.past
                              ? 'var(--muted)'
                              : (carouselItems[clampedActiveIdx]?.list[0]?.bin.color ?? 'var(--accent)'),
                          } as CSSProperties
                        }
                      >
                        <div className="waste-hcal-reticle" aria-hidden>
                          <span className="waste-hcal-pointer waste-hcal-pointer-top" />
                          <span className="waste-hcal-pointer waste-hcal-pointer-bot" />
                        </div>
                        <div className="waste-hcal-track" ref={hcalRef}>
                          {carouselItems.map(({ ymd, list, past }, idx) => {
                            const date = parseYmd(ymd);
                            const days = daysUntil(today, ymd);
                            const urgent = !past && days <= 1;
                            const allOut = !past && list.length > 0 && list.every((c) => c.putOut);
                            const primaryColor = list[0]?.bin.color ?? 'var(--accent)';
                            const isMulti = list.length > 1;
                            const isCenter = idx === clampedActiveIdx;
                            return (
                              <section
                                key={ymd}
                                ref={(el) => {
                                  cardRefs.current[idx] = el;
                                }}
                                data-center={isCenter ? '1' : '0'}
                                className={`waste-hcal-card ${past ? 'is-past' : ''} ${urgent ? 'urgent' : ''} ${allOut ? 'all-out' : ''} ${isMulti ? 'is-multi' : ''}`}
                                style={{ '--bin-c': primaryColor } as CSSProperties}
                                onClick={() => {
                                  if (centerIdxRef.current !== idx) {
                                    centerCard(idx);
                                    haptic('tap');
                                  }
                                }}
                              >
                                <div className="waste-hcal-aura" aria-hidden />
                                <header className="waste-hcal-head">
                                  <div className="waste-hcal-date">
                                    <strong className="waste-hcal-wd">{fmt(date, { weekday: 'long' })}</strong>
                                    <div className="waste-hcal-date-row">
                                      <span className="waste-hcal-day-num">{date.getDate()}.</span>
                                      <span className="waste-hcal-mon">{fmt(date, { month: 'long' })}</span>
                                    </div>
                                  </div>
                                  <span className={`waste-hcal-cd ${past ? 'past' : urgent ? 'urgent' : ''} ${allOut ? 'done' : ''}`}>
                                    {urgent && !allOut && <span className="waste-hcal-live-dot" aria-hidden />}
                                    {countdownLabel(days)}
                                  </span>
                                </header>

                                <div className={`waste-hcal-bins ${isMulti ? 'multi' : 'single'}`}>
                                  {list.map((col) => {
                                    const member =
                                      settings.assignMembers && col.bin.memberId ? memberById.get(col.bin.memberId) : undefined;
                                    const origDate = col.shiftedFrom ?? col.date;
                                    const svgSize = isMulti ? 76 : 124;
                                    return (
                                      <div
                                        key={`${col.bin.id}:${col.date}`}
                                        className={`waste-hcal-bin ${col.putOut ? 'is-out' : ''}`}
                                        style={{ '--bin-c': col.bin.color } as CSSProperties}
                                      >
                                        <div className="waste-hcal-bin-hero">
                                          <div className="waste-hcal-bin-stage">
                                            <WasteBinSvg
                                              color={col.bin.color}
                                              bodyColor={wasteBinBodyColor(col.bin)}
                                              kind={col.bin.kind}
                                              emblem={col.bin.emblem}
                                              size={svgSize}
                                              putOut={past || col.putOut}
                                            />
                                            <span className="waste-hcal-floor" aria-hidden />
                                          </div>
                                          <div className="waste-hcal-bin-info">
                                            <strong>{col.bin.name}</strong>
                                            {(col.shiftedFrom || member) && (
                                              <div className="waste-hcal-bin-meta">
                                                {col.shiftedFrom && <span className="waste-shift-pill">{t('waste.shiftedBadge')}</span>}
                                                {member && (
                                                  <span className="waste-person-tag">
                                                    <Avatar member={member} size={18} ring={false} />
                                                    {member.name}
                                                  </span>
                                                )}
                                              </div>
                                            )}
                                            {col.bin.notes && <span className="muted small waste-hcal-note">{col.bin.notes}</span>}
                                          </div>
                                        </div>

                                        <div className="waste-hcal-actions" onClick={(e) => e.stopPropagation()}>
                                          {past ? (
                                            <span className="waste-hcal-future-hint muted small">✓ {t('waste.collectedBadge')}</span>
                                          ) : (
                                            <>
                                              {days <= 2 ? (
                                                <button
                                                  type="button"
                                                  className={`btn waste-hcal-put-btn ${col.putOut ? 'is-done' : 'primary'}`}
                                                  onClick={() => {
                                                    const nowOut = togglePutOut(col.bin.id, col.date);
                                                    playSound(nowOut ? 'todoDone' : 'shopPop');
                                                    haptic('tap');
                                                  }}
                                                >
                                                  {col.putOut ? `✓ ${t('waste.putOutDone')}` : t('waste.markPutOut')}
                                                </button>
                                              ) : (
                                                <span className="waste-hcal-future-hint muted small">
                                                  {fmt(date, { day: 'numeric', month: 'long' })}
                                                </span>
                                              )}
                                              <button
                                                type="button"
                                                className="btn waste-hcal-shift-btn"
                                                title={t('waste.shiftOneDayHint')}
                                                onClick={() => {
                                                  const nextDay = dayKey(addDays(parseYmd(col.date), 1));
                                                  shiftCollection(col.bin.id, origDate, nextDay);
                                                  playSound('shopPop');
                                                  haptic('tap');
                                                }}
                                              >
                                                +1d
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </section>
                            );
                          })}
                        </div>
                      </div>

                      <aside className="waste-hcal-side" aria-label={t('waste.tabList')}>
                        <div className="waste-hcal-side-head">
                          <strong>{t('waste.tabList')}</strong>
                        </div>
                        <div className="waste-hcal-side-list">
                          {carouselItems.map(({ ymd, list, past }, idx) => {
                            if (past) return null;
                            const date = parseYmd(ymd);
                            const days = daysUntil(today, ymd);
                            const selected = idx === clampedActiveIdx;
                            const isFirstUpcoming = idx === firstUpcomingIdx;
                            return (
                              <button
                                key={ymd}
                                type="button"
                                className={`waste-hcal-side-row ${selected ? 'active' : ''} ${isFirstUpcoming ? 'is-next' : ''}`}
                                aria-current={selected ? 'true' : undefined}
                                onClick={() => {
                                  centerCard(idx);
                                  haptic('tap');
                                }}
                              >
                                <span className="waste-side-dots" aria-hidden>
                                  {list.map((c) => (
                                    <i key={c.bin.id} style={{ background: c.bin.color }} />
                                  ))}
                                </span>
                                <span className="waste-side-main">
                                  <strong>{list.map((c) => c.bin.name).join(' · ')}</strong>
                                  <span className="muted small">{fmt(date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                                </span>
                                <span className={`waste-side-cd ${isFirstUpcoming ? 'next' : ''}`}>{countdownLabel(days)}</span>
                              </button>
                            );
                          })}
                        </div>
                      </aside>
                    </div>
                  </>
                )}
              </div>
            )}

            {tab === 'list' && (
              <div className="waste-timeline">
                {listGroupedUpcoming.length === 0 && spotlight.length === 0 ? (
                  <p className="muted waste-none">{t('waste.noneUpcoming')}</p>
                ) : (
                  listGroupedUpcoming.map(([ymd, list]) => {
                    const date = parseYmd(ymd);
                    const days = daysUntil(today, ymd);
                    const urgent = days <= 1;
                    const primaryColor = list[0]?.bin.color ?? 'var(--accent)';
                    return (
                      <div
                        key={ymd}
                        className={`waste-day-group ${urgent ? 'urgent' : ''}`}
                        style={{ '--day-c': primaryColor } as CSSProperties}
                      >
                        <div className="waste-cal-leaf" aria-hidden>
                          <strong className="waste-cal-wd">{fmt(date, { weekday: 'long' })}</strong>
                          <span className="waste-cal-date">
                            <span className="waste-cal-num">{date.getDate()}.</span>
                            <span className="waste-cal-mon">{fmt(date, { month: 'short' })}</span>
                          </span>
                        </div>
                        <div className="waste-day-cards">
                          {list.map((col) => {
                            const member = settings.assignMembers && col.bin.memberId ? memberById.get(col.bin.memberId) : undefined;
                            const origDate = col.shiftedFrom ?? col.date;
                            return (
                              <article
                                key={`${col.bin.id}:${col.date}`}
                                className={`waste-col-card ${col.putOut ? 'is-out' : ''}`}
                                style={{ '--bin-c': col.bin.color } as CSSProperties}
                              >
                                <span className="waste-col-accent" aria-hidden />
                                <span className="waste-list-aura" aria-hidden />
                                <div className="waste-col-head">
                                  <div className="waste-list-stage">
                                    <WasteBinSvg
                                      color={col.bin.color}
                                      bodyColor={wasteBinBodyColor(col.bin)}
                                      kind={col.bin.kind}
                                      emblem={col.bin.emblem}
                                      size={60}
                                      putOut={col.putOut}
                                    />
                                    <span className="waste-list-floor" aria-hidden />
                                  </div>
                                  <div className="waste-col-main">
                                    <div className="waste-col-top">
                                      <strong>{col.bin.name}</strong>
                                      <span className={`waste-hcal-cd ${urgent ? 'urgent' : ''} ${col.putOut ? 'done' : ''}`}>
                                        {urgent && !col.putOut && <span className="waste-hcal-live-dot" aria-hidden />}
                                        {countdownLabel(days)}
                                      </span>
                                      {col.shiftedFrom && <span className="waste-shift-pill">{t('waste.shiftedBadge')}</span>}
                                    </div>
                                    {(member || col.bin.notes) && (
                                      <div className="waste-col-sub">
                                        {member && (
                                          <span className="waste-person-tag">
                                            <Avatar member={member} size={20} ring={false} />
                                            {member.name}
                                          </span>
                                        )}
                                        {col.bin.notes && <span className="muted small">{col.bin.notes}</span>}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <div className="waste-col-actions">
                                  {days <= 2 && (
                                    <button
                                      type="button"
                                      className={`btn waste-list-put-btn ${col.putOut ? 'is-done' : 'primary'}`}
                                      onClick={() => {
                                        const nowOut = togglePutOut(col.bin.id, col.date);
                                        playSound(nowOut ? 'todoDone' : 'shopPop');
                                        haptic('tap');
                                      }}
                                    >
                                      {col.putOut ? `✓ ${t('waste.putOutDone')}` : t('waste.markPutOut')}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="btn waste-list-shift-btn"
                                    title={t('waste.shiftOneDayHint')}
                                    onClick={() => {
                                      const nextDay = dayKey(addDays(parseYmd(col.date), 1));
                                      shiftCollection(col.bin.id, origDate, nextDay);
                                      playSound('shopPop');
                                      haptic('tap');
                                    }}
                                  >
                                    +1d
                                  </button>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {tab === 'month' && (
              <div className="waste-month-wrap">
                <div className="waste-month-head">
                  <button type="button" className="icon-btn" aria-label={t('common.back')} onClick={() => setMonthOffset((n) => n - 1)}>
                    ‹
                  </button>
                  <h3>{fmt(monthDate, { month: 'long', year: 'numeric' })}</h3>
                  <button type="button" className="icon-btn" aria-label={t('common.forward')} onClick={() => setMonthOffset((n) => n + 1)}>
                    ›
                  </button>
                  {monthOffset !== 0 && (
                    <button type="button" className="btn small" onClick={() => setMonthOffset(0)}>
                      {t('common.today')}
                    </button>
                  )}
                </div>

                <div className="waste-month-grid">
                  {MONTH_WEEKDAYS.map((d) => (
                    <div key={d} className="waste-month-wd">
                      {t(`meds.weekdays.d${d}`)}
                    </div>
                  ))}
                  {monthCells.map((cell) => (
                    <div
                      key={cell.ymd}
                      className={`waste-month-cell ${cell.inMonth ? '' : 'out'} ${cell.isToday ? 'today' : ''} ${
                        cell.collections.length > 0 ? 'has-bins' : ''
                      }`}
                    >
                      <span className="waste-month-num">{cell.date.getDate()}</span>
                      {cell.collections.length > 0 && (
                        <div className="waste-month-dots">
                          {cell.collections.map((c) => (
                            <span
                              key={`${c.bin.id}:${c.date}`}
                              className="waste-month-pill"
                              style={{ '--bin-c': c.bin.color } as CSSProperties}
                              title={c.bin.name}
                            >
                              <i />
                              <span>{c.bin.name}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'bins' && (
              <div className="waste-bins-grid">
                {visibleBins.map((bin) => {
                  const next = nextCollectionForBin(state, bin.id, today);
                  const member = settings.assignMembers && bin.memberId ? memberById.get(bin.memberId) : undefined;
                  const isNewlyAdded = newlyAddedBinId === bin.id;
                  return (
                    <article
                      key={bin.id}
                      ref={(el) => {
                        if (el) binCardRefs.current.set(bin.id, el);
                        else binCardRefs.current.delete(bin.id);
                      }}
                      className={`waste-bin-card ${bin.active ? '' : 'paused'} ${isNewlyAdded ? 'is-new' : ''}`}
                      style={{ '--bin-c': bin.color } as CSSProperties}
                    >
                      <div className="waste-bin-head">
                        <WasteBinSvg color={bin.color} bodyColor={wasteBinBodyColor(bin)} kind={bin.kind} emblem={bin.emblem} size={54} />
                        <div className="waste-bin-title">
                          <strong>{bin.name}</strong>
                          <span className="waste-rhythm-chip">{scheduleSummary(bin)}</span>
                        </div>
                        {member && <Avatar member={member} size={30} ring={false} />}
                      </div>

                      <div className="waste-bin-next">
                        <span className="muted small">{t('waste.nextCollection')}</span>
                        <strong>
                          {next
                            ? `${fmt(parseYmd(next.date), { weekday: 'short', day: 'numeric', month: 'short' })} · ${countdownLabel(daysUntil(today, next.date))}`
                            : '–'}
                        </strong>
                      </div>

                      <div className="waste-bin-foot">
                        <button type="button" className="btn small" onClick={() => toggleActive(bin.id)}>
                          {bin.active ? t('meds.pause') : t('meds.resume')}
                        </button>
                        <button type="button" className="btn small" onClick={() => setEditing({ bin, isNew: false })}>
                          {t('common.edit')}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {editing && (
        <WasteEditor
          initial={editing.bin}
          isNew={editing.isNew}
          assignMembers={settings.assignMembers}
          onSave={(b) => {
            upsertBin(b);
            playSound('eventSaved');
            haptic('hit');
            const wasNew = editing.isNew;
            setEditing(null);
            if (wasNew) {
              setTab('bins');
              setNewlyAddedBinId(b.id);
            }
          }}
          onDelete={
            editing.isNew
              ? undefined
              : () => {
                  removeBin(editing.bin.id);
                  setEditing(null);
                }
          }
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

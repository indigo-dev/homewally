import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ChangeEvent } from 'react';
import { Avatar } from '../components/Avatar';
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
  upcomingCollections,
  useWaste,
  useWasteSettings,
  wasteBinBodyColor,
  type WasteBin,
  type WasteBinKind,
  type WasteCollection,
} from '../lib/waste';
import { useStore } from '../store';
import { WasteBinSvg } from './WasteBinSvg';
import { WasteEditor } from './WasteEditor';
import './waste.css';

type WasteTab = 'upcoming' | 'month' | 'bins';

const QUICK_SET: WasteBinKind[] = ['residual', 'paper', 'plastic', 'bio'];

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function daysUntil(today: Date, ymd: string): number {
  return Math.round((startOfDay(parseYmd(ymd)).getTime() - startOfDay(today).getTime()) / 86_400_000);
}

function countdownLabel(days: number): string {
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
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const [activeIdx, setActiveIdx] = useState(0);

  const [tab, setTab] = useState<WasteTab>('upcoming');
  const [monthOffset, setMonthOffset] = useState(0);
  const [editing, setEditing] = useState<{ bin: WasteBin; isNew: boolean } | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const defaultNewMemberId = undefined;

  const visibleBins = bins;

  const upcoming = useMemo(() => upcomingCollections(state, today, 35), [state, today]);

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

  const clampedActiveIdx = groupedUpcoming.length > 0 ? Math.min(activeIdx, groupedUpcoming.length - 1) : 0;

  const centerCard = useCallback((idx: number, instant = false) => {
    const track = hcalRef.current;
    const card = cardRefs.current[idx];
    if (!track || !card) return;
    const targetLeft = card.offsetLeft + card.offsetWidth / 2 - track.clientWidth / 2;
    const reduced = instant || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: Math.max(0, targetLeft), behavior: reduced ? 'auto' : 'smooth' });
    setActiveIdx(idx);
  }, []);

  const scrollHorizontal = (dir: -1 | 1) => {
    if (groupedUpcoming.length === 0) return;
    const next = Math.max(0, Math.min(groupedUpcoming.length - 1, clampedActiveIdx + dir));
    centerCard(next);
    haptic('tap');
  };

  // Track which card sits in the center wheel selection frame (rAF-batched for smooth 60fps tablet scrolling).
  useEffect(() => {
    if (tab !== 'upcoming' || settings.viewMode !== 'horizontal') return;
    const track = hcalRef.current;
    if (!track) return;
    let raf = 0;
    const updateCenter = () => {
      raf = 0;
      const mid = track.scrollLeft + track.clientWidth / 2;
      let best = 0;
      let bestDist = Infinity;
      for (let i = 0; i < groupedUpcoming.length; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;
        const cardMid = el.offsetLeft + el.offsetWidth / 2;
        const dist = Math.abs(cardMid - mid);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      }
      setActiveIdx((prev) => (prev === best ? prev : best));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(updateCenter);
    };
    track.addEventListener('scroll', onScroll, { passive: true });
    const initRaf = requestAnimationFrame(() => centerCard(0, true));
    return () => {
      track.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
      cancelAnimationFrame(initRaf);
    };
  }, [tab, settings.viewMode, groupedUpcoming.length, centerCard]);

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
      <div className="waste-toolbar">
        <div className="segmented" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'upcoming'}
            className={tab === 'upcoming' ? 'active' : ''}
            onClick={() => setTab('upcoming')}
          >
            {t('waste.tabUpcoming')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'month'}
            className={tab === 'month' ? 'active' : ''}
            onClick={() => setTab('month')}
          >
            {t('waste.tabMonth')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'bins'}
            className={tab === 'bins' ? 'active' : ''}
            onClick={() => setTab('bins')}
          >
            {t('waste.tabBins')}
          </button>
        </div>

        <div style={{ flex: 1 }} />

        <input ref={fileRef} type="file" accept=".ics,text/calendar" hidden onChange={onIcsFile} />
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
          📥 {t('waste.importIcsBtn')}
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            haptic('tap');
            setEditing({ bin: newWasteBin('residual', today, defaultNewMemberId), isNew: true });
          }}
        >
          {t('waste.addBtn')}
        </button>
      </div>

      {importMsg && (
        <div className="waste-toast" role="status">
          <span>{importMsg}</span>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={() => setImportMsg(null)}>
            ✕
          </button>
        </div>
      )}

      <div className="waste-scroll">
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
            {/* Spotlight banner for Today / Tomorrow (list view only; horizontal view highlights them directly at the front) */}
            {tab === 'upcoming' && settings.viewMode === 'list' && spotlight.length > 0 && (
              <section className="waste-spotlight" aria-label={t('waste.spotlightTitle')}>
                <div className="waste-spot-head">
                  <span className="waste-spot-kicker">🚛 {t('waste.spotlightTitle')}</span>
                </div>
                <div className="waste-spot-grid">
                  {spotlight.map((col) => {
                    const isToday = col.date === todayKey;
                    const member = col.bin.memberId ? memberById.get(col.bin.memberId) : undefined;
                    return (
                      <button
                        key={`${col.bin.id}:${col.date}`}
                        type="button"
                        className={`waste-spot-card ${col.putOut ? 'is-out' : ''}`}
                        style={{ '--bin-c': col.bin.color } as CSSProperties}
                        aria-pressed={col.putOut}
                        onClick={() => {
                          const nowOut = togglePutOut(col.bin.id, col.date);
                          playSound(nowOut ? 'todoDone' : 'shopPop');
                          haptic('tap');
                        }}
                      >
                        <span className="waste-spot-bar" aria-hidden />
                        <WasteBinSvg
                          color={col.bin.color}
                          bodyColor={wasteBinBodyColor(col.bin)}
                          kind={col.bin.kind}
                          emblem={col.bin.emblem}
                          size={58}
                          putOut={col.putOut}
                        />
                        <div className="waste-spot-info">
                          <span className={`waste-when-badge ${isToday ? 'today' : 'tomorrow'}`}>
                            {isToday ? t('common.today') : t('common.tomorrow')}
                          </span>
                          <strong>{col.bin.name}</strong>
                          <div className="waste-spot-meta">
                            {member && (
                              <span className="waste-person-tag">
                                <Avatar member={member} size={18} ring={false} />
                                {member.name}
                              </span>
                            )}
                            <span className={`waste-out-pill ${col.putOut ? 'done' : ''}`}>
                              {col.putOut ? `✓ ${t('waste.putOutDone')}` : t('waste.markPutOut')}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {tab === 'upcoming' && settings.viewMode === 'horizontal' && (
              <div className="waste-hcal-stage">
                {groupedUpcoming.length === 0 ? (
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
                        <span className="waste-hcal-counter muted small">
                          {clampedActiveIdx + 1} / {groupedUpcoming.length}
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
                          disabled={clampedActiveIdx >= groupedUpcoming.length - 1}
                          onClick={() => scrollHorizontal(1)}
                        >
                          ›
                        </button>
                      </div>
                    </div>

                    <div
                      className="waste-hcal-viewport"
                      style={
                        { '--active-bin-c': groupedUpcoming[clampedActiveIdx]?.[1]?.[0]?.bin.color ?? 'var(--accent)' } as CSSProperties
                      }
                    >
                      <div className="waste-hcal-reticle" aria-hidden>
                        <span className="waste-hcal-pointer" />
                      </div>
                      <div className="waste-hcal-track" ref={hcalRef}>
                        {groupedUpcoming.map(([ymd, list], idx) => {
                          const date = parseYmd(ymd);
                          const days = daysUntil(today, ymd);
                          const urgent = days <= 1;
                          const allOut = list.length > 0 && list.every((c) => c.putOut);
                          const primaryColor = list[0]?.bin.color ?? 'var(--accent)';
                          const isMulti = list.length > 1;
                          const dist = Math.abs(idx - clampedActiveIdx);
                          const posClass = dist === 0 ? 'is-center' : dist === 1 ? 'is-near' : 'is-far';
                          return (
                            <section
                              key={ymd}
                              ref={(el) => {
                                cardRefs.current[idx] = el;
                              }}
                              className={`waste-hcal-card ${posClass} ${urgent ? 'urgent' : ''} ${allOut ? 'all-out' : ''} ${isMulti ? 'is-multi' : ''}`}
                              style={{ '--bin-c': primaryColor } as CSSProperties}
                              onClick={
                                dist !== 0
                                  ? () => {
                                      centerCard(idx);
                                      haptic('tap');
                                    }
                                  : undefined
                              }
                            >
                              <header className="waste-hcal-head">
                                <div className="waste-hcal-date">
                                  <span className="waste-hcal-wd">{fmt(date, { weekday: 'short' })}</span>
                                  <strong className="waste-hcal-day-num">{date.getDate()}</strong>
                                  <span className="waste-hcal-mon">{fmt(date, { month: 'short' })}</span>
                                </div>
                                <span className={`waste-cd-pill ${urgent || dist === 0 ? 'urgent' : ''}`}>{countdownLabel(days)}</span>
                              </header>

                              <div className={`waste-hcal-bins ${isMulti ? 'multi' : 'single'}`}>
                                {list.map((col) => {
                                  const member = col.bin.memberId ? memberById.get(col.bin.memberId) : undefined;
                                  const origDate = col.shiftedFrom ?? col.date;
                                  const svgSize = isMulti ? (dist === 0 ? 72 : 54) : dist === 0 ? 104 : 74;
                                  return (
                                    <div
                                      key={`${col.bin.id}:${col.date}`}
                                      className={`waste-hcal-bin ${col.putOut ? 'is-out' : ''}`}
                                      style={{ '--bin-c': col.bin.color } as CSSProperties}
                                    >
                                      <div className="waste-hcal-bin-stage">
                                        <WasteBinSvg
                                          color={col.bin.color}
                                          bodyColor={wasteBinBodyColor(col.bin)}
                                          kind={col.bin.kind}
                                          emblem={col.bin.emblem}
                                          size={svgSize}
                                          putOut={col.putOut}
                                        />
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
                                      <div className="waste-hcal-actions" onClick={(e) => e.stopPropagation()}>
                                        {days <= 2 && (
                                          <button
                                            type="button"
                                            className={`btn small waste-hcal-put-btn ${col.putOut ? '' : 'primary'}`}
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
                                          className="btn small"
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
                                    </div>
                                  );
                                })}
                              </div>
                            </section>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {tab === 'upcoming' && settings.viewMode === 'list' && (
              <div className="waste-timeline">
                {groupedUpcoming.length === 0 ? (
                  <p className="muted waste-none">{t('waste.noneUpcoming')}</p>
                ) : (
                  groupedUpcoming.map(([ymd, list]) => {
                    const date = parseYmd(ymd);
                    const days = daysUntil(today, ymd);
                    const urgent = days <= 1;
                    return (
                      <div key={ymd} className={`waste-day-group ${urgent ? 'urgent' : ''}`}>
                        <div className="waste-cal-leaf" aria-hidden>
                          <span className="waste-cal-wd">{fmt(date, { weekday: 'short' })}</span>
                          <strong className="waste-cal-num">{date.getDate()}</strong>
                          <span className="waste-cal-mon">{fmt(date, { month: 'short' })}</span>
                        </div>
                        <div className="waste-day-cards">
                          {list.map((col) => {
                            const member = col.bin.memberId ? memberById.get(col.bin.memberId) : undefined;
                            const origDate = col.shiftedFrom ?? col.date;
                            return (
                              <article
                                key={`${col.bin.id}:${col.date}`}
                                className={`waste-col-card ${col.putOut ? 'is-out' : ''}`}
                                style={{ '--bin-c': col.bin.color } as CSSProperties}
                              >
                                <span className="waste-col-accent" aria-hidden />
                                <div className="waste-col-head">
                                  <WasteBinSvg
                                    color={col.bin.color}
                                    bodyColor={wasteBinBodyColor(col.bin)}
                                    kind={col.bin.kind}
                                    emblem={col.bin.emblem}
                                    size={46}
                                    putOut={col.putOut}
                                  />
                                  <div className="waste-col-main">
                                    <div className="waste-col-top">
                                      <strong>{col.bin.name}</strong>
                                      <span className={`waste-cd-pill ${urgent ? 'urgent' : ''}`}>{countdownLabel(days)}</span>
                                      {col.shiftedFrom && <span className="waste-shift-pill">{t('waste.shiftedBadge')}</span>}
                                    </div>
                                    {(member || col.bin.notes) && (
                                      <div className="waste-col-sub">
                                        {member && (
                                          <span className="waste-person-tag">
                                            <Avatar member={member} size={18} ring={false} />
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
                                      className={`btn small ${col.putOut ? '' : 'primary'}`}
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
                                    className="btn small"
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
                  const member = bin.memberId ? memberById.get(bin.memberId) : undefined;
                  return (
                    <article
                      key={bin.id}
                      className={`waste-bin-card ${bin.active ? '' : 'paused'}`}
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
          onSave={(b) => {
            upsertBin(b);
            playSound('eventSaved');
            haptic('tap');
            setEditing(null);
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

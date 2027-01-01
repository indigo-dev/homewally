import { memo, startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { persisted } from '../lib/persisted';
import type { CalEvent, DayMarks, Member } from '../types';
import { useStore } from '../store';
import {
  addDays,
  dayKey,
  fmt,
  fmtClock,
  fmtHHMM,
  fmtTime,
  isSameDay,
  minutes,
  overlaps,
  startOfDay,
  TIMEGRID_BUF_DAYS,
} from '../lib/dates';
import { t, useLanguage } from '../i18n';
import { useMinute } from '../lib/clock';
import { useSize } from '../lib/hooks';
import { AvatarStack } from '../components/Avatar';
import { LocalMark } from '../components/Icon';
import { markClass, membersOf, stripe, tint, useLongPressCreate, useSnapScroll, type ViewProps } from './common';
import { CREATE_LONG_PRESS_MS } from './common';
import { AllDayChip } from './AllDayChip';
import { DayWeather } from './DayWeather';
import { useSourceData } from '../modules/dataSources';
import '../modules/registerDataSources';

export interface SchoolBand {
  member: Member;
  startMin: number;
  endMin: number;
  start: string;
  end: string;
}

export type DayBlock =
  | {
      kind: 'event';
      e: CalEvent;
      parallel?: number;
      top: number; // minutes from window start
      bottom: number;
      col: number;
      cols: number;
      span: number;
    }
  | {
      kind: 'school';
      band: SchoolBand;
      top: number; // minutes from window start
      bottom: number;
      col: number;
      cols: number;
      span: number;
    };

export const MIN_DURATION = 25;
/** px per hour chosen by pinching; stored per device */
const ZOOM_KEY = 'fc.hourHeight';
const MAX_HOUR = 280;
export const MIN_EVENT_PX = 16;
export const MIN_SCHOOL_PX = 20;
const GUTTER_W = 56;

const zoomStore = persisted<number | null>(ZOOM_KEY, (raw) => (typeof raw === 'number' && raw > 0 ? raw : null));
const loadZoom = () => zoomStore.get();
const saveZoom = (v: number) => zoomStore.set(Math.round(v));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export interface DraftRange {
  dayIndex: number;
  startMin: number;
  endMin: number;
}

export const DRAFT_STEP_MIN = 15;
export const DRAFT_DEFAULT_MIN = 60;
export const DRAFT_MIN_SPAN = 30;

/** Formats minutes since midnight (0..1435) as `HH:MM`. */
export function minutesToHm(totalMin: number): string {
  const clamped = clamp(Math.round(totalMin), 0, 23 * 60 + 55);
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Computes an initial 1-hour time block snapped to 15-minute increments for long-press creation. */
export function initialDraftRange(dayIndex: number, offsetMinFromWinStart: number, winStartMin: number, winEndMin: number): DraftRange {
  const maxEnd = Math.min(23 * 60 + 55, winEndMin);
  const maxStart = Math.max(winStartMin, maxEnd - DRAFT_MIN_SPAN);
  const startMin = clamp(winStartMin + Math.floor(offsetMinFromWinStart / DRAFT_STEP_MIN) * DRAFT_STEP_MIN, winStartMin, maxStart);
  const endMin = Math.min(maxEnd, Math.max(startMin + DRAFT_MIN_SPAN, startMin + DRAFT_DEFAULT_MIN));
  return { dayIndex, startMin, endMin };
}

/** Updates a long-press draft block vertically in 15-minute increments (supports dragging up or down). */
export function updateDraftRange(
  anchorStartMin: number,
  dayIndex: number,
  currentMin: number,
  winStartMin: number,
  winEndMin: number,
): DraftRange {
  const maxEnd = Math.min(23 * 60 + 55, winEndMin);
  const snapped = clamp(Math.round(currentMin / DRAFT_STEP_MIN) * DRAFT_STEP_MIN, winStartMin, maxEnd);
  if (snapped >= anchorStartMin) {
    return { dayIndex, startMin: anchorStartMin, endMin: Math.min(maxEnd, Math.max(anchorStartMin + DRAFT_MIN_SPAN, snapped)) };
  }
  return { dayIndex, startMin: Math.max(winStartMin, Math.min(anchorStartMin - DRAFT_MIN_SPAN, snapped)), endMin: anchorStartMin };
}

/** Grid line step in minutes at a given hour height. */
function lineStep(h: number): number {
  return h >= 200 ? 15 : h >= 90 ? 30 : 60;
}
/** Time label step in minutes at a given hour height. */
function labelStep(h: number): number {
  return h >= 240 ? 15 : h >= 110 ? 30 : h < 22 ? 120 : 60;
}

/** Current-time indicator in today's column; subscribes to `useMinute()` alone so the grid stays static on clock ticks. */
function NowLine({ winStartMs, hours }: { winStartMs: number; hours: number }) {
  const now = useMinute();
  const nowMin = (now.getTime() - winStartMs) / 60000;
  if (nowMin < 0 || nowMin > hours * 60) return null;
  return <div className="tg-now" style={{ top: `calc(${nowMin} * var(--tg-ppm))` }} />;
}

interface Pinch {
  x0: number;
  y0: number;
  h0: number;
  n0: number;
  axis: 'x' | 'y' | null;
  /** minute under the fingers when the pinch started */
  minute0: number;
  /** latest clamped hour height & midpoint Y to persist once on release */
  lastH: number;
  lastMidY: number;
  /** cached viewport top of `.tg-body` so pinch move avoids repeated layout reads */
  bodyTop: number;
  /** horizontal finger position across the day columns, 0..1 */
  frac: number;
  focalDay: Date;
  lastN: number;
}

/**
 * Unified side-by-side layout for ALL timed blocks of a day — regardless of source
 * (subscribed ICS calendars, local family calendar, Mini-App reminders, birthdays, demo events,
 * and timetable school bands). Also accounts for the rendered minimum pixel height at the
 * current zoom level so short stacked items never visually overlap either.
 */
export function layoutDay(
  events: readonly CalEvent[],
  winStart: Date,
  winEnd: Date,
  schoolBands: readonly SchoolBand[] = [],
  pxPerMin = 1,
  columnWidth = Infinity,
): DayBlock[] {
  const total = Math.max(0, (winEnd.getTime() - winStart.getTime()) / 60000);
  if (total === 0) return [];
  const winStartMs = winStart.getTime();
  const winStartMin = winStart.getHours() * 60 + winStart.getMinutes();
  const minDur = Math.min(MIN_DURATION, total);
  const eventVisualMin = pxPerMin > 0 ? Math.max(minDur, (MIN_EVENT_PX + 2) / pxPerMin) : minDur;
  const schoolVisualMin = pxPerMin > 0 ? Math.max(minDur, (MIN_SCHOOL_PX + 2) / pxPerMin) : minDur;

  type Internal = DayBlock & { collisionBottom: number; sortKey: string };
  const items: Internal[] = [];

  for (const e of events) {
    let top = (e.start.getTime() - winStartMs) / 60000;
    let bottom = (e.end.getTime() - winStartMs) / 60000;
    top = Math.max(0, Math.min(top, total - minDur));
    bottom = Math.min(total, Math.max(bottom, top + minDur));
    items.push({
      kind: 'event',
      e,
      top,
      bottom,
      col: 0,
      cols: 1,
      span: 1,
      collisionBottom: Math.max(bottom, top + eventVisualMin),
      sortKey: `1:${e.key}`,
    });
  }

  for (const band of schoolBands) {
    let top = band.startMin - winStartMin;
    let bottom = band.endMin - winStartMin;
    top = Math.max(0, Math.min(top, total - minDur));
    bottom = Math.min(total, Math.max(bottom, top + minDur));
    items.push({
      kind: 'school',
      band,
      top,
      bottom,
      col: 0,
      cols: 1,
      span: 1,
      collisionBottom: Math.max(bottom, top + schoolVisualMin),
      sortKey: `0:${band.member.id}`,
    });
  }

  items.sort(
    (a, b) =>
      a.top - b.top ||
      b.collisionBottom - a.collisionBottom ||
      b.bottom - a.bottom ||
      (a.kind === 'school' ? 0 : 1) - (b.kind === 'school' ? 0 : 1) ||
      a.sortKey.localeCompare(b.sortKey),
  );

  let cluster: Internal[] = [];
  let colEnds: number[] = [];
  let clusterEnd = -1;
  const visible: Internal[] = [];
  const flush = () => {
    const cols = colEnds.length;
    if (cols === 0) return;
    const first = cluster[0];
    if (
      cols > 1 &&
      columnWidth / cols < 100 &&
      first.kind === 'event' &&
      cluster.every((b) => b.kind === 'event' && b.bottom > cluster[cluster.length - 1].top)
    ) {
      first.parallel = cluster.length;
      first.bottom = Math.max(...cluster.map((b) => b.bottom));
      visible.push(first);
      cluster = [];
      colEnds = [];
      return;
    }
    visible.push(...cluster);
    for (const p of cluster) p.cols = cols;
    // Expand items rightwards into free columns that do not vertically collide with them.
    for (const p of cluster) {
      let span = 1;
      while (p.col + span < cols) {
        const nextCol = p.col + span;
        const blocked = cluster.some((q) => q.col === nextCol && q.top < p.collisionBottom && p.top < q.collisionBottom);
        if (blocked) break;
        span++;
      }
      p.span = span;
    }
    cluster = [];
    colEnds = [];
  };

  for (const p of items) {
    if (p.top >= clusterEnd) flush();
    let col = colEnds.findIndex((end) => end <= p.top);
    if (col === -1) {
      col = colEnds.length;
      colEnds.push(p.collisionBottom);
    } else {
      colEnds[col] = p.collisionBottom;
    }
    p.col = col;
    cluster.push(p);
    clusterEnd = Math.max(clusterEnd, p.collisionBottom);
  }
  flush();

  return visible.map((item) =>
    item.kind === 'school'
      ? {
          kind: 'school',
          band: item.band,
          top: item.top,
          bottom: item.bottom,
          col: item.col,
          cols: item.cols,
          span: item.span,
        }
      : {
          kind: 'event',
          e: item.e,
          ...(item.parallel ? { parallel: item.parallel } : {}),
          top: item.top,
          bottom: item.bottom,
          col: item.col,
          cols: item.cols,
          span: item.span,
        },
  );
}

interface DayColumn {
  d: Date;
  iso: string;
  dk: string;
  mk: DayMarks | undefined;
  winStart: Date;
  winEnd: Date;
  winStartMs: number;
  isToday: boolean;
  schoolBands: SchoolBand[];
  dayEvents: CalEvent[];
  /** changes whenever something visible changes */
  sig: string;
}

interface ColumnProps {
  day: DayColumn;
  dayIdx: number;
  days: number;
  hours: number;
  pxPerMin: number;
  colWidth: number;
  draft: DraftRange | null;
  memberById: Map<string, Member>;
  onEvent: ViewProps['onEvent'];
  onDay: ViewProps['onDay'];
  onOpenTimetable?: (memberId: string) => void;
}

/** One day. It keeps its picture while others come and go, so scrolling on never draws the whole tape again. */
const GridColumn = memo(
  function GridColumn({ day, dayIdx, days, hours, pxPerMin, colWidth, draft, memberById, onEvent, onDay, onOpenTimetable }: ColumnProps) {
    const { d, mk, isToday, winStartMs } = day;
    const winStartMin = day.winStart.getHours() * 60;
    // one layout for everything that has a time, at the current zoom
    const placed = useMemo(
      () => layoutDay(day.dayEvents, day.winStart, day.winEnd, day.schoolBands, pxPerMin, colWidth),
      [day, pxPerMin, colWidth],
    );
    return (
      <div data-day-idx={dayIdx} className={`tg-col ${isToday ? 'today' : ''} ${markClass(mk)}`}>
        {draft && (
          <div
            className="tg-draft-event"
            style={{
              top: `calc(${draft.startMin - winStartMin} * var(--tg-ppm) + 1px)`,
              height: `max(${MIN_EVENT_PX}px, calc(${draft.endMin - draft.startMin} * var(--tg-ppm) - 2px))`,
            }}
          >
            <span>{t('calendar.local.newTitle')}</span>
            <small>
              {fmtHHMM(minutesToHm(draft.startMin))} – {fmtHHMM(minutesToHm(draft.endMin))}
            </small>
          </div>
        )}
        {placed.map((item, index) => {
          const inset = item.cols >= 4 ? 1 : 2;
          const approxW = (colWidth * item.span) / item.cols;
          if (item.kind === 'school') {
            const { band, top, bottom, col, cols, span } = item;
            const narrow = approxW < 92;
            const timeLabel = `${fmtHHMM(band.start)}–${fmtHHMM(band.end)}`;
            return (
              <div
                key={`school:${band.member.id}`}
                className={`tg-school-band ${narrow ? 'narrow' : ''}`}
                style={
                  {
                    '--kid': band.member.color,
                    top: `calc(${top} * var(--tg-ppm) + 1px)`,
                    height: `max(${MIN_SCHOOL_PX}px, calc(${bottom - top} * var(--tg-ppm) - 2px))`,
                    left: `calc(${(col / cols) * 100}% + ${inset}px)`,
                    width: `calc(${(span / cols) * 100}% - ${inset * 2}px)`,
                  } as CSSProperties
                }
              >
                <button
                  type="button"
                  className="tg-school-tag"
                  onClick={() => onOpenTimetable?.(band.member.id)}
                  title={`${band.member.name} · ${t('dashboard.school')} ${timeLabel}`}
                >
                  <span aria-hidden>🎒</span>
                  <span className="tg-school-who">{band.member.name}</span>
                  {!narrow && <span className="tg-school-span">{days === 1 ? timeLabel : fmtHHMM(band.end)}</span>}
                </button>
              </div>
            );
          }
          const { e, top, bottom, col, cols, span } = item;
          const ms = membersOf(e, memberById);
          const freeHeight = ((placed[index + 1]?.top ?? hours * 60) - top) * pxPerMin - 2;
          const minHeight = item.parallel && freeHeight >= 44 ? 44 : MIN_EVENT_PX;
          const height = Math.max(minHeight, (bottom - top) * pxPerMin - 2);
          const compact = height < 40;
          const narrow = approxW < 76;
          const showAvatars = !compact && approxW >= 88;
          return (
            <button
              key={e.key}
              className={`tg-event ${compact ? 'compact' : ''} ${narrow ? 'narrow' : ''}`}
              style={{
                top: `calc(${top} * var(--tg-ppm) + 1px)`,
                height: `max(${minHeight}px, calc(${bottom - top} * var(--tg-ppm) - 2px))`,
                left: `calc(${(col / cols) * 100}% + ${inset}px)`,
                width: `calc(${(span / cols) * 100}% - ${inset * 2}px)`,
                background: tint(ms[0]?.color ?? '#888'),
              }}
              onClick={() => (item.parallel ? onDay?.(d) : onEvent(e))}
            >
              <span className="ev-stripe" style={{ background: stripe(ms) }} />
              <span className="ev-body">
                <span className="ev-title">
                  {!item.parallel && e.localId && <LocalMark title={t('calendar.local.badge')} />}
                  {item.parallel ? t('calendar.parallel', { n: item.parallel }) : e.title}
                </span>
                {!compact && !item.parallel && (
                  <span className="ev-time">
                    {fmtTime(e.start)} – {fmtTime(e.end)}
                    {e.location ? ` · ${e.location}` : ''}
                  </span>
                )}
              </span>
              {!item.parallel && showAvatars && days === 1 && <AvatarStack members={ms} size={24} />}
              {!item.parallel && showAvatars && days > 1 && ms.length > 1 && <AvatarStack members={ms} size={18} />}
            </button>
          );
        })}
        {isToday && <NowLine winStartMs={winStartMs} hours={hours} />}
      </div>
    );
  },
  (a, b) =>
    a.day.sig === b.day.sig &&
    a.day.isToday === b.day.isToday &&
    a.dayIdx === b.dayIdx &&
    a.days === b.days &&
    a.hours === b.hours &&
    a.pxPerMin === b.pxPerMin &&
    a.colWidth === b.colWidth &&
    a.draft === b.draft &&
    a.memberById === b.memberById &&
    a.onEvent === b.onEvent &&
    a.onDay === b.onDay &&
    a.onOpenTimetable === b.onOpenTimetable,
);

interface Props extends ViewProps {
  /** number of day columns, 1–7; 7 = calendar week */
  days: number;
  /** bumps when user taps "Today" so the continuous tape always scrolls back to anchor */
  jumpNonce?: number;
  /** pinch sideways: new number of days and the first day to show; `commit = false` previews mid-gesture */
  onDayCount?: (n: number, start?: Date, commit?: boolean) => void;
  /** tap a school band header to open that child's timetable */
  onOpenTimetable?: (memberId: string) => void;
}

export const TimeGridView = memo(function TimeGridView({
  date,
  now,
  events,
  onEvent,
  marks,
  days,
  jumpNonce = 0,
  onDayCount,
  onOpenTimetable,
  onDay,
  onAnchorChange,
  onLiveDate,
  onCreateEvent,
}: Props) {
  const { settings, selectedIds, memberById } = useStore();
  useLanguage();
  const { data: weather, feed: weatherFeed } = useSourceData('weather');
  const wx = useMemo(() => new Map(weather?.days.map((d) => [d.date, d])), [weather]);
  const dayPress = useLongPressCreate(onCreateEvent);
  const first = useMemo(() => startOfDay(date), [date]);
  const bufStart = useMemo(() => addDays(first, -TIMEGRID_BUF_DAYS), [first]);
  const totalDays = days + TIMEGRID_BUF_DAYS * 2;
  const dayList = useMemo(() => Array.from({ length: totalDays }, (_, i) => addDays(bufStart, i)), [bufStart, totalDays]);
  const { data: school, feed: schoolFeed } = useSourceData('school', { from: bufStart, days: totalDays });
  const h0 = settings.dayStartHour;
  const h1 = Math.max(settings.dayEndHour, h0 + 1);
  const hours = h1 - h0;

  const [scrollRef, size] = useSize<HTMLDivElement>();
  const [stickyRef, stickySize] = useSize<HTMLDivElement>();
  const rootRef = useRef<HTMLDivElement>(null);
  const hoursRowRef = useRef<HTMLDivElement>(null);
  const stickyH = stickySize.height > 0 ? stickySize.height : 52;
  const bodyH = Math.max(0, size.height - stickyH);
  const fit = bodyH > 0 ? bodyH / hours : 0;
  const auto = Math.max(40, Math.floor(fit) || 52);
  // zooming out stops when the whole day fits on screen
  const minH = fit > 0 ? Math.min(fit, auto) : 20;
  const [zoom, setZoom] = useState<number | null>(loadZoom);
  const [pinching, setPinching] = useState(false);
  const [draft, setDraft] = useState<DraftRange | null>(null);
  const hourHeight = zoom == null ? auto : clamp(zoom, minH, MAX_HOUR);
  const pxPerMin = hourHeight / 60;
  const colWidth = size.width > GUTTER_W ? (size.width - GUTTER_W) / days : 120;
  const didScroll = useRef(false);

  useSnapScroll({
    ref: scrollRef,
    axis: 'x',
    before: TIMEGRID_BUF_DAYS,
    stepPx: colWidth,
    anchorKey: `${days}|${first.getTime()}|${jumpNonce}`,
    paused: pinching || draft !== null,
    edgeMargin: 6,
    onShift: (delta) => onAnchorChange?.(addDays(first, delta)),
    onLiveShift: (delta) => onLiveDate?.(delta === 0 ? null : addDays(first, delta)),
  });

  // When the grid is taller than the screen, scroll to the current hour once.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || didScroll.current || size.height === 0) return;
    didScroll.current = true;
    const target = (new Date().getHours() - h0 - 1) * hourHeight;
    if (target > 0) el.scrollTop = target;
  }, [size.height, hourHeight, h0, scrollRef]);

  // latest values for the native gesture listeners
  const live = useRef({ hourHeight, minH, days, first, onDayCount });
  useLayoutEffect(() => {
    live.current = { hourHeight, minH, days, first, onDayCount };
  });

  const draftEnv = useRef({ pxPerMin, winStartMin: h0 * 60, winEndMin: h1 * 60, dayList, onCreateEvent });
  useLayoutEffect(() => {
    draftEnv.current = { pxPerMin, winStartMin: h0 * 60, winEndMin: h1 * 60, dayList, onCreateEvent };
  });

  // Long-press on empty column space to create a 1-hour event and drag vertically in 15-min steps.
  // Non-passive `touchmove` is attached ONLY after activation so normal scrolling remains on the compositor thread.
  useEffect(() => {
    const body = scrollRef.current;
    if (!body) return;

    let timer: number | undefined;
    let active: {
      kind: 'touch' | 'mouse';
      colTop: number;
      x0: number;
      y0: number;
      anchorMin: number;
      hasDragged: boolean;
      range: DraftRange;
    } | null = null;
    let pendingStart: { kind: 'touch' | 'mouse'; col: HTMLElement; dayIndex: number; x0: number; y0: number } | null = null;
    let moveListening = false;

    const onActiveTouchMove = (e: TouchEvent) => {
      if (!active || active.kind !== 'touch') return;
      if (e.touches.length > 1) {
        cleanup(false);
        return;
      }
      e.preventDefault();
      updateAt(e.touches[0].clientY);
    };

    const onActiveMouseMove = (e: MouseEvent) => {
      if (!active || active.kind !== 'mouse') return;
      updateAt(e.clientY);
    };

    const detachActiveMove = () => {
      if (!moveListening) return;
      moveListening = false;
      window.removeEventListener('touchmove', onActiveTouchMove);
      window.removeEventListener('mousemove', onActiveMouseMove);
    };

    const updateAt = (clientY: number) => {
      if (!active) return;
      if (!active.hasDragged && Math.abs(clientY - active.y0) <= 6) return;
      active.hasDragged = true;
      const env = draftEnv.current;
      const currentMin = env.winStartMin + (clientY - active.colTop) / env.pxPerMin;
      const next = updateDraftRange(active.anchorMin, active.range.dayIndex, currentMin, env.winStartMin, env.winEndMin);
      if (next.startMin !== active.range.startMin || next.endMin !== active.range.endMin) {
        active.range = next;
        setDraft(next);
      }
    };

    const cleanup = (commit: boolean) => {
      window.clearTimeout(timer);
      timer = undefined;
      pendingStart = null;
      detachActiveMove();
      const finished = active;
      active = null;
      if (finished) {
        setDraft(null);
        const env = draftEnv.current;
        const targetDay = env.dayList[finished.range.dayIndex];
        if (commit && targetDay && env.onCreateEvent) {
          env.onCreateEvent(targetDay, minutesToHm(finished.range.startMin), minutesToHm(finished.range.endMin));
        }
      }
    };

    const begin = (kind: 'touch' | 'mouse', target: EventTarget | null, x0: number, y0: number) => {
      const env = draftEnv.current;
      if (!env.onCreateEvent) return;
      const el = target as HTMLElement | null;
      if (!el || el.closest('.tg-event, .tg-school-tag, button')) return;
      const col = el.closest<HTMLElement>('.tg-col[data-day-idx]');
      if (!col) return;
      const dayIndex = Number(col.dataset.dayIdx);
      if (!Number.isInteger(dayIndex)) return;

      cleanup(false);
      pendingStart = { kind, col, dayIndex, x0, y0 };
      timer = window.setTimeout(() => {
        timer = undefined;
        const p = pendingStart;
        pendingStart = null;
        if (!p) return;
        const cur = draftEnv.current;
        const colTop = p.col.getBoundingClientRect().top;
        const initial = initialDraftRange(p.dayIndex, (p.y0 - colTop) / cur.pxPerMin, cur.winStartMin, cur.winEndMin);
        active = {
          kind: p.kind,
          colTop,
          x0: p.x0,
          y0: p.y0,
          anchorMin: initial.startMin,
          hasDragged: false,
          range: initial,
        };
        window.getSelection?.()?.removeAllRanges();
        setDraft(initial);
        moveListening = true;
        if (p.kind === 'touch') {
          window.addEventListener('touchmove', onActiveTouchMove, { passive: false });
        } else {
          window.addEventListener('mousemove', onActiveMouseMove);
        }
      }, CREATE_LONG_PRESS_MS);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        cleanup(false);
        return;
      }
      begin('touch', e.target, e.touches[0].clientX, e.touches[0].clientY);
    };

    const onIdleTouchMove = (e: TouchEvent) => {
      if (!pendingStart || pendingStart.kind !== 'touch') return;
      if (e.touches.length !== 1) {
        cleanup(false);
        return;
      }
      const t0 = e.touches[0];
      if (Math.hypot(t0.clientX - pendingStart.x0, t0.clientY - pendingStart.y0) > 8) cleanup(false);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      begin('mouse', e.target, e.clientX, e.clientY);
    };

    const onIdleMouseMove = (e: MouseEvent) => {
      if (!pendingStart || pendingStart.kind !== 'mouse') return;
      if (Math.hypot(e.clientX - pendingStart.x0, e.clientY - pendingStart.y0) > 8) cleanup(false);
    };

    const onTouchEnd = () => cleanup(true);
    const onTouchCancel = () => cleanup(false);
    const onMouseUp = () => cleanup(true);
    const onContextMenu = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest('.tg-col[data-day-idx]')) e.preventDefault();
    };

    body.addEventListener('touchstart', onTouchStart, { passive: true });
    body.addEventListener('touchmove', onIdleTouchMove, { passive: true });
    body.addEventListener('touchend', onTouchEnd);
    body.addEventListener('touchcancel', onTouchCancel);
    body.addEventListener('mousedown', onMouseDown);
    body.addEventListener('mousemove', onIdleMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    body.addEventListener('contextmenu', onContextMenu);
    return () => {
      cleanup(false);
      body.removeEventListener('touchstart', onTouchStart);
      body.removeEventListener('touchmove', onIdleTouchMove);
      body.removeEventListener('touchend', onTouchEnd);
      body.removeEventListener('touchcancel', onTouchCancel);
      body.removeEventListener('mousedown', onMouseDown);
      body.removeEventListener('mousemove', onIdleMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      body.removeEventListener('contextmenu', onContextMenu);
    };
  }, [scrollRef]);

  // Pinch up/down = finer or coarser hour grid, pinch sideways = number of days (1 … 7).
  // `touchmove` is attached with `{ passive: false }` ONLY while 2 fingers are down so normal 1-finger
  // scrolling stays 100% on the compositor thread.
  useEffect(() => {
    const root = rootRef.current;
    const body = scrollRef.current;
    if (!root || !body) return;
    let g: Pinch | null = null;
    let zoomRaf = 0;
    let moveAttached = false;
    let pendingZoom: { h: number; minute: number; clientY: number; bodyTop: number } | null = null;
    let wheel: { h: number; bodyTop: number; timer?: number } | null = null;

    // While zooming only the days in sight take part; the browser skips everything inside the others.
    const rest = (on: boolean) => {
      root.classList.toggle('tg-pinching', on);
      const from = body.scrollLeft - 1;
      const to = body.scrollLeft + body.clientWidth - GUTTER_W;
      hoursRowRef.current?.querySelectorAll<HTMLElement>('.tg-col').forEach((col, i) => {
        const w = (body.clientWidth - GUTTER_W) / live.current.days;
        col.classList.toggle('tg-away', on && ((i + 1) * w <= from || i * w >= to));
      });
    };

    /** Zooms with one CSS variable, without React and without stretching the text. */
    const applyLiveZoom = (h: number, minute: number, clientY: number, bodyTop: number) => {
      const next = clamp(h, live.current.minH, MAX_HOUR);
      hoursRowRef.current?.style.setProperty('--tg-ppm', `${next / 60}px`);
      body.scrollTop = Math.max(0, minute * next - (clientY - bodyTop));
      return next;
    };

    /** The height on screen. After a zoom React may still be about to take it over. */
    const shownHour = () => 60 * parseFloat(hoursRowRef.current?.style.getPropertyValue('--tg-ppm') ?? '') || live.current.hourHeight;

    /** Everything is in its place already. Finer lines and longer texts follow when there is time for them. */
    const settleZoom = (h: number) => {
      startTransition(() => setZoom(h));
      saveZoom(h);
    };

    const flushZoom = () => {
      zoomRaf = 0;
      const p = pendingZoom;
      if (!p) return;
      pendingZoom = null;
      if (wheel) {
        applyLiveZoom(p.h, p.minute, p.clientY, p.bodyTop);
        return;
      }
      if (!g) return;
      const next = clamp(p.h, live.current.minH, MAX_HOUR);
      if (Math.abs(next - g.lastH) < 0.35 && Math.abs(p.clientY - g.lastMidY) < 0.5) return;
      g.lastH = next;
      g.lastMidY = p.clientY;
      applyLiveZoom(next, p.minute, p.clientY, p.bodyTop);
    };

    const attachMove = () => {
      if (moveAttached) return;
      moveAttached = true;
      root.addEventListener('touchmove', onMove, { passive: false });
    };
    const detachMove = () => {
      if (!moveAttached) return;
      moveAttached = false;
      root.removeEventListener('touchmove', onMove);
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) {
        g = null;
        detachMove();
        return;
      }
      attachMove();
      endWheel();
      setPinching(true);
      const [a, b] = [e.touches[0], e.touches[1]];
      const L = live.current;
      const hourNow = shownHour();
      const rect = body.getBoundingClientRect();
      const stickyTopH = stickyRef.current?.offsetHeight ?? 0;
      const bodyTop = rect.top + stickyTopH;
      const midX = (a.clientX + b.clientX) / 2;
      const midY = (a.clientY + b.clientY) / 2;
      const left = rect.left + GUTTER_W;
      const frac = clamp((midX - left) / Math.max(1, rect.right - left), 0, 0.999);
      g = {
        x0: Math.abs(a.clientX - b.clientX),
        y0: Math.abs(a.clientY - b.clientY),
        h0: hourNow,
        n0: L.days,
        axis: null,
        minute0: (body.scrollTop + midY - bodyTop) / hourNow,
        lastH: hourNow,
        lastMidY: midY,
        bodyTop,
        frac,
        focalDay: addDays(L.first, Math.floor(frac * L.days)),
        lastN: L.days,
      };
    };

    const onMove = (e: TouchEvent) => {
      if (!g || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      const [a, b] = [e.touches[0], e.touches[1]];
      const dx = Math.abs(a.clientX - b.clientX);
      const dy = Math.abs(a.clientY - b.clientY);
      if (!g.axis) {
        const cx = Math.abs(dx - g.x0);
        const cy = Math.abs(dy - g.y0);
        if (Math.max(cx, cy) < 14) return;
        g.axis = cy >= cx ? 'y' : 'x';
        if (g.axis === 'y') rest(true);
      }
      if (g.axis === 'y') {
        pendingZoom = {
          h: (g.h0 * Math.max(dy, 40)) / Math.max(g.y0, 40),
          minute: g.minute0,
          clientY: (a.clientY + b.clientY) / 2,
          bodyTop: g.bodyTop,
        };
        if (!zoomRaf) zoomRaf = window.requestAnimationFrame(flushZoom);
        return;
      }
      const L = live.current;
      if (!L.onDayCount) return;
      const n = clamp(Math.round((g.n0 * Math.max(g.x0, 40)) / Math.max(dx, 40)), 1, 7);
      if (n === g.lastN) return;
      g.lastN = n;
      // keep the day under the fingers at about the same place; persist only on release
      const start = addDays(g.focalDay, -Math.min(n - 1, Math.floor(g.frac * n)));
      L.onDayCount(n, start, false);
    };

    const onEnd = (e: TouchEvent) => {
      if (e.touches.length >= 2) return;
      detachMove();
      rest(false);
      setPinching(false);
      if (!g) return;
      if (zoomRaf) {
        window.cancelAnimationFrame(zoomRaf);
        zoomRaf = 0;
      }
      if (pendingZoom) {
        const p = pendingZoom;
        pendingZoom = null;
        g.lastH = applyLiveZoom(p.h, p.minute, p.clientY, p.bodyTop);
        g.lastMidY = p.clientY;
      }
      if (g.axis === 'y') {
        settleZoom(g.lastH);
      } else if (g.axis === 'x' && g.lastN >= 2) {
        live.current.onDayCount?.(g.lastN, undefined, true);
      }
      g = null;
    };

    // Ctrl + wheel and trackpads: the same as with two fingers, it settles when no more events arrive
    const endWheel = () => {
      if (!wheel) return;
      window.clearTimeout(wheel.timer);
      if (zoomRaf) window.cancelAnimationFrame(zoomRaf);
      flushZoom();
      const { h } = wheel;
      wheel = null;
      rest(false);
      settleZoom(h);
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      if (!wheel) {
        wheel = { h: shownHour(), bodyTop: body.getBoundingClientRect().top + (stickyRef.current?.offsetHeight ?? 0) };
        rest(true);
      }
      const minute = pendingZoom?.minute ?? (body.scrollTop + e.clientY - wheel.bodyTop) / wheel.h;
      // trackpad pinch sends small deltas, a mouse wheel notch ~100 → cap per event
      wheel.h = clamp(wheel.h * Math.exp(-clamp(e.deltaY, -40, 40) * 0.008), live.current.minH, MAX_HOUR);
      pendingZoom = { h: wheel.h, minute, clientY: e.clientY, bodyTop: wheel.bodyTop };
      if (!zoomRaf) zoomRaf = window.requestAnimationFrame(flushZoom);
      window.clearTimeout(wheel.timer);
      wheel.timer = window.setTimeout(endWheel, 160);
    };

    // iOS Safari: suppress its own page zoom gesture
    const stop = (e: Event) => e.preventDefault();

    root.addEventListener('touchstart', onStart, { passive: true });
    root.addEventListener('touchend', onEnd);
    root.addEventListener('touchcancel', onEnd);
    root.addEventListener('wheel', onWheel, { passive: false });
    root.addEventListener('gesturestart', stop);
    return () => {
      detachMove();
      rest(false);
      if (zoomRaf) window.cancelAnimationFrame(zoomRaf);
      window.clearTimeout(wheel?.timer);
      root.removeEventListener('touchstart', onStart);
      root.removeEventListener('touchend', onEnd);
      root.removeEventListener('touchcancel', onEnd);
      root.removeEventListener('wheel', onWheel);
      root.removeEventListener('gesturestart', stop);
    };
  }, [scrollRef, stickyRef]);

  const { lines, labels } = useMemo(() => {
    const lStep = lineStep(hourHeight);
    const tStep = labelStep(hourHeight);
    return {
      lines: Array.from({ length: (hours * 60) / lStep }, (_, i) => i * lStep),
      labels: Array.from({ length: Math.ceil((hours * 60) / tStep) }, (_, i) => i * tStep).filter((m) => m > 0),
    };
  }, [hours, hourHeight]);
  const hm = (min: number) => fmtClock(h0 + Math.floor(min / 60), min % 60);

  const { hasAllDay, allDayByDay } = useMemo(() => {
    const allDay = events.filter((e) => e.allDay);
    const map = new Map<string, CalEvent[]>();
    let any = false;
    for (const d of dayList) {
      const next = addDays(d, 1);
      const list = allDay.filter((e) => overlaps(e.start, e.end, d, next));
      if (list.length > 0) any = true;
      map.set(dayKey(d), list);
    }
    return { hasAllDay: any, allDayByDay: map };
  }, [events, dayList]);

  const winStartMin = h0 * 60;
  const winEndMin = h1 * 60;

  // Per-day event/school bucketing does not depend on zoom height.
  const dayBuckets = useMemo<DayColumn[]>(() => {
    const timed = events.filter((e) => !e.allDay);
    return dayList.map((d) => {
      const winStart = new Date(d);
      winStart.setHours(h0, 0, 0, 0);
      const winEnd = new Date(d);
      winEnd.setHours(h1, 0, 0, 0);
      const dk = dayKey(d);
      const mk = marks.get(dk);
      const schoolBands: SchoolBand[] = ((settings.showSchoolInCalendar && school?.get(dk)) || []).flatMap(({ memberId, start, end }) => {
        const member = memberById.get(memberId);
        const startMin = minutes(start);
        const endMin = minutes(end);
        if (!member || (selectedIds.size > 0 && !selectedIds.has(memberId))) return [];
        if (endMin <= winStartMin || startMin >= winEndMin) return [];
        return [{ member, startMin, endMin, start, end }];
      });
      const bandKidIds = new Set(schoolBands.map((b) => b.member.id));
      const dayStart = startOfDay(d);
      const dayNext = addDays(dayStart, 1);
      const dayEvents = timed.filter(
        (e) =>
          overlaps(e.start, e.end, dayStart, dayNext) &&
          !(e.key.startsWith('demo-') && e.key.endsWith('-school') && e.memberIds.every((id) => bandKidIds.has(id))),
      );
      return {
        d,
        iso: d.toISOString(),
        dk,
        mk,
        winStart,
        winEnd,
        winStartMs: winStart.getTime(),
        isToday: isSameDay(d, now),
        schoolBands,
        dayEvents,
        sig: [
          dk,
          h0,
          h1,
          markClass(mk),
          ...schoolBands.map((b) => [b.member.id, b.start, b.end].join('~')),
          ...dayEvents.map((e) =>
            [e.key, e.title, +e.start, +e.end, e.memberIds.join(), e.location ?? '', e.notes ?? '', e.calendarName ?? ''].join('~'),
          ),
        ].join('^'),
      };
    });
  }, [dayList, events, h0, h1, winStartMin, winEndMin, marks, school, settings.showSchoolInCalendar, memberById, selectedIds, now]);

  const showDay = ({ d }: { d: Date }) => onDay?.(d);

  return (
    <div className={`timegrid days-${days}`} ref={rootRef}>
      {weatherFeed}
      {settings.showSchoolInCalendar && schoolFeed}
      <div
        className="tg-scroll"
        ref={scrollRef}
        style={
          {
            '--col-w': `${colWidth}px`,
            '--canvas-w': `${GUTTER_W + totalDays * colWidth}px`,
            '--all-day-max': `${Math.max(32, Math.floor(size.height * 0.28))}px`,
          } as CSSProperties
        }
      >
        <div className="tg-canvas">
          <div className="tg-sticky-top" ref={stickyRef}>
            <div className="tg-head">
              <div className="tg-gutter" />
              {dayBuckets.map((column) => {
                const { d, iso, dk, mk, isToday } = column;
                const label = [...(mk?.publicNames ?? []), ...(mk?.schoolNames ?? [])].join(' · ');
                return (
                  <button
                    key={iso}
                    className={`tg-dayhead ${isToday ? 'today' : ''} ${markClass(mk)}`}
                    title={t('calendar.openDay', { date: fmt(d, { dateStyle: 'full' }) })}
                    onPointerDown={(e) => dayPress.onPointerDown(d, e)}
                    onPointerMove={dayPress.onPointerMove}
                    onPointerUp={dayPress.onPointerUp}
                    onPointerCancel={dayPress.onPointerCancel}
                    onPointerLeave={dayPress.onPointerLeave}
                    onContextMenu={dayPress.onContextMenu}
                    onClick={() => {
                      if (dayPress.shouldIgnoreClick()) return;
                      showDay(column);
                    }}
                  >
                    <span className="tg-wd">{fmt(d, { weekday: days === 1 ? 'long' : 'short' })}</span>
                    <span className="tg-dn">{d.getDate()}</span>
                    <DayWeather day={wx.get(dk)} />

                    {label && (
                      <span className="tg-hol" title={label}>
                        {label}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {(days === 1 || hasAllDay) && (
              <div className="tg-allday">
                <div className="tg-gutter small muted">{t('common.allDay')}</div>
                {dayBuckets.map((column) => {
                  const { d, iso, dk } = column;
                  const list = allDayByDay.get(dk) ?? [];
                  const shown = days === 1 ? list : list.slice(0, 3);
                  return (
                    <div
                      key={iso}
                      className="tg-allday-cell"
                      onPointerDown={(e) => dayPress.onPointerDown(d, e)}
                      onPointerMove={dayPress.onPointerMove}
                      onPointerUp={dayPress.onPointerUp}
                      onPointerCancel={dayPress.onPointerCancel}
                      onPointerLeave={dayPress.onPointerLeave}
                      onContextMenu={dayPress.onContextMenu}
                    >
                      {shown.map((e) => {
                        const ms = membersOf(e, memberById);
                        return <AllDayChip key={e.key} e={e} members={ms} onClick={() => onEvent(e)} />;
                      })}
                      {list.length > shown.length && (
                        <button className="more" onClick={() => showDay(column)}>
                          {t('calendar.moreEvents', { n: list.length - shown.length })}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div
            className="tg-hours-row"
            ref={hoursRowRef}
            style={{ '--tg-ppm': `${pxPerMin}px`, height: `calc(${hours * 60} * var(--tg-ppm))` } as CSSProperties}
          >
            <div className="tg-gutter tg-hours">
              {labels.map((m) => (
                <div key={m} className={`tg-hour-label ${m % 60 ? 'sub' : ''}`} style={{ top: `calc(${m} * var(--tg-ppm))` }}>
                  {hm(m)}
                </div>
              ))}
            </div>
            {lines.map((m) => (
              <div key={m} className={`tg-line ${m % 60 ? 'sub' : ''}`} style={{ top: `calc(${m} * var(--tg-ppm))` }} />
            ))}
            {dayBuckets.map((day, i) => (
              <GridColumn
                key={day.iso}
                day={day}
                dayIdx={i}
                days={days}
                hours={hours}
                pxPerMin={pxPerMin}
                colWidth={colWidth}
                draft={draft?.dayIndex === i ? draft : null}
                memberById={memberById}
                onEvent={onEvent}
                onDay={onDay}
                onOpenTimetable={onOpenTimetable}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
});

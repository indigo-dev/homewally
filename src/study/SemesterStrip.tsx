import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { addDays, dayKey, fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSize } from '../lib/hooks';
import { studyDay, type StudySettings, type StudyState } from '../lib/study';
import {
  dateAt,
  focusAt,
  foldWeeks,
  mondayOf,
  posOf,
  startOfWork,
  toPos,
  toShare,
  type Crunch,
  type Fold,
  type Horizon,
  type Lane,
} from '../lib/studyHorizon';
import { storeActions, useStore } from '../store';

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const GLIDE_MS = 380;

type Grip = { kind: 'fold'; x0: number; off: number; moved: boolean; course?: string; date?: string } | { kind: 'start'; id: string };

/**
 * The whole term in one strip. The week under the finger unfolds, all others stay visible and make room.
 * Every open entry is a wedge that grows from the day one starts until it is due.
 */
export function SemesterStrip({
  horizon,
  lanes,
  people,
  state,
  settings,
  week,
  label,
  picked,
  crunch,
  compact,
  isCompleting,
  onWeek,
  onPick,
  onStart,
  onCourse,
}: {
  horizon: Horizon;
  lanes: Lane[];
  /** one lane per person instead of per course */
  people: boolean;
  state: StudyState;
  settings: StudySettings;
  week: number;
  /** what the open week says, read aloud with the slider */
  label: string;
  picked?: string;
  crunch?: Crunch;
  compact: boolean;
  isCompleting: (id: string) => boolean;
  onWeek: (week: number) => void;
  onPick: (id: string) => void;
  onStart: (id: string, startOn: string) => void;
  onCourse: (id: string, date: string) => void;
}) {
  const { paint, memberById } = useStore();
  const now = useMinute();
  const [box, { width }] = useSize<HTMLDivElement>('width');
  const svg = useRef<SVGSVGElement>(null);
  const [focus, setFocus] = useState(week + 0.5);
  const [draft, setDraft] = useState<{ id: string; startOn: string }>();
  const focusRef = useRef(focus);
  const grip = useRef<Grip>(undefined);
  const frame = useRef(0);

  const fold: Fold = useMemo(
    () => ({ weeks: horizon.weeks, today: horizon.today, open: compact ? 3.4 : 11 }),
    [horizon.weeks, horizon.today, compact],
  );
  const move = useCallback((to: number) => {
    focusRef.current = to;
    setFocus(to);
  }, []);
  const glide = useCallback(
    (to: number) => {
      cancelAnimationFrame(frame.current);
      const from = focusRef.current;
      if (Math.abs(to - from) < 0.001) return;
      if (still()) return move(to);
      const start = performance.now();
      const tick = (time: number) => {
        const p = Math.max(0, Math.min(1, (time - start) / GLIDE_MS));
        move(from + (to - from) * (1 - (1 - p) ** 3));
        if (p < 1) frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    },
    [move],
  );
  useEffect(() => {
    if (!grip.current) glide(week + 0.5);
  }, [week, glide]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  // The strip starts at another Monday (new term, new day): stay on the same week without travelling there.
  const startKey = dayKey(horizon.start);
  const strip = useRef('');
  useLayoutEffect(() => {
    const now = `${startKey}/${horizon.weeks}`;
    if (strip.current === now) return;
    strip.current = now;
    cancelAnimationFrame(frame.current);
    move(week + 0.5);
  }, [startKey, horizon.weeks, week, move]);

  const edges = useMemo(() => foldWeeks(fold, focus), [fold, focus]);
  const x = (pos: number) => toShare(edges, pos) * width;
  const open = Math.min(horizon.weeks - 1, Math.max(0, Math.floor(focus)));
  const monday = useMemo(() => mondayOf(horizon, open), [horizon, open]);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => ({ date: addDays(monday, i), ...studyDay(state, addDays(monday, i), settings) })),
    [monday, state, settings],
  );

  const HEAD = compact ? 24 : 50;
  const laneH = compact ? (lanes.length > 5 ? 20 : 24) : lanes.length > 5 ? 54 : 62;
  const height = HEAD + lanes.length * laneH;
  const x0 = x(open);
  const x1 = x(open + 1);
  const dayW = (x1 - x0) / 7;
  const unfolded = compact ? 0 : Math.max(0, Math.min(1, (x1 - x0 - 170) / 90));
  const nowPos = horizon.today + (((now.getDay() + 6) % 7) + (now.getHours() * 60 + now.getMinutes()) / 1440) / 7;
  const base = (lane: number) => HEAD + (lane + 1) * laneH - (compact ? 3 : 7);
  const startOn = (d: Lane['deadlines'][number]) => (draft?.id === d.id ? draft.startOn : startOfWork(d));

  const localX = (e: PointerEvent) => e.clientX - (svg.current?.getBoundingClientRect().left ?? 0);
  function down(e: PointerEvent<SVGSVGElement>) {
    if (!width || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const target = e.target as Element;
    const id = target.closest('[data-start]')?.getAttribute('data-start');
    cancelAnimationFrame(frame.current);
    if (id) {
      grip.current = { kind: 'start', id };
      haptic('tap');
    } else {
      const course = target.closest('[data-course]');
      grip.current = {
        kind: 'fold',
        x0: localX(e),
        off: localX(e) - x(focusRef.current),
        moved: false,
        course: course?.getAttribute('data-course') ?? undefined,
        date: course?.getAttribute('data-date') ?? undefined,
      };
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function drag(e: PointerEvent<SVGSVGElement>) {
    const g = grip.current;
    if (!g) return;
    const at = localX(e);
    if (g.kind === 'start') {
      const d = lanes.flatMap((l) => l.deadlines).find((v) => v.id === g.id);
      if (!d) return;
      const date = dateAt(horizon, Math.max(0, toPos(edges, at / width)));
      const next = date > d.date ? d.date : date;
      if (next !== draft?.startOn) setDraft({ id: g.id, startOn: next });
      return;
    }
    if (!g.moved && Math.abs(at - g.x0) < 7) return;
    g.moved = true;
    const to = focusAt(fold, (at - g.off) / width);
    const before = Math.floor(focusRef.current);
    move(to);
    if (Math.floor(to) !== before) {
      haptic('tap');
      onWeek(Math.floor(to));
    }
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    const g = grip.current;
    grip.current = undefined;
    if (!g) return;
    if (g.kind === 'start') {
      if (draft) onStart(draft.id, draft.startOn);
      setDraft(undefined);
      // the grip may have been caught while the strip was still travelling
      return glide(week + 0.5);
    }
    if (g.moved) return glide(Math.floor(focusRef.current) + 0.5);
    // A tap: first the marks, then a class of the open week, otherwise the week itself.
    const rect = svg.current!.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    let best: { id: string; far: number } | undefined;
    lanes.forEach((lane, i) =>
      lane.deadlines.forEach((d) => {
        const pos = posOf(horizon, d.date);
        if (pos >= horizon.weeks) return;
        const far = Math.hypot(x(pos) - px, base(i) - (compact ? 7 : 11) - py);
        if (far < 22 && far < (best?.far ?? Infinity)) best = { id: d.id, far };
      }),
    );
    if (best) return onPick(best.id);
    if (g.course && g.date) return onCourse(g.course, g.date);
    const to = Math.min(horizon.weeks - 1, Math.floor(toPos(edges, px / width)));
    onWeek(to);
    glide(to + 0.5);
  }
  function cancel() {
    const g = grip.current;
    grip.current = undefined;
    setDraft(undefined);
    if (g) glide(g.kind === 'fold' ? Math.floor(focusRef.current) + 0.5 : week + 0.5);
  }
  function key(e: KeyboardEvent) {
    const to =
      e.key === 'ArrowRight' || e.key === 'ArrowUp'
        ? week + 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
          ? week - 1
          : e.key === 'Home'
            ? horizon.today
            : e.key === 'End'
              ? horizon.weeks - 1
              : undefined;
    if (to === undefined) return;
    e.preventDefault();
    onWeek(Math.max(0, Math.min(horizon.weeks - 1, to)));
  }

  // The name of a month stands at its first Monday, unless the open week or another name is in the way.
  const months: { x: number; text: string }[] = [];
  for (let i = 1; i < horizon.weeks; i++) {
    const at = mondayOf(horizon, i);
    const text = fmt(at, { month: 'short' });
    const px = x(i);
    if (text === fmt(mondayOf(horizon, i - 1), { month: 'short' }) || px > width - 30) continue;
    if (px > x0 - 36 && px < x1) continue;
    if (months.length && px - months[months.length - 1].x < 38) continue;
    months.push({ x: px, text });
  }

  return (
    <div className={`std-strip ${compact ? 'is-compact' : ''}`}>
      {!compact && (
        <div className="std-lanes" style={{ paddingTop: HEAD }}>
          {lanes.map((lane) => {
            const member = people && lane.memberId ? memberById.get(lane.memberId) : undefined;
            const inner = (
              <>
                {member ? <Avatar member={member} size={28} ring={false} /> : <i aria-hidden style={{ background: laneColor(lane) }} />}
                <span>{lane.title}</span>
              </>
            );
            return member ? (
              <button key={lane.key} type="button" style={{ height: laneH }} onClick={() => storeActions.selectOnly(member.id)}>
                {inner}
              </button>
            ) : (
              <div key={lane.key} style={{ height: laneH }}>
                {inner}
              </div>
            );
          })}
        </div>
      )}
      <div
        ref={box}
        className="std-strip-track"
        style={{ height }}
        role="slider"
        tabIndex={0}
        aria-label={t('study.strip')}
        aria-valuemin={1}
        aria-valuemax={horizon.weeks}
        aria-valuenow={week + 1}
        aria-valuetext={label}
        onKeyDown={key}
      >
        {width > 0 && (
          <svg
            ref={svg}
            width={width}
            height={height}
            aria-hidden
            onPointerDown={down}
            onPointerMove={drag}
            onPointerUp={up}
            onPointerCancel={cancel}
          >
            {crunch &&
              [crunch.week, crunch.week + 1]
                .filter((w) => w < crunch.week + crunch.span && w !== open)
                .map((w) => (
                  <rect key={w} className="std-crunch" x={x(w)} y={HEAD - 6} width={x(w + 1) - x(w)} height={height - HEAD + 6} rx={6} />
                ))}
            <rect className="std-open" x={x0} y={0} width={x1 - x0} height={height} rx={compact ? 10 : 16} />
            {Array.from({ length: horizon.weeks - 1 }, (_, i) => i + 1)
              .filter((i) => i !== open && i !== open + 1)
              .map((i) => (
                <line key={i} className="std-week-line" x1={x(i)} x2={x(i)} y1={HEAD} y2={height} />
              ))}
            {months.map((m) => (
              <text key={m.x} className="std-month" x={m.x + 2} y={compact ? 14 : 19}>
                {m.text}
              </text>
            ))}
            {!compact && (
              <text className="std-range" x={x0 + 14} y={19}>
                {fmt(monday, { day: 'numeric', month: 'short' })} – {fmt(days[6].date, { day: 'numeric', month: 'short' })}
              </text>
            )}
            <g className="std-now">
              <line x1={x(nowPos)} x2={x(nowPos)} y1={HEAD - 4} y2={height} />
              <circle cx={x(nowPos)} cy={HEAD - 4} r={compact ? 3 : 4.5} />
            </g>
            {unfolded > 0 && (
              <g opacity={unfolded}>
                {days.map((d, i) => (
                  <text
                    key={i}
                    className={`std-weekday ${open === horizon.today && d.date.toDateString() === now.toDateString() ? 'is-today' : ''}`}
                    x={x0 + dayW * (i + 0.5)}
                    y={41}
                    textAnchor="middle"
                  >
                    {fmt(d.date, { weekday: 'short' })}
                  </text>
                ))}
                {lanes.map((lane, i) =>
                  days.map((d, n) =>
                    d.courses
                      .filter((c) => lane.courseIds.has(c.id))
                      .map((c, k, all) => {
                        const h = Math.min(laneH - 32, 32) / (all.length > 1 ? 1.15 : 1);
                        const room = all.length === 1 && laneH > 60 && c.room && c.room.length <= 7 && dayW > 46 ? c.room : undefined;
                        const w = (dayW - 4) / Math.min(all.length, 2);
                        if (k > 1) return null;
                        const cx = x0 + dayW * n + 2 + w * (k + 0.5);
                        const top = HEAD + i * laneH + 3;
                        return (
                          <g key={c.id + n} className="std-class" data-course={c.id} data-date={dayKey(d.date)}>
                            <rect x={cx - w / 2} y={top} width={w - 1} height={h} rx={8} fill={paint(c.color)} fillOpacity={0.2} />
                            {w > 30 && (
                              <text x={cx} y={top + (room ? 13 : h / 2 + 4)} textAnchor="middle">
                                {c.start}
                              </text>
                            )}
                            {room && (
                              <text className="std-room" x={cx} y={top + 26} textAnchor="middle">
                                {room}
                              </text>
                            )}
                          </g>
                        );
                      }),
                  ),
                )}
              </g>
            )}
            {lanes.map((lane, i) =>
              lane.deadlines
                .filter((d) => posOf(horizon, d.date) >= 0 && posOf(horizon, d.date) < horizon.weeks)
                .map((d) => {
                  const color = laneColor(lane);
                  const y = base(i);
                  const b = x(posOf(horizon, d.date));
                  const a = Math.min(b - 2, x(posOf(horizon, startOn(d))));
                  const tall = compact ? (d.kind === 'exam' ? 12 : 8) : d.kind === 'exam' ? 17 : 12;
                  const p = d.progress / 100;
                  const on = picked === d.id;
                  const r = (d.kind === 'exam' ? 12 : 8.5) * (compact ? 0.62 : 1) * (on ? 1.2 : 1);
                  const cy = y - (compact ? 7 : 11);
                  return (
                    <g key={d.id} className={`std-work ${picked && !on ? 'is-quiet' : ''}`} style={{ color }}>
                      {!d.done && (
                        <g className={`std-wedge ${isCompleting(d.id) ? 'is-gone' : ''}`}>
                          <path d={`M${a} ${y}L${b} ${y - tall}V${y}Z`} fillOpacity={0.38} />
                          {p > 0 && <path d={`M${a} ${y}L${a + (b - a) * p} ${y - tall * p}V${y}Z`} fillOpacity={0.75} />}
                          <rect x={a - 1.5} y={y - (compact ? 5 : 9)} width={3} height={compact ? 6 : 11} rx={1.5} />
                          {on && !compact && (
                            <g data-start={d.id} className="std-grip">
                              <rect x={a - 24} y={y - 34} width={48} height={48} fill="transparent" />
                              <rect x={a - 7} y={y - 22} width={14} height={26} rx={7} />
                              <path className="std-grip-lines" d={`M${a - 2} ${y - 14}v10M${a + 2} ${y - 14}v10`} />
                            </g>
                          )}
                        </g>
                      )}
                      <Mark kind={d.kind} done={d.done} x={b} y={cy} r={r} />
                    </g>
                  );
                }),
            )}
          </svg>
        )}
      </div>
    </div>
  );

  function laneColor(lane: Lane) {
    return lane.color ? paint(lane.color) : 'var(--muted)';
  }
}

/** Exams are round, everything to hand in is square. Done is an outline with a tick. */
export function Mark({ kind, done, x, y, r }: { kind: string; done: boolean; x: number; y: number; r: number }) {
  const exam = kind === 'exam';
  if (done)
    return (
      <g className="std-mark is-done">
        {exam ? (
          <circle cx={x} cy={y} r={r - 1} />
        ) : (
          <rect x={x - r + 1} y={y - r + 1} width={2 * r - 2} height={2 * r - 2} rx={r * 0.55} />
        )}
        <path d={`M${x - r * 0.42} ${y}l${r * 0.32} ${r * 0.34}l${r * 0.52} ${-r * 0.62}`} />
      </g>
    );
  return (
    <g className="std-mark">
      {exam ? <circle cx={x} cy={y} r={r} /> : <rect x={x - r} y={y - r} width={2 * r} height={2 * r} rx={r * 0.55} />}
      {exam && <circle className="std-mark-core" cx={x} cy={y} r={r * 0.38} />}
    </g>
  );
}

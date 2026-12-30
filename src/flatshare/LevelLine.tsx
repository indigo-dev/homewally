import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { addDays, hourLabel, startOfDay } from '../lib/dates';
import type { FlatshareAnnouncement } from '../lib/flatshare';
import { HOUR, levelAt, pathOf, strength, within, type Bend, type Rest, type Span } from '../lib/flatshareLevel';
import { calm } from '../lib/flight';
import { haptic } from '../lib/haptics';
import { useSize } from '../lib/hooks';
import { useLifeSign } from '../lib/useLifeSign';
import type { Member } from '../types';
import { dayName, spanText } from './when';

const HEIGHT = 208;
const MID = 112;
const REACH = 66;
const STEP = HOUR / 4;
const DAYS = 7;
const HEAD = 34;
/** Below this the finger only rested on the line. */
export const PULL_MIN = 0.28;
const PLUCK_MS = 700;

const y = (level: number) => MID - level * REACH;

export interface Draft extends Span {
  level: FlatshareAnnouncement['level'];
}

/** Starts on a full hour a little before now, so that the points stay put while the minutes pass. */
function axisFrom(hour: number) {
  const start = hour - 2 * HOUR;
  const today = startOfDay(new Date(hour));
  const days = Array.from({ length: DAYS }, (_, i) => {
    const day = addDays(today, i);
    return { from: day.getTime(), to: addDays(day, 1).getTime() };
  });
  const hours = Array.from({ length: DAYS }, (_, i) => addDays(today, i))
    .flatMap((d) => [6, 12, 18].map((h) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h).getTime()))
    .filter((time) => time > start + HOUR);
  return { start, end: days[DAYS - 1].to, days, hours };
}

interface Props {
  now: number;
  notes: readonly FlatshareAnnouncement[];
  rests: readonly Rest[];
  memberById: ReadonlyMap<string, Member>;
  selected?: string;
  draft: Draft | null;
  onSelect: (id: string) => void;
  onPull: (draft: Draft) => void;
  /** the span for a pull that began at `centre` and is now at `pointer` */
  spanAt: (centre: number, pointer: number) => Span;
}

/** Lets the line swing like a string until it comes to rest. Written straight to the path, nothing renders. */
function swingLine(el: SVGPathElement, draw: (amount: number) => string, still: () => string): () => void {
  const begin = performance.now();
  let frame = 0;
  el.classList.add('is-live');
  const end = () => {
    cancelAnimationFrame(frame);
    el.setAttribute('d', still());
    el.classList.remove('is-live');
  };
  const run = (at: number) => {
    const part = Math.max(0, (at - begin) / PLUCK_MS);
    if (part >= 1) return end();
    el.setAttribute('d', draw(0.16 * (1 - part) ** 2 * Math.sin(part * 34)));
    frame = requestAnimationFrame(run);
  };
  frame = requestAnimationFrame(run);
  return end;
}

/**
 * The next days as one line. Pulling it up announces noise, pulling it down asks for quiet; pulling
 * sideways as well makes it longer. A tap only makes it swing like a string.
 */
export function LevelLine(props: Props) {
  const [box, { width }] = useSize<HTMLDivElement>('width');
  return (
    <div ref={box} className="wg-level" role="group" tabIndex={0} aria-label={t('flatshare.levelLabel')}>
      {width > 0 && <LevelCanvas {...props} width={width} />}
    </div>
  );
}

function LevelCanvas({ now, notes, rests, memberById, selected, draft, onSelect, onPull, spanAt, width }: Props & { width: number }) {
  const canvas = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const [live, setLive] = useState<(Span & { amount: number }) | null>(null);
  const grip = useRef<{ id: number; x: number; y: number; time: number; on: boolean; far: boolean } | null>(null);
  const frame = useRef(0);
  const stop = useRef<(() => void) | undefined>(undefined);

  const hour = Math.floor(now / HOUR) * HOUR;
  const { start, end, days, hours } = useMemo(() => axisFrom(hour), [hour]);
  const perHour = Math.max(12, width / 60);
  const x = useCallback((time: number) => ((time - start) / HOUR) * perHour, [start, perHour]);
  const total = x(end);

  const bends = useMemo<Bend[]>(() => {
    const list: Bend[] = notes.map((note) => ({ from: note.from, to: note.to, amount: strength(note.level) }));
    if (live) list.push(live);
    else if (draft) list.push({ from: draft.from, to: draft.to, amount: strength(draft.level) });
    return list;
  }, [draft, live, notes]);
  const path = useMemo(() => pathOf(start, end, STEP, x, (time) => y(levelAt(time, bends, rests))), [bends, end, rests, start, x]);

  const areaOf = ({ from, to, amount }: Bend) => {
    const a = Math.max(start, from - HOUR);
    const b = Math.min(end, to + HOUR);
    if (b <= a) return '';
    return `M${x(a).toFixed(1)} ${MID}${pathOf(a, b, STEP, x, (time) => y(amount * within({ from, to }, time))).replace('M', 'L')}L${x(b).toFixed(1)} ${MID}Z`;
  };

  const heads = useMemo(() => {
    const last: Partial<Record<Draft['level'], number>> = {};
    return notes
      .filter((note) => note.from < end)
      .map((note) => {
        const middle = x((Math.max(start, note.from) + Math.min(end, note.to)) / 2);
        const left = Math.max(middle, (last[note.level] ?? -HEAD) + HEAD + 4);
        last[note.level] = left;
        const middleTime = (Math.max(start, note.from) + Math.min(end, note.to)) / 2;
        return { note, left, top: y(strength(note.level) * within(note, middleTime)) };
      });
  }, [end, notes, start, x]);

  /** The chosen announcement comes into view, wherever it was chosen. */
  useEffect(() => {
    const el = canvas.current?.parentElement;
    const note = notes.find((n) => n.id === selected);
    if (!el || !note) return;
    const centre = x((note.from + note.to) / 2);
    if (centre > el.scrollLeft + 40 && centre < el.scrollLeft + width - 40) return;
    el.scrollTo({ left: centre - width / 2, behavior: calm() ? 'instant' : 'smooth' });
    // only when another one is chosen, never because the line moved on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const latest = useRef(path);
  useEffect(() => {
    latest.current = path;
  }, [path]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      stop.current?.();
    },
    [],
  );

  const pluck = (time: number) => {
    if (!line.current || calm()) return;
    stop.current?.();
    const near = (moment: number) => Math.max(0, 1 - Math.abs(moment - time) / (9 * HOUR)) ** 2;
    stop.current = swingLine(
      line.current,
      (amount) => pathOf(start, end, STEP, x, (moment) => y(levelAt(moment, bends, rests) + amount * near(moment))),
      () => latest.current,
    );
  };

  const timeAt = (clientX: number) => {
    const left = canvas.current?.getBoundingClientRect().left ?? 0;
    return start + ((clientX - left) / perHour) * HOUR;
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.pointerType === 'mouse' && e.button !== 0) || (e.target as Element).closest('button')) return;
    grip.current = { id: e.pointerId, x: e.clientX, y: e.clientY, time: timeAt(e.clientX), on: false, far: false };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = grip.current;
    if (g?.id !== e.pointerId) return;
    if (!g.on) {
      if (Math.abs(e.clientY - g.y) < 7) return;
      g.on = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const amount = Math.max(-1, Math.min(1, (g.y - e.clientY) / REACH));
    const far = Math.abs(amount) >= PULL_MIN;
    if (far && !g.far) haptic('tap');
    g.far = far;
    const span = spanAt(g.time, timeAt(e.clientX));
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => setLive({ ...span, amount }));
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const g = grip.current;
    if (g?.id !== e.pointerId) return;
    grip.current = null;
    cancelAnimationFrame(frame.current);
    setLive(null);
    if (e.type !== 'pointerup') return;
    if (g.on && g.far) onPull({ ...spanAt(g.time, timeAt(e.clientX)), level: e.clientY < g.y ? 'loud' : 'quiet' });
    else if (!g.on && Math.abs(e.clientX - g.x) < 6) pluck(g.time);
  };

  // somebody tiptoes along the line
  const steps = useLifeSign(!draft && !live, () => 1);

  const shown = live ?? (draft && { ...draft, amount: strength(draft.level) });
  return (
    <div
      ref={canvas}
      className="wg-level-canvas"
      style={{ width: total, height: HEIGHT }}
      aria-description={t('flatshare.levelHint')}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      {days.map(({ from, to }, i) => (
        <span key={from} className="wg-level-day" style={{ left: Math.max(0, x(from)), width: x(to) - Math.max(0, x(from)) }}>
          {/* late in the evening too little of today is left for its name */}
          {(i > 0 || x(to) > 80) && <span>{dayName(from, now)}</span>}
        </span>
      ))}
      <svg className={`wg-level-svg${live ? ' is-live' : ''}`} width={total} height={HEIGHT} aria-hidden>
        <line className="wg-level-zero" x1={0} x2={total} y1={MID} y2={MID} />
        {notes.map((note) => (
          <path
            key={note.id}
            className={`wg-level-area${note.id === selected ? ' on' : ''}`}
            style={{ '--c': memberById.get(note.authorId ?? '')?.color } as CSSProperties}
            d={areaOf({ from: note.from, to: note.to, amount: strength(note.level) })}
          />
        ))}
        {shown && <path className="wg-level-area on is-draft" d={areaOf(shown)} />}
        <path ref={line} className="wg-level-line" d={path} />
        {steps &&
          Array.from({ length: 7 }, (_, i) => {
            const time = now + (1.5 + i * 0.9) * HOUR;
            return (
              <ellipse
                key={i}
                className="wg-level-step"
                style={{ '--i': i } as CSSProperties}
                cx={x(time)}
                cy={y(levelAt(time, bends, rests)) - (i % 2 ? 7 : 11)}
                rx={3.6}
                ry={2.2}
              />
            );
          })}
        <circle className="wg-level-now" cx={x(now)} cy={y(levelAt(now, bends, rests))} r={7} />
      </svg>
      {hours.map((time) => (
        <span key={time} className="wg-level-hour" style={{ left: x(time) }}>
          {hourLabel(new Date(time).getHours())}
        </span>
      ))}
      {heads.map(({ note, left, top }) => {
        const author = memberById.get(note.authorId ?? '');
        return (
          <button
            key={note.id}
            type="button"
            className={`wg-level-head${note.id === selected ? ' on' : ''}`}
            style={{ left, top, '--c': author?.color } as CSSProperties}
            aria-pressed={note.id === selected}
            aria-label={[note.text, author?.name, t(`flatshare.level.${note.level}`), spanText(note, now)].filter(Boolean).join(', ')}
            onClick={() => {
              haptic('tap');
              onSelect(note.id);
              pluck((note.from + note.to) / 2);
            }}
          >
            {author ? <Avatar member={author} size={HEAD} ring={false} /> : <span className="wg-level-blank" />}
          </button>
        );
      })}
      {live && Math.abs(live.amount) >= PULL_MIN && (
        <span
          className="wg-level-tip"
          style={{
            left: Math.max(90, Math.min(total - 90, x((live.from + live.to) / 2))),
            top: live.amount > 0 ? MID + 8 : MID - 36,
          }}
        >
          {t(`flatshare.level.${live.amount > 0 ? 'loud' : 'quiet'}`)} · {spanText(live, now).split(', ')[1]}
        </span>
      )}
    </div>
  );
}

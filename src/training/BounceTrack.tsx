import { useEffect, useLayoutEffect, useMemo, useRef, type PointerEvent } from 'react';
import { t } from '../i18n';
import { addDays, fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSize } from '../lib/hooks';
import { TRACK_FUTURE, TRACK_PAST, type Bounce, type BounceSegment } from '../lib/trainingBounce';
import { useLifeSign } from '../lib/useLifeSign';

export interface Launch {
  key: number;
  /** 0..1, how far the ball was pressed down */
  power: number;
  /** a round number: higher, with a somersault */
  big?: boolean;
}

const SIGNS = ['look', 'hop', 'wobble'] as const;
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Small hops that never end anywhere else: they are fun, not an entry. */
const PLAY_MS = 620;

/**
 * The track of one person: every workout is where the ball touched the ground, a steady rhythm gives even arcs.
 * Pressing the ball down and letting go means "done". It jumps to the next planned day and waits there.
 */
export function BounceTrack({
  bounce,
  today,
  compact,
  canJump,
  launch,
  highlight,
  picked,
  onJump,
  onPick,
  label,
  alive,
}: {
  bounce: Bounce;
  today: Date;
  compact: boolean;
  canJump: boolean;
  launch?: Launch;
  /** plan item whose workouts light up */
  highlight?: string;
  picked?: number;
  onJump: (power: number) => void;
  onPick: (day: number) => void;
  label: string;
  /** only one ball per view may show a sign of life */
  alive: boolean;
}) {
  const [wrap, { width }] = useSize<HTMLDivElement>('width');
  const visible = width < 560 ? 20 : width < 900 ? 28 : 38;
  const dayW = Math.max(15, width / visible);
  const first = bounce.points[0]?.day ?? 0;
  const past = Math.min(TRACK_PAST + 1, Math.max(Math.ceil(width / dayW) - TRACK_FUTURE - 1, 3 - first));
  const W = Math.max(width, (past + TRACK_FUTURE + 1) * dayW);
  const H = compact ? 138 : 236;
  const ground = H - 36;
  const R = compact ? 15 : 21;
  const x = (day: number) => W - (TRACK_FUTURE + 0.5 - day) * dayW;

  const ceiling = ground - 2 * R - 6;
  const launchHeight = launch ? Math.min(ceiling, (launch.big ? 1 : 0.62 + launch.power * 0.38) * ceiling) : 0;
  const height = (s: BounceSegment) => {
    if (s.from === 0 && launchHeight) return launchHeight;
    if (s.kind === 'settle') return s.to - s.from === 2 ? ceiling * 0.3 : ceiling * 0.1;
    return Math.min(ceiling * 0.86, ceiling * (0.34 + 0.065 * (s.to - s.from)));
  };
  const arc = (from: number, to: number, h: number) =>
    `M${from.toFixed(1)} ${ground}Q${((from + to) / 2).toFixed(1)} ${(ground - 2 * h).toFixed(1)} ${to.toFixed(1)} ${ground}`;

  const ball = useRef<SVGGElement>(null);
  const flight = useRef<SVGPathElement>(null);
  const next = useRef<SVGPathElement>(null);
  const frame = useRef(0);
  const place = (cx: number, cy: number, squash = 0, turn = 0) => {
    const g = ball.current;
    if (!g) return;
    const around = turn ? ` rotate(${turn.toFixed(1)} 0 ${-R})` : '';
    g.setAttribute(
      'transform',
      `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${(1 + squash * 0.42).toFixed(3)} ${(1 - squash * 0.42).toFixed(3)})${around}`,
    );
  };
  const stop = () => {
    cancelAnimationFrame(frame.current);
    flight.current?.setAttribute('d', '');
    if (next.current) next.current.style.opacity = '';
    ball.current?.classList.remove('is-big');
  };
  const run = (ms: number, step: (p: number) => void, done: () => void) => {
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.max(0, Math.min(1, (now - start) / ms));
      step(p);
      if (p < 1) frame.current = requestAnimationFrame(tick);
      else done();
    };
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(tick);
  };
  /** two or three little bounces where it landed */
  const settle = (cx: number, h: number) =>
    run(
      PLAY_MS,
      (p) => {
        const second = p >= 0.62;
        const u = second ? (p - 0.62) / 0.38 : p / 0.62;
        const y = 4 * (second ? h * 0.3 : h) * u * (1 - u);
        place(cx, ground - y, u < 0.12 ? 0.35 * (1 - u / 0.12) : 0);
      },
      () => {
        place(cx, ground);
        stop();
      },
    );

  // Everything the ball does after a workout. The entry is already saved: the animation only shows it.
  const seen = useRef({ launch: launch?.key, ball: bounce.ball, width: 0 });
  useLayoutEffect(() => {
    if (!width) return;
    const before = seen.current;
    seen.current = { launch: launch?.key, ball: bounce.ball, width };
    const to = x(bounce.ball);
    const launched = launch && launch.key !== before.launch;
    if (!before.width || before.width !== width || still() || (!launched && before.ball === bounce.ball)) {
      stop();
      place(to, ground);
      return;
    }
    const from = x(before.ball);
    if (!launched) {
      // taken back or a new day: it simply rolls over
      stop();
      run(
        360,
        (p) => place(from + (to - from) * (1 - (1 - p) ** 2), ground),
        () => place(to, ground),
      );
      return;
    }
    wrap.current?.scrollTo({ left: W, behavior: 'instant' });
    if (next.current) next.current.style.opacity = '0';
    ball.current?.classList.toggle('is-big', !!launch.big);
    run(
      launch.big ? 1150 : 760 + launch.power * 160,
      (p) => {
        const cx = from + (to - from) * p;
        const cy = ground - 4 * launchHeight * p * (1 - p);
        place(cx, cy, -0.35 * Math.abs(1 - 2 * p), launch.big ? 360 * p : 0);
        if (to !== from)
          flight.current?.setAttribute('d', `M${from} ${ground}Q${from + (cx - from) / 2} ${ground - 2 * launchHeight * p} ${cx} ${cy}`);
      },
      () => {
        if (next.current) next.current.style.opacity = '';
        flight.current?.setAttribute('d', '');
        settle(to, launchHeight * 0.22);
      },
    );
    // Only these change where the ball belongs. Any other render must leave a running jump alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launch?.key, bounce.ball, width, W, ground]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // Today stays in view; looking back is up to the finger.
  useLayoutEffect(() => {
    wrap.current?.scrollTo({ left: W, behavior: 'instant' });
  }, [W, wrap]);

  const press = useRef<{ x: number; y: number; power: number } | null>(null);
  const down = (e: PointerEvent<SVGGElement>) => {
    if (e.button !== 0) return;
    stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { x: e.clientX, y: e.clientY, power: 0.15 };
    haptic('tap');
    if (!still()) place(x(bounce.ball), ground, 0.25);
  };
  const move = (e: PointerEvent<SVGGElement>) => {
    const p = press.current;
    if (!p) return;
    p.power = Math.max(0.15, Math.min(1, (e.clientY - p.y) / 56));
    if (!still()) place(x(bounce.ball), ground, 0.25 + p.power * 0.6);
  };
  const release = (e: PointerEvent<SVGGElement>) => {
    const p = press.current;
    if (!p) return;
    press.current = null;
    // Sliding off the ball is the way out.
    if (Math.abs(e.clientX - p.x) > 70 || p.y - e.clientY > 70) place(x(bounce.ball), ground);
    else if (canJump) onJump(p.power);
    else if (still()) place(x(bounce.ball), ground);
    else settle(x(bounce.ball), (0.2 + p.power * 0.5) * ceiling);
  };
  const cancel = () => {
    press.current = null;
    place(x(bounce.ball), ground);
  };

  const sign = useLifeSign(alive && !bounce.paused, () => SIGNS[Math.floor(Math.random() * SIGNS.length)]);

  const marks = useMemo(() => {
    const near = compact || width < 560 ? 3 : 2;
    const taken = [0, ...(bounce.ball ? [bounce.ball] : [])];
    const out: { day: number; text: string; main?: boolean }[] = [{ day: 0, text: t('common.today'), main: true }];
    if (bounce.ball > 1 || (bounce.ball === 1 && dayW > 44))
      out.push({ day: bounce.ball, text: fmt(addDays(today, bounce.ball), { weekday: 'short' }), main: true });
    const every = dayW * 7 < 96 ? 2 : 1;
    const back = (today.getDay() + 6) % 7;
    for (let w = 0; back + w * 7 <= past; w += every) {
      const day = -back - w * 7;
      if (taken.some((d) => Math.abs(d - day) <= near)) continue;
      out.push({ day, text: fmt(addDays(today, day), { day: 'numeric', month: 'short' }) });
    }
    return out;
  }, [bounce.ball, compact, dayW, past, today, width]);

  const last = bounce.segments.length - 1;
  return (
    <div className={`trn-track ${compact ? 'is-compact' : ''}`} ref={wrap}>
      {width > 0 && (
        <svg width={W} height={H} role="img" aria-label={label}>
          <line className="trn-ground" x1={0} x2={W} y1={ground} y2={ground} />
          {marks.map((m) => (
            <text key={m.day} className={m.main ? 'is-main' : ''} x={x(m.day)} y={H - 10} textAnchor="middle">
              {m.text}
            </text>
          ))}
          <g className={`trn-arcs ${highlight ? 'is-dim' : ''}`}>
            {bounce.segments.map((s, i) => (
              <path
                key={`${s.from}:${s.to}`}
                ref={i === last && s.from === 0 ? next : undefined}
                className={s.kind}
                d={s.kind === 'roll' ? `M${x(s.from)} ${ground - 3}H${x(s.to)}` : arc(x(s.from), x(s.to), height(s))}
                style={{ opacity: s.from === 0 ? 1 : Math.max(0.32, 0.9 + s.to / 70) }}
              />
            ))}
          </g>
          <path className="trn-flight" ref={flight} d="" />
          {bounce.points.map((p) => {
            const lit = highlight ? p.logs.some((l) => l.planId === highlight) : picked === p.day;
            return (
              <g
                key={p.day}
                className={`trn-point ${lit ? 'is-lit' : ''} ${highlight && !lit ? 'is-dim' : ''}`}
                onClick={() => onPick(p.day)}
              >
                <rect x={x(p.day) - Math.max(dayW, 24) / 2} y={ground - 28} width={Math.max(dayW, 24)} height={56} />
                <circle cx={x(p.day)} cy={ground} r={(compact ? 4.5 : 6) + (p.logs.length > 1 ? 2 : 0)} />
              </g>
            );
          })}
          {bounce.ball > 0 && <circle className="trn-goal" cx={x(bounce.ball)} cy={ground} r={compact ? 4.5 : 6} />}
          <g
            ref={ball}
            className={`trn-ball ${bounce.paused ? 'is-paused' : ''} ${sign ? `sign-${sign}` : ''}`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={release}
            onPointerCancel={cancel}
          >
            <rect x={-32} y={-52} width={64} height={70} />
            <g className="trn-ball-body">
              <circle className="trn-ball-skin" cy={-R} r={R} />
              <path className="trn-ball-seam" d={`M${-R * 0.72} ${-R * 1.55}Q0 ${-R * 0.95} ${R * 0.72} ${-R * 1.55}`} />
              <g className="trn-ball-eyes">
                {[-1, 1].map((side) => (
                  <g key={side}>
                    <circle cx={side * R * 0.34} cy={-R * 1.12} r={R * 0.27} />
                    <circle className="pupil" cx={side * R * 0.34} cy={-R * 1.12} r={R * 0.13} />
                  </g>
                ))}
              </g>
            </g>
          </g>
        </svg>
      )}
    </div>
  );
}

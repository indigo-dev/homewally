import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { t } from '../i18n';
import { FLOW_LEVELS, type FlowLevel } from '../lib/cycle';
import { haptic } from '../lib/haptics';

/** Finger travel from one level to the next. */
const STEP = 24;
const DROP = 'M24 3C24 3 6 25 6 39a18 18 0 0 0 36 0C42 25 24 3 24 3Z';

/** Pull the drop up to fill it: none, spotting, light, medium, heavy. Letting go saves. A tap opens the full form. */
export function FlowDrop({
  flow,
  disabled,
  dateLabel,
  onFlow,
  onOpen,
}: {
  flow: FlowLevel;
  /** a day that has not come yet */
  disabled: boolean;
  dateLabel: string;
  onFlow: (flow: FlowLevel) => void;
  onOpen: () => void;
}) {
  const clip = useId();
  const from = useRef<{ y: number; moved: boolean } | null>(null);
  const [draft, setDraft] = useState<number | null>(null);
  const saved = FLOW_LEVELS.indexOf(flow);
  const level = draft ?? saved;
  const top = FLOW_LEVELS.length - 1;

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = { y: e.clientY, moved: false };
  };
  const move = (e: PointerEvent) => {
    const start = from.current;
    if (!start) return;
    const travel = start.y - e.clientY;
    if (!start.moved && Math.abs(travel) < 8) return;
    start.moved = true;
    const next = Math.min(top, Math.max(0, saved + Math.round(travel / STEP)));
    if (next !== level) haptic('tap');
    setDraft(next);
  };
  const up = () => {
    const start = from.current;
    from.current = null;
    setDraft(null);
    if (!start) return;
    if (!start.moved) onOpen();
    else if (level !== saved) onFlow(FLOW_LEVELS[level]);
  };
  const cancel = () => {
    from.current = null;
    setDraft(null);
  };
  const key = (e: KeyboardEvent) => {
    if (disabled) return;
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (!step && e.key !== 'Enter') return;
    e.preventDefault();
    if (!step) return onOpen();
    const next = Math.min(top, Math.max(0, saved + step));
    if (next !== saved) onFlow(FLOW_LEVELS[next]);
  };

  return (
    <div
      className={`cyc-drop ${draft !== null ? 'pulling' : ''} ${disabled ? 'off' : ''}`}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={`${t('cycle.flowLabel')} · ${dateLabel}`}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={top}
      aria-valuenow={level}
      aria-valuetext={t(`cycle.flows.${FLOW_LEVELS[level]}`)}
      aria-disabled={disabled}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      onKeyDown={key}
    >
      <span className="cyc-drop-row" aria-hidden>
        <svg viewBox="0 0 48 60">
          <clipPath id={clip}>
            <path d={DROP} />
          </clipPath>
          <path className="cyc-drop-body" d={DROP} />
          <g clipPath={`url(#${clip})`}>
            <g className="cyc-drop-fill" style={{ '--fill': level / top } as CSSProperties}>
              <path d="M-24 4q6-5 12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0V70H-24Z" />
            </g>
          </g>
          <path className="cyc-drop-line" d={DROP} />
        </svg>
        <span className="cyc-drop-scale">
          {FLOW_LEVELS.map((id, i) => <i key={id} className={i > 0 && i <= level ? 'on' : ''} />).reverse()}
        </span>
      </span>
      <strong>{level > 0 || draft !== null ? t(`cycle.flows.${FLOW_LEVELS[level]}`) : t('cycle.flowLabel')}</strong>
      {!disabled && <span className="cyc-drop-hint">{t('cycle.dropHint')}</span>}
    </div>
  );
}

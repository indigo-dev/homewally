import { useId, type CSSProperties } from 'react';
import { careIcon } from './wording';
import type { CareItem, CarePlace, CareStep } from '../lib/healthCare';

const W = 240;
const H = 320;
const AT: Record<CarePlace, [number, number]> = {
  eye: [98, 66],
  ear: [172, 82],
  mouth: [120, 114],
  arm: [44, 228],
  chest: [138, 236],
  joint: [192, 196],
  skin: [204, 256],
};

export interface FigureDot {
  place: CarePlace;
  step: CareStep | 'offer';
  icon: CareItem['icon'];
  label: string;
  on?: boolean;
  done?: boolean;
}

/** One dot per place; the most urgent thing there decides how it looks, the chosen one what it says. */
export function figureDots(items: readonly CareItem[], selected?: string, completing?: (id: string) => boolean): FigureDot[] {
  const dots = new Map<CarePlace, FigureDot>();
  for (const item of items) {
    if (!item.place) continue;
    const on = item.id === selected;
    const known = dots.get(item.place);
    if (known && !on) continue;
    dots.set(item.place, {
      place: item.place,
      step: known && known.step !== 'calm' ? known.step : item.step,
      icon: item.icon,
      label: item.title,
      on,
      done: completing?.(item.id),
    });
  }
  return [...dots.values()];
}

/** A calm bust in the colour of the person. The dots only say where something belongs, never how somebody is. */
export function HealthFigure({ color, dots, onPick }: { color: string; dots: readonly FigureDot[]; onPick?: (place: CarePlace) => void }) {
  const id = useId();
  return (
    <span className="hlth-fig" style={{ '--c': color } as CSSProperties}>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="hlth-fig-a" />
            <stop offset=".62" className="hlth-fig-b" />
            <stop offset="1" className="hlth-fig-b" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          fill={`url(#${id})`}
          d="M120 14C156 14 174 42 174 76C174 104 163 127 146 139L146 158C148 172 162 176 180 182C214 193 226 226 229 320H11C14 226 26 193 60 182C78 176 92 172 94 158L94 139C77 127 66 104 66 76C66 42 84 14 120 14Z"
        />
      </svg>
      {dots.map((dot) => {
        const [x, y] = AT[dot.place];
        const props = {
          className: `hlth-dot is-${dot.step} ${dot.on ? 'on' : ''} ${dot.done ? 'done' : ''}`,
          style: { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` },
        };
        const inner = <i aria-hidden>{dot.done ? '✓' : dot.step === 'offer' && !dot.on ? '+' : careIcon(dot)}</i>;
        return onPick ? (
          <button key={dot.place} type="button" {...props} aria-label={dot.label} aria-pressed={dot.on} onClick={() => onPick(dot.place)}>
            {inner}
          </button>
        ) : (
          <span key={dot.place} {...props}>
            {inner}
          </span>
        );
      })}
    </span>
  );
}

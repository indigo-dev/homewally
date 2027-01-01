import { useEffect, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { t } from '../i18n';
import { prepAfter, type PrepArea, type PrepOutlook, type PrepSlotState } from '../lib/prepAreas';
import { PREP_LOCATIONS, type PrepLocation } from '../lib/prepping';
import type { PrepAreaId } from '../lib/preppingCatalog';
import './house.css';

interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
}

const ROOMS: Record<PrepAreaId, Room> = {
  warmth: { x: 92, y: 52, w: 116, h: 48 },
  care: { x: 32, y: 104, w: 112, h: 62 },
  light: { x: 148, y: 104, w: 120, h: 62 },
  food: { x: 32, y: 170, w: 112, h: 62 },
  papers: { x: 148, y: 170, w: 120, h: 62 },
  water: { x: 32, y: 242, w: 236, h: 58 },
};
const CANS = 10;

/** Things in a 26 × 24 box. The outline stays when they are missing. */
export const THINGS: Record<string, { body: string; mark?: string }> = {
  'chk-cooking-stove': { body: 'M2 14h22v8H2zM5 11h16v2H5z', mark: 'M13 9c-3-3 0-4 0-7 3 3 3 5 0 7z' },
  'chk-cooking-warmth': { body: 'M3 6h20v16H3z', mark: 'M3 11h20M3 17h20' },
  'chk-tools-basic': { body: 'M3 10h20v12H3zM9 10V6h8v4h-2V8h-4v2z', mark: 'M3 15h20' },
  'chk-firstaid-kit': { body: 'M2 6h22v16H2z', mark: 'M13 9v10M8 14h10' },
  'chk-hygiene-kit': { body: 'M7 10h12v12H7zM11 6h4v4h-4zM11 3h8v2h-8z', mark: 'M10 16h6' },
  'chk-light-led': { body: 'M2 9h13v7H2zM15 9l7-4v15l-7-4z', mark: 'M6 12.5h4' },
  'chk-radio-crank': { body: 'M2 9h22v13H2z', mark: 'M9 12.5a3 3 0 1 0 .01 0M16 13h5M16 17h5M20 9l3-7' },
  'chk-power-bank': { body: 'M8 5h11v17H8zM11 2h5v3h-5z', mark: 'M14.5 8l-4 6h5l-3 5' },
  'chk-docs-folder': { body: 'M2 6h9l3 3h10v13H2z' },
  'chk-docs-cash': { body: 'M13 4a9 9 0 1 0 .01 0z', mark: 'M13 8.5a4.5 4.5 0 1 0 .01 0' },
  'chk-grab-bag': { body: 'M4 9q0-4 4-4h10q4 0 4 4v13H4zM10 5V2h6v3z', mark: 'M8 16h10' },
};

function Thing({ id, state, x, y }: { id: string; state: PrepSlotState; x: number; y: number }) {
  const thing = THINGS[id];
  return (
    <g className={`prep-thing is-${state}`} transform={`translate(${x} ${y})`}>
      <path className="prep-thing-body" d={thing.body} />
      {thing.mark && state !== 'missing' && <path className="prep-thing-mark" d={thing.mark} />}
    </g>
  );
}

function Shell({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <svg className="prep-house" viewBox="0 0 300 306" role={label ? 'group' : undefined} aria-label={label} aria-hidden={!label}>
      <path className="prep-roof" d="M150 6 12 101H288Z" />
      {children}
      <path className="prep-ground" d="M2 237H298" />
    </svg>
  );
}

const pressable = (label: string, onPress: () => void) => ({
  role: 'button',
  tabIndex: 0,
  'aria-label': label,
  onClick: onPress,
  onKeyDown: (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    onPress();
  },
});

/** The household as a house: every area is a room, and the rooms empty while the days pass. */
export function PrepHouse({
  outlook,
  day = 0,
  visitor = false,
  onArea,
}: {
  outlook: PrepOutlook;
  day?: number;
  /** a mouse looks out from behind the cans for a moment */
  visitor?: boolean;
  /** without it the house is only a picture */
  onArea?: (id: PrepAreaId) => void;
}) {
  const left = prepAfter(outlook, day);
  const lit = (area: PrepArea) =>
    area.state !== 'missing' && (area.id === 'water' ? left.litresLeft > 0 : area.id === 'food' ? outlook.foodDays > day : true);
  const inside = (area: PrepArea) => {
    const { x, y, w, h } = ROOMS[area.id];
    if (area.id === 'water') {
      const level = Math.min(1, left.litresLeft / (outlook.persons * 2 * outlook.targetDays));
      return (
        <rect
          className="prep-water"
          x={x + 3}
          y={y + 3}
          width={w - 6}
          height={h - 6}
          rx={5}
          style={{ transform: `scaleY(${level.toFixed(3)})` }}
        />
      );
    }
    if (area.id === 'food') {
      const full = Math.ceil((Math.max(0, outlook.foodDays - day) / outlook.targetDays) * CANS);
      return (
        <>
          {visitor && (
            <g className="prep-mouse" transform={`translate(${x + w - 27} ${y + 2})`}>
              <circle cx="4" cy="8" r="4" />
              <circle cx="16" cy="8" r="4" />
              <path d="M1 15a9 8 0 0 1 18 0v10H1z" />
              <circle className="prep-mouse-eye" cx="7" cy="14" r="1.6" />
              <circle className="prep-mouse-eye" cx="13" cy="14" r="1.6" />
            </g>
          )}
          {Array.from({ length: CANS }, (_, i) => (
            <rect
              key={i}
              className={`prep-can ${i < full ? 'full' : ''}`}
              x={x + 9 + (i % 5) * 19.5}
              y={y + (i < 5 ? 43 : 27)}
              width={16}
              height={13}
              rx={3}
            />
          ))}
        </>
      );
    }
    const things = area.slots.filter((s) => THINGS[s.id]);
    return things.map((slot, i) => (
      <Thing key={slot.id} id={slot.id} state={slot.state} x={x + 10 + i * (area.id === 'care' ? 38 : 35)} y={y + h - 27} />
    ));
  };
  return (
    <Shell label={onArea && t('prepping.houseLabel')}>
      {outlook.areas.map((area) => {
        const { x, y, w, h } = ROOMS[area.id];
        const name = t(`prepping.areas.${area.id}.room`);
        return (
          <g
            key={area.id}
            className={`prep-room ${lit(area) ? 'lit' : ''} ${area.state === 'missing' ? 'open' : ''}`}
            data-area={area.id}
            {...(onArea ? pressable(t(`prepping.areas.${area.id}.title`), () => onArea(area.id)) : {})}
          >
            <rect className="prep-wall" x={x} y={y} width={w} height={h} rx={8} />
            {inside(area)}
            {onArea && (
              <text x={area.id === 'warmth' ? x + w / 2 : x + 10} y={y + 17} textAnchor={area.id === 'warmth' ? 'middle' : undefined}>
                {name}
              </text>
            )}
          </g>
        );
      })}
    </Shell>
  );
}

const PLACES: Record<PrepLocation, Room> = {
  backpack: { x: 92, y: 52, w: 116, h: 48 },
  kitchen: { x: 32, y: 104, w: 112, h: 62 },
  pantry: { x: 148, y: 104, w: 120, h: 62 },
  garage: { x: 32, y: 170, w: 112, h: 62 },
  car: { x: 148, y: 170, w: 120, h: 62 },
  cellar: { x: 32, y: 242, w: 236, h: 58 },
};

/** The practice house: the lights go out room by room, the right place lights up again. */
export function DrillHouse({
  allLit = false,
  found,
  wrong,
  onPick,
}: {
  /** the practice run is over, the power is back */
  allLit?: boolean;
  found?: PrepLocation;
  wrong?: PrepLocation;
  onPick?: (location: PrepLocation) => void;
}) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    if (allLit) return;
    const timer = window.setTimeout(() => setDark(true), 260);
    return () => window.clearTimeout(timer);
  }, [allLit]);
  return (
    <Shell label={t('prepping.houseLabel')}>
      {PREP_LOCATIONS.map((id, i) => {
        const { x, y, w, h } = PLACES[id];
        const name = t(`prepping.locations.${id}`);
        return (
          <g
            key={id}
            className={`prep-room ${!dark || found === id ? 'lit' : ''} ${wrong === id ? 'wrong' : ''}`}
            data-place={id}
            style={{ '--off': `${dark && !found ? i * 90 : 0}ms` } as CSSProperties}
            {...(onPick ? pressable(name, () => onPick(id)) : {})}
          >
            <rect className="prep-wall" x={x} y={y} width={w} height={h} rx={8} />
            <text x={x + w / 2} y={y + h / 2 + 5} textAnchor="middle">
              {name}
            </text>
          </g>
        );
      })}
    </Shell>
  );
}

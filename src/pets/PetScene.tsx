import { useEffect, useLayoutEffect, useRef, type CSSProperties, type PointerEvent } from 'react';
import { calm } from '../lib/flight';
import type { PetCoat, PetSpecies } from '../lib/pets';
import { coatOf, mateCoat, PetFigure } from './PetArt';

export type PetLife = 'blink' | 'lick' | 'ears';

const W = 360;
const H = 236;
/** The place of the pack beside the animal. */
const SACK = { x: 298, y: 152 };
const POUR_MS = 900;
const SLOP = 6;
const HABITATS: readonly PetSpecies[] = ['bird', 'fish', 'reptile'];
/** x, y, size and the side it looks to, by how many there are; more than five only crowd the picture */
type Spot = readonly [number, number, number, 1 | -1];
const PERCH: readonly (readonly Spot[])[] = [
  [[126, 82, 0.82, 1]],
  [
    [74, 82, 0.82, 1],
    [196, 82, 0.82, -1],
  ],
  [
    [54, 86, 0.72, 1],
    [126, 86, 0.72, 1],
    [200, 86, 0.72, -1],
  ],
  [
    [72, 94, 0.56, 1],
    [180, 94, 0.56, -1],
    [92, 38, 0.5, 1],
    [162, 38, 0.5, -1],
  ],
  [
    [52, 94, 0.56, 1],
    [126, 94, 0.56, 1],
    [202, 94, 0.56, -1],
    [92, 38, 0.5, 1],
    [162, 38, 0.5, -1],
  ],
];
const SWIM: readonly Spot[] = [
  [132, 112, 0.92, 1],
  [70, 146, 0.6, 1],
  [188, 156, 0.62, -1],
  [190, 92, 0.46, -1],
  [64, 96, 0.44, 1],
];
const CRAWL: readonly Spot[] = [
  [150, 146, 1, 1],
  [72, 100, 0.66, 1],
  [196, 88, 0.6, -1],
  [132, 78, 0.5, 1],
  [66, 156, 0.5, 1],
];
const SIT: readonly (readonly Spot[])[] = [
  [[128, 100, 1.22, 1]],
  [
    [76, 122, 0.86, 1],
    [180, 122, 0.86, -1],
  ],
  [
    [56, 134, 0.66, 1],
    [200, 134, 0.66, -1],
    [128, 120, 0.72, 1],
  ],
  [
    [46, 142, 0.54, 1],
    [210, 142, 0.54, -1],
    [100, 126, 0.56, 1],
    [158, 126, 0.56, -1],
  ],
  [
    [42, 146, 0.5, 1],
    [214, 146, 0.5, -1],
    [84, 128, 0.5, 1],
    [172, 128, 0.5, -1],
    [128, 118, 0.52, 1],
  ],
];

/** Same crumbs for the same pet on every draw. */
function crumbs(seed: string) {
  let n = 11;
  for (const c of seed) n = (n * 31 + c.charCodeAt(0)) % 2147483647;
  const next = () => (n = (n * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 64 }, () => ({ x: next(), y: next(), turn: Math.round(next() * 180) }));
}

interface PetSceneProps {
  petId: string;
  species: PetSpecies;
  /** one for every animal that lives here */
  coats: readonly (PetCoat | undefined)[];
  /** without a feeding task there is neither pack nor bowl */
  food?: { full: boolean };
  water?: { full: boolean };
  /** 0 clean … 1 due */
  dirt?: number;
  /** 0 … 1, undefined when nobody counts */
  level?: number;
  sackText?: string;
  /** grows with every try to feed a full animal */
  beg: number;
  /** grows with every treat */
  treat: number;
  life: PetLife | null;
  labels: { sack: string; bowl: string; water: string; clean: string };
  onFeed: () => void;
  onBowl: () => void;
  onWater: () => void;
  onClean: () => void;
}

/** One animal at home. The hand moves the pack, the eyes follow, the bowl fills and the pack gets emptier. */
export function PetScene(p: PetSceneProps) {
  const { species, food, water, dirt, level, labels } = p;
  const habitat = HABITATS.includes(species);
  const tank = species === 'fish';
  const bowl = habitat ? { x: 82, rim: tank ? 58 : 182, scale: 0.72 } : { x: 128, rim: 172, scale: 1 };
  const svg = useRef<SVGSVGElement>(null);
  const sack = useRef<SVGGElement>(null);
  const falling = useRef<SVGGElement>(null);
  const animal = useRef<SVGGElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null);
  const pouring = useRef(0);
  const swallowClick = useRef(false);

  const look = (x: number, y: number) => {
    svg.current?.style.setProperty('--look-x', `${x}px`);
    svg.current?.style.setProperty('--look-y', `${y}px`);
  };
  const over = { dx: bowl.x + 56 - SACK.x, dy: bowl.rim - 84 - SACK.y };

  function pour(from = { dx: 0, dy: 0 }) {
    if (performance.now() < pouring.current) return;
    if (sack.current) sack.current.style.transform = '';
    if (food?.full) {
      look(0, 0);
      p.onBowl();
      return;
    }
    p.onFeed();
    if (calm()) return look(0, 0);
    pouring.current = performance.now() + POUR_MS;
    const at = (d: { dx: number; dy: number }, turn: number) => `translate(${d.dx}px, ${d.dy}px) rotate(${turn}deg)`;
    const tilt = tank ? -150 : -116;
    sack.current?.animate(
      [
        { transform: at(from, 0) },
        { transform: at(over, tilt), offset: 0.28, easing: 'linear' },
        { transform: at({ dx: over.dx, dy: over.dy - 5 }, tilt - 6), offset: 0.45 },
        { transform: at(over, tilt), offset: 0.66, easing: 'ease-in-out' },
        { transform: at({ dx: 0, dy: 0 }, 0) },
      ],
      { duration: POUR_MS, easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
    );
    falling.current?.querySelectorAll('circle').forEach((c, i) => {
      c.animate(
        [
          { transform: 'translateY(0)', opacity: 0 },
          { opacity: 1, offset: 0.1 },
          { transform: 'translateY(58px)', opacity: 1 },
        ],
        { duration: 210, delay: 250 + (i % 9) * 38, easing: 'ease-in' },
      );
    });
    look(1.5, 3.5);
    window.setTimeout(() => look(0, 0), POUR_MS);
  }

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    swallowClick.current = false;
    if (e.button !== 0 || !e.isPrimary || performance.now() < pouring.current) return;
    // right away: a quick mouse is off the pack before its first move arrives
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false };
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !svg.current) return;
    const unit = W / svg.current.clientWidth;
    d.dx = Math.max(-SACK.x + 40, Math.min(24, (e.clientX - d.x) * unit));
    d.dy = Math.max(-SACK.y + 50, Math.min(18, (e.clientY - d.y) * unit));
    if (!d.moved) {
      if (Math.hypot(d.dx, d.dy) < SLOP) return;
      d.moved = true;
    }
    if (sack.current) sack.current.style.transform = `translate(${d.dx}px, ${d.dy}px) rotate(${Math.max(-24, d.dx / 8)}deg)`;
    look(Math.max(-3, Math.min(5, (SACK.x + d.dx - bowl.x) / 30)), Math.max(-5, Math.min(3, d.dy / 20 + 1)));
    if (SACK.x + d.dx < bowl.x + 92) {
      drag.current = null;
      swallowClick.current = true;
      pour(d);
    }
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    swallowClick.current = true;
    look(0, 0);
    if (sack.current) {
      const from = sack.current.style.transform;
      sack.current.style.transform = '';
      if (!calm())
        sack.current.animate([{ transform: from }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)' });
    }
  };

  const shownBeg = useRef(p.beg);
  const shownTreat = useRef(p.treat);
  useLayoutEffect(() => {
    if (p.beg === shownBeg.current && p.treat === shownTreat.current) return;
    const begging = p.beg !== shownBeg.current;
    shownBeg.current = p.beg;
    shownTreat.current = p.treat;
    if (calm()) return;
    animal.current?.animate(
      begging
        ? [
            { transform: 'none' },
            { transform: 'rotate(-9deg)', offset: 0.18 },
            { transform: 'rotate(-9deg)', offset: 0.8 },
            { transform: 'none' },
          ]
        : [
            { transform: 'none' },
            { transform: 'translateY(-7px)' },
            { transform: 'none' },
            { transform: 'translateY(-4px)' },
            { transform: 'none' },
          ],
      { duration: begging ? 1500 : 620, easing: 'ease-in-out' },
    );
  }, [p.beg, p.treat]);
  useEffect(() => () => void (drag.current = null), []);

  const spot = (x: number, y: number, w: number, h: number): CSSProperties => ({
    left: `${((x + w / 2) / W) * 100}%`,
    top: `${((y + h / 2) / H) * 100}%`,
    width: `${(w / W) * 100}%`,
    height: `${(h / H) * 100}%`,
  });
  const count = Math.min(5, p.coats.length);
  const places =
    species === 'bird' ? PERCH[count - 1] : tank ? SWIM.slice(0, count) : species === 'reptile' ? CRAWL.slice(0, count) : SIT[count - 1];
  const specks = dirt === undefined || (!habitat && species !== 'small') ? [] : crumbs(p.petId);
  const floor =
    species === 'reptile'
      ? { x: 18, y: 192, w: 216, h: 11 }
      : species === 'bird'
        ? { x: 20, y: 208, w: 212, h: 14 }
        : tank
          ? { x: 14, y: 70, w: 224, h: 126 }
          : { x: 20, y: 212, w: 214, h: 16 };

  return (
    <div className="pet-scene">
      <svg
        ref={svg}
        className={`pet-art coat-${coatOf(species, p.coats[0])} ${p.life ? `life-${p.life}` : ''} ${food?.full ? 'fed' : ''}`}
        viewBox={`0 0 ${W} ${H}`}
        aria-hidden
      >
        <ellipse className="ground" cx={W / 2} cy={218} rx={176} ry={16} />
        {species === 'bird' && (
          <>
            <path className="cage-back" d="M14 206V74C14 24 66 8 126 8s112 16 112 66v132Z" />
            <path className="cage-wire" d="M44 30v176M85 14v192M126 8v198M167 14v192M208 30v176" />
            <path className="perch" d={count > 3 ? 'M16 124h220M54 66h144' : 'M16 124h220'} />
          </>
        )}
        {tank && (
          <>
            <path className="tank-glass" d="M10 22h232v184H10Z" />
            <path className="tank-water" d="M14 58q28-6 56 0t56 0 56 0 56 0v144H14Z" />
            <path className="tank-sand" d="M14 190q40-10 90-2t134-4v18H14Z" />
            <path className="plant" d="M36 192q-10-24 2-44 12 20 4 44Zm14 0q0-18 12-30 6 18-4 30Zm158-2q-8-32 6-56 12 28 2 56Z" />
          </>
        )}
        {species === 'reptile' && (
          <>
            <path className="tank-glass" d="M10 22h232v184H10Z" />
            <path className="lamp" d="M52 22h40l-8 14H60Z" />
            <path className="lamp-light" d="M60 36h24l40 154H20Z" />
            <path className="perch" d="M100 178q50-30 134-30" />
            <path className="tank-sand" d="M12 190q50-9 110-2t118-4v20H12Z" />
          </>
        )}

        <g ref={animal} className="pet-animal">
          {places.map(([x, y, scale, side], i) => (
            <g
              key={i}
              transform={`translate(${x} ${y}) scale(${scale * side} ${scale})`}
              className={i ? `coat-${mateCoat(species, p.coats, i)}` : undefined}
            >
              {!habitat && (
                <path className="fur-body" d={`M-43 ${(194 - y) / scale}V77c0-31 14-51 43-51s43 20 43 51V${(194 - y) / scale}Z`} />
              )}
              <PetFigure species={species} />
            </g>
          ))}
        </g>
        {species === 'bird' && p.treat > 0 && (
          <g key={p.treat} className="pet-treat">
            <path className="cage-wire" d="M135 9v24" />
            <path className="millet" d="M135 30q13 18 0 52-13-34 0-52Z" />
          </g>
        )}

        {water && !tank && (
          <g transform={`translate(${habitat ? 184 : 220} ${habitat ? 182 : 192})`}>
            <path className="water-fill" style={{ transform: `scaleY(${water.full ? 1 : 0})` }} d="M-23 3q11-10 23-5t23 5Z" />
            <path className="water-bowl" d={habitat ? 'M-24 0h48l-6 20h-36Z' : 'M-24 0h48l5 22h-58Z'} />
          </g>
        )}
        {food && (
          <>
            <g ref={falling} className="kibble" transform={`translate(${bowl.x + 3} ${bowl.rim - 60})`}>
              {Array.from({ length: 14 }, (_, i) => (
                <circle key={i} cx={((i * 7) % 17) - 8} cy={((i * 5) % 9) - 4} r={habitat ? 2 : 3.2} />
              ))}
            </g>
            {tank ? (
              <g className={`flakes ${food.full ? 'on' : ''}`}>
                {[-34, -21, -9, 4, 15, 28, 39].map((x, i) => (
                  <ellipse key={x} cx={bowl.x + x} cy={59 + (i % 3) * 3} rx={4.5} ry={1.8} />
                ))}
              </g>
            ) : (
              <g transform={`translate(${bowl.x} ${bowl.rim}) scale(${bowl.scale})`}>
                <ellipse className="bowl-rim" rx={55} ry={10} />
                <ellipse className="bowl-in" rx={48} ry={6.5} />
                <g className="pet-food" style={{ transform: `scaleY(${food.full ? 1 : 0})` }}>
                  <path className="food" d="M-45 2q12-17 26-14 8-12 21-8 13-5 20 7 14-2 23 14Q0 9-45 2Z" />
                  <path className="food-dots" d="M-28-3h.1M-14-9h.1M0-13h.1M13-8h.1M27-5h.1M-7-3h.1M7-2h.1M19-13h.1" />
                </g>
                <path className="bowl" d="M-54 2H54l7 26q1 6-6 6h-110q-7 0-6-6Z" />
                <path className="bowl-rim" d="M-55 0a55 10 0 0 0 110 0l-7 0a48 6.5 0 0 1-96 0Z" />
                <path
                  className="bowl-paw"
                  d="M0 14c-5 0-8 5-8 8s4 4 8 4 8-1 8-4-3-8-8-8Zm-10-1a2.5 3 0 1 0 .1 0Zm20 0a2.5 3 0 1 0 .1 0ZM-4 7a2.5 3 0 1 0 .1 0Zm8 0a2.5 3 0 1 0 .1 0Z"
                />
              </g>
            )}
          </>
        )}
        {species === 'bird' && <path className="tray" d="M10 206h232l-4 19q-1 4-5 4H19q-4 0-5-4Z" />}
        {tank && <path className="algae" style={{ opacity: (dirt ?? 0) * 0.42 }} d="M14 58h224v144H14Z" />}
        {specks.map((c, i) => (
          <ellipse
            key={i}
            className={`speck ${i < Math.round((dirt ?? 0) * specks.length) ? '' : 'gone'} ${tank ? 'green' : ''}`}
            cx={floor.x + c.x * floor.w}
            cy={floor.y + c.y * floor.h}
            rx={tank ? 1.8 : 2.8}
            ry={tank ? 1.8 : 1.4}
            style={{ transitionDelay: `${Math.round(c.x * 180)}ms`, rotate: `${c.turn}deg` }}
          />
        ))}
        {(tank || species === 'reptile') && <path className="tank-front" d="M10 22h232v184H10Z" />}

        {food && (
          <g ref={sack} className="pet-sack">
            <clipPath id={`sack-${p.petId}`}>
              <path d="M268 112h60l5 96q0 4-4 4h-62q-4 0-4-4Z" />
            </clipPath>
            <path className="sack" d="M268 112h60l5 96q0 4-4 4h-62q-4 0-4-4Z" />
            <g clipPath={`url(#sack-${p.petId})`}>
              {level !== undefined && (
                <rect
                  className="sack-level"
                  x={260}
                  y={112}
                  width={76}
                  height={100}
                  style={{ transform: `scaleY(${Math.max(level > 0 ? 0.04 : 0, Math.min(1, level))})` }}
                />
              )}
            </g>
            <path className="sack-top" d="M268 112l5-13q1-3 4-3h42q3 0 4 3l5 13Z" />
            <path className="sack-edge" d="M268 112h60" />
            {p.sackText ? (
              <text x={298} y={142} textAnchor="middle">
                {p.sackText}
              </text>
            ) : (
              <path
                className="sack-paw"
                transform="translate(298 158) scale(1.7)"
                d="M0 0c-5 0-8 5-8 8s4 4 8 4 8-1 8-4-3-8-8-8Zm-10-1a2.5 3 0 1 0 .1 0Zm20 0a2.5 3 0 1 0 .1 0ZM-4-7a2.5 3 0 1 0 .1 0Zm8 0a2.5 3 0 1 0 .1 0Z"
              />
            )}
          </g>
        )}
      </svg>
      {food && (
        <>
          <button
            type="button"
            className="pet-hit"
            style={tank ? spot(20, 34, 130, 44) : spot(bowl.x - 56 * bowl.scale, bowl.rim - 18, 112 * bowl.scale, habitat ? 26 : 56)}
            aria-label={labels.bowl}
            onClick={p.onBowl}
          />
          <button
            type="button"
            className="pet-hit pack"
            style={spot(258, 92, 80, 122)}
            aria-label={labels.sack}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onClick={() => (swallowClick.current ? (swallowClick.current = false) : pour())}
          />
        </>
      )}
      {water && !tank && (
        <button
          type="button"
          className="pet-hit"
          style={habitat ? spot(156, 170, 56, 36) : spot(192, 176, 56, 42)}
          aria-label={labels.water}
          onClick={p.onWater}
        />
      )}
      {specks.length > 0 && (
        <button
          type="button"
          className="pet-hit"
          style={
            tank
              ? spot(16, 92, 222, 108)
              : species === 'reptile'
                ? spot(14, 192, 224, 34)
                : habitat
                  ? spot(14, 204, 224, 28)
                  : spot(16, 206, 170, 28)
          }
          aria-label={labels.clean}
          onClick={p.onClean}
        />
      )}
    </div>
  );
}

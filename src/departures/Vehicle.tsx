import { contrastInk } from '../lib/colors';
import { PRODUCT_META, type RouteMode, type TransitProduct } from '../lib/departures';

/** Short enough to stay readable on the vehicle: "ICE 1612" becomes "ICE". */
function shortLine(line: string) {
  const plain = line.replace(/^(bus|tram|str)\s+/i, '');
  const tight = plain.replace(/\s+/g, '');
  return tight.length <= 5 ? tight : (plain.split(/\s+/)[0] ?? '').slice(0, 5);
}

const BODY: Record<'bus' | 'tram' | 'train' | 'ferry', string> = {
  bus: 'M7 6H46Q50 6 50 10V30Q50 32 48 32H4Q2 32 2 30V13Q2 6 7 6Z',
  tram: 'M11 7H41Q50 9 50 19V29Q50 32 47 32H5Q2 32 2 29V19Q2 9 11 7Z',
  train: 'M18 6H50V32H6Q2 32 2 28Q2 23 7 17T18 6Z',
  ferry: 'M12 7H44V17H51L45 33H9L1 17H12Z',
};

const shape = (product: TransitProduct) =>
  product === 'bus' ? 'bus' : product === 'tram' ? 'tram' : product === 'ferry' ? 'ferry' : 'train';

/** A bus, tram, train or ferry with its line on the side. It drives to the left, towards the stop. */
export function Vehicle({
  product,
  line,
  cancelled,
  awake,
  flip,
}: {
  product: TransitProduct;
  line: string;
  cancelled?: boolean;
  /** Small surprise: the vehicle opens its eyes. */
  awake?: boolean;
  /** Drives to the right */
  flip?: boolean;
}) {
  const kind = shape(product);
  const color = PRODUCT_META[product].color;
  const ink = cancelled ? 'var(--danger)' : contrastInk(color);
  const text = shortLine(line);
  return (
    <svg className={`dep-vehicle ${cancelled ? 'is-cancelled' : ''}`} viewBox="0 0 52 40" aria-hidden focusable="false">
      <g transform={flip ? 'translate(52 0) scale(-1 1)' : undefined}>
        {kind === 'tram' && <path className="dep-vehicle-wire" d="M20 7L26 1L32 7" />}
        {kind === 'ferry' && !cancelled && <path d="M30 7V1H37V7Z" fill={color} />}
        <path className="dep-vehicle-body" d={BODY[kind]} fill={cancelled ? undefined : color} />
        {!cancelled && kind !== 'ferry' && <circle cx="5.5" cy="27" r="2" fill="#fde68a" />}
        {kind !== 'ferry' &&
          (kind === 'bus' ? [13, 39] : [11, 19, 33, 41]).map((x) => (
            <circle key={x} className="dep-vehicle-wheel" cx={x} cy={kind === 'bus' ? 33 : 34} r={kind === 'bus' ? 4.5 : 3} />
          ))}
      </g>
      {awake ? (
        <g className="dep-vehicle-eyes">
          <circle cx="17" cy="18" r="6" fill="#fff" />
          <circle cx="32" cy="18" r="6" fill="#fff" />
          <circle cx="15" cy="19" r="2.6" fill="#111" />
          <circle cx="30" cy="19" r="2.6" fill="#111" />
        </g>
      ) : (
        <text
          x={kind === 'train' ? (flip ? 24 : 28) : 26}
          y={kind === 'ferry' ? 26 : 25}
          textAnchor="middle"
          fontSize={text.length <= 3 ? 15 : text.length === 4 ? 13 : 11}
          fill={ink}
          textDecoration={cancelled ? 'line-through' : undefined}
        >
          {text}
        </text>
      )}
    </svg>
  );
}

/** What moves along a route strip. It drives to the right, towards the destination. */
export function Traveller({ mode }: { mode: RouteMode }) {
  if (mode === 'transit') return <span className="dep-walker">🚶</span>;
  return mode === 'bike' ? (
    <svg className="dep-vehicle" viewBox="0 0 52 40" aria-hidden focusable="false">
      <g className="dep-bike">
        <circle cx="13" cy="27" r="9" />
        <circle cx="39" cy="27" r="9" />
        <path d="M13 27L20 13H34L26 27H13M20 13L26 27M34 13L39 27M34 13V8H39M16 11H23" />
      </g>
    </svg>
  ) : (
    <svg className="dep-vehicle" viewBox="0 0 52 40" aria-hidden focusable="false">
      <path className="dep-car-body" d="M3 30V22Q3 18 8 17L14 9Q15 7 18 7H31Q34 7 36 9L42 17Q49 18 49 24V30Q49 33 46 33H6Q3 33 3 30Z" />
      <path className="dep-car-window" d="M14 17L18 11H24V17ZM28 11H32L37 17H28Z" />
      <circle className="dep-vehicle-wheel" cx="14" cy="33" r="5" />
      <circle className="dep-vehicle-wheel" cx="38" cy="33" r="5" />
      <circle cx="46.5" cy="24" r="2" fill="#fde68a" />
    </svg>
  );
}

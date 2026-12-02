import type { GameId } from './store';

/** Drawn SVG cover artwork for each game, shared between the games grid and per-game start screens. */
export function GameArt({ id }: { id: GameId }) {
  if (id === 'mines')
    return (
      <svg viewBox="0 0 120 80">
        {Array.from({ length: 24 }, (_, i) => {
          const x = (i % 6) * 19 + 4;
          const y = Math.floor(i / 6) * 19 + 2;
          const open = [0, 1, 2, 6, 7, 12, 13, 14, 18, 19].includes(i);
          return <rect key={i} x={x} y={y} width="17" height="17" rx="4" className={open ? 'a-open' : 'a-closed'} />;
        })}
        <text x="31.5" y="33" className="a-n1">
          1
        </text>
        <text x="50.5" y="52" className="a-n2">
          2
        </text>
        <text x="88.5" y="14" className="a-flag">
          ⚑
        </text>
      </svg>
    );
  if (id === 'tiles')
    return (
      <svg viewBox="0 0 120 80">
        {[
          [8, 42, 0],
          [32, 42, 0],
          [56, 42, 0],
          [80, 42, 0],
          [8, 14, 0],
          [32, 14, 0],
          [56, 14, 0],
          [80, 14, 0],
          [20, 34, 1],
          [44, 34, 1],
          [68, 34, 1],
          [20, 8, 1],
          [44, 8, 1],
          [68, 8, 1],
          [44, 21, 2],
        ].map(([x, y, z], i) => (
          <g key={i}>
            <rect x={x + 2.5} y={y + 4} width="22" height="31" rx="4" className="a-tile-side" />
            <rect x={x} y={y} width="22" height="31" rx="4" className={`a-tile z${z}`} />
            {i % 3 === 0 ? (
              <circle cx={x + 11} cy={y + 15.5} r="5" className={`a-dot d${i % 5}`} />
            ) : i % 3 === 1 ? (
              <rect x={x + 6.5} y={y + 11} width="9" height="9" rx="2" className={`a-dot d${i % 5}`} />
            ) : (
              <path
                d={`M${x + 11},${y + 9} L${x + 16.5},${y + 15.5} L${x + 11},${y + 22} L${x + 5.5},${y + 15.5} Z`}
                className={`a-dot d${i % 5}`}
              />
            )}
          </g>
        ))}
      </svg>
    );
  if (id === 'gems')
    return (
      <svg viewBox="0 0 120 80">
        {Array.from({ length: 15 }, (_, i) => (
          <circle key={i} cx={(i % 5) * 22 + 16} cy={Math.floor(i / 5) * 24 + 16} r="8" className={`a-gem g${(i * 7) % 6}`} />
        ))}
      </svg>
    );
  if (id === 'paddle')
    return (
      <svg viewBox="0 0 120 80">
        <rect x="2" y="2" width="116" height="76" rx="8" className="a-field" />
        <line x1="60" y1="8" x2="60" y2="72" className="a-net" />
        <rect x="10" y="22" width="4" height="22" rx="2" className="a-left" />
        <rect x="106" y="38" width="4" height="22" rx="2" className="a-right" />
        <circle cx="74" cy="34" r="3.5" className="a-ball" />
      </svg>
    );
  if (id === 'bricks')
    return (
      <svg viewBox="0 0 120 80">
        <rect x="2" y="2" width="116" height="76" rx="8" className="a-field" />
        {Array.from({ length: 15 }, (_, i) => {
          const c = i % 5;
          const r = Math.floor(i / 5);
          if (r === 2 && c === 2) return null;
          return <rect key={i} x={10 + c * 20.5} y={10 + r * 9} width="18" height="6.5" rx="2" className={`a-dot d${(r + c) % 5}`} />;
        })}
        <rect x="44" y="65" width="32" height="4.5" rx="2.2" className="a-right" />
        <circle cx="64" cy="48" r="3.2" className="a-left" />
      </svg>
    );
  if (id === 'rockets')
    return (
      <svg viewBox="0 0 120 80">
        <rect x="2" y="2" width="116" height="76" rx="8" className="a-field" />
        <path d="M2,78 L2,60 Q32,58 60,36 Q88,58 118,60 L118,78 Z" className="a-hill" />
        <circle cx="16" cy="55" r="4.5" className="a-left" />
        <circle cx="104" cy="55" r="4.5" className="a-right" />
        <path d="M18,52 Q60,4 102,52" fill="none" className="a-arc" />
        <circle cx="60" cy="24" r="2.8" className="a-ball" />
      </svg>
    );
  if (id === 'pool')
    return (
      <svg viewBox="0 0 120 80">
        <rect x="2" y="2" width="116" height="76" rx="8" className="a-pool-rail" />
        <rect x="8" y="8" width="104" height="64" rx="4" className="a-pool-felt" />
        <circle cx="32" cy="40" r="4.8" className="a-ball" />
        {[
          [72, 40, 'd1'],
          [81, 34, 'd0'],
          [81, 46, 'd3'],
          [90, 28, 'd2'],
          [90, 40, 'd4'],
          [90, 52, 'd1'],
        ].map(([cx, cy, cls], i) => (
          <circle key={i} cx={Number(cx)} cy={Number(cy)} r="4.6" className={`a-dot ${cls}`} />
        ))}
      </svg>
    );
  return (
    <svg viewBox="0 0 120 80">
      <rect x="2" y="2" width="116" height="76" rx="10" className="a-golf-frame" />
      <rect x="6" y="6" width="108" height="68" rx="7" className="a-golf-turf" />
      <rect x="55" y="10" width="7" height="32" rx="3.5" className="a-golf-wall" />
      <rect x="55" y="47" width="7" height="22" rx="3.5" className="a-golf-gate" />
      <rect x="18" y="51" width="26" height="15" rx="6" className="a-golf-water" />
      <path d="M22,29 Q58,56 96,34" fill="none" className="a-golf-putt" />
      <circle cx="22" cy="29" r="4.2" className="a-ball" />
      <circle cx="96" cy="34" r="6.5" className="a-golf-cup-ring" />
      <circle cx="96" cy="34" r="4.8" className="a-golf-hole" />
      <line x1="96" y1="34" x2="96" y2="12" className="a-golf-pole" />
      <rect x="96" y="12" width="12" height="7.5" rx="2" className="a-golf-flag" />
    </svg>
  );
}

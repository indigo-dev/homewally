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
  if (id === 'pinball')
    return (
      <svg viewBox="0 0 120 80">
        <rect x="2" y="2" width="116" height="76" rx="10" className="a-field" />
        {/* Top arch & right launch lane */}
        <path d="M12,72 L12,26 Q12,8 58,8 Q106,8 106,26 L106,72" fill="none" className="a-pb-rail" />
        <line x1="97" y1="26" x2="97" y2="72" className="a-pb-rail" />
        {/* Bumpers */}
        <circle cx="42" cy="28" r="7.5" className="a-dot d0" />
        <circle cx="68" cy="28" r="7.5" className="a-dot d2" />
        <circle cx="55" cy="43" r="8" className="a-dot d1" />
        {/* Drop targets */}
        <rect x="17" y="32" width="3.5" height="10" rx="1.5" className="a-dot d3" />
        <rect x="89" y="32" width="3.5" height="10" rx="1.5" className="a-dot d4" />
        {/* Flippers */}
        <line x1="30" y1="62" x2="49" y2="69" className="a-pb-flip" />
        <line x1="80" y1="62" x2="61" y2="69" className="a-pb-flip" />
        {/* Chrome pinball */}
        <circle cx="77" cy="48" r="4" className="a-ball" />
      </svg>
    );
  if (id === 'hopper')
    return (
      <svg viewBox="0 0 120 80">
        <rect x="2" y="2" width="116" height="76" rx="10" className="a-hp-sky" />
        {/* Soft clouds */}
        <circle cx="24" cy="20" r="7" className="a-hp-cloud" />
        <circle cx="31" cy="19" r="5.5" className="a-hp-cloud" />
        <circle cx="94" cy="24" r="6.5" className="a-hp-cloud" />
        <circle cx="101" cy="23" r="5" className="a-hp-cloud" />
        {/* Platforms */}
        <rect x="16" y="61" width="28" height="6" rx="3" className="a-hp-plat" />
        <rect x="66" y="51" width="28" height="6" rx="3" className="a-hp-move" />
        <rect x="38" y="34" width="28" height="6" rx="3" className="a-hp-plat" />
        <rect x="74" y="18" width="24" height="6" rx="3" className="a-hp-plat" />
        {/* Spring pad */}
        <rect x="46" y="30" width="12" height="3.5" rx="1.5" className="a-hp-spring" />
        {/* Star pickup */}
        <circle cx="86" cy="11" r="3.6" className="a-hp-star" />
        {/* Bouncing hero */}
        <circle cx="52" cy="19" r="7.2" className="a-hp-hero" />
        <circle cx="50" cy="17.5" r="1.5" fill="#fff" />
        <circle cx="54.5" cy="17.5" r="1.5" fill="#fff" />
        <circle cx="50.4" cy="17.5" r="0.8" fill="#0f172a" />
        <circle cx="54.9" cy="17.5" r="0.8" fill="#0f172a" />
      </svg>
    );
  if (id === 'flappy')
    return (
      <svg viewBox="0 0 120 80">
        <rect x="2" y="2" width="116" height="76" rx="10" className="a-fl-sky" />
        <circle cx="98" cy="18" r="8" className="a-fl-sun" />
        <circle cx="24" cy="19" r="6" className="a-fl-cloud" />
        <circle cx="31" cy="18" r="4.8" className="a-fl-cloud" />
        {/* Blooming hedges */}
        <path d="M66,2V23a4,4 0 0 0 5.6,1.6 a4,4 0 0 0 6,0.2 a4,4 0 0 0 5.4,-1.4V2Z" className="a-fl-hedge" />
        <circle cx="66.5" cy="7" r="3.6" className="a-fl-hedge" />
        <circle cx="82.5" cy="9" r="3.6" className="a-fl-hedge" />
        <circle cx="66.5" cy="13" r="3.6" className="a-fl-hedge" />
        <circle cx="82.5" cy="15" r="3.6" className="a-fl-hedge" />
        <circle cx="66.5" cy="19" r="3.6" className="a-fl-hedge" />
        <circle cx="82.5" cy="21" r="3.6" className="a-fl-hedge" />
        <path d="M66,72V54a4,4 0 0 1 5.6,-1.6 a4,4 0 0 1 6,0.2 a4,4 0 0 1 5.4,1.4V72Z" className="a-fl-hedge" />
        <circle cx="66.5" cy="56" r="3.6" className="a-fl-hedge" />
        <circle cx="82.5" cy="58" r="3.6" className="a-fl-hedge" />
        <circle cx="66.5" cy="62" r="3.6" className="a-fl-hedge" />
        <circle cx="82.5" cy="64" r="3.6" className="a-fl-hedge" />
        <circle cx="66.5" cy="67" r="3.6" className="a-fl-hedge" />
        <circle cx="82.5" cy="69" r="3.6" className="a-fl-hedge" />
        <circle cx="71" cy="10" r="1.7" className="a-fl-leaf" />
        <circle cx="78" cy="16" r="1.7" className="a-fl-leaf" />
        <circle cx="77" cy="61" r="1.7" className="a-fl-leaf" />
        <circle cx="70" cy="65" r="1.7" className="a-fl-leaf" />
        <circle cx="69" cy="23" r="2.4" className="a-fl-bloom" />
        <circle cx="79" cy="24" r="2.8" className="a-fl-bloom" />
        <circle cx="70" cy="54" r="2.8" className="a-fl-bloom" />
        <circle cx="80" cy="55" r="2.3" className="a-fl-bloom" />
        {/* Meadow */}
        <path
          d="M2,69 q7,-4 14,0 t14,0 t14,0 t14,0 t14,0 t14,0 t14,0 t18,0 V70 a8,8 0 0 1 -8,8 H10 a8,8 0 0 1 -8,-8 Z"
          className="a-fl-meadow"
        />
        <circle cx="75" cy="39" r="3.2" className="a-fl-star" />
        {/* Butterfly */}
        <g transform="rotate(-10 40 42)">
          <path d="M41,42 C31,38 24,38 26,32 C29,26 37,33 42,41 Z" className="a-fl-wing far" />
          <path d="M42,42 C31,33 30,19 38,18 C47,17 53,31 45,42 Z" className="a-fl-wing" />
          <circle cx="39.5" cy="26" r="2.6" className="a-fl-spot" />
          <circle cx="45" cy="31" r="1.7" className="a-fl-spot" />
          <ellipse cx="41" cy="42.5" rx="10" ry="2.5" className="a-fl-body" />
          <path d="M50,41 q3,-7 7,-7 M50,41 q5,-4 9,-3" className="a-fl-feeler" fill="none" />
        </g>
      </svg>
    );
  if (id === 'things')
    return (
      <svg viewBox="0 0 120 80">
        <rect x="2" y="2" width="116" height="76" rx="10" className="a-th-bg" />
        {/* A pile of colorful tiny things, edge to edge */}
        {[
          [12, 14, 6.4, 0],
          [25, 10, 5.4, 2],
          [37, 15, 6.6, 3],
          [50, 11, 5.6, 1],
          [62, 15, 6.4, 4],
          [75, 10, 5.6, 0],
          [87, 15, 6.6, 2],
          [100, 11, 5.6, 3],
          [109, 18, 5.8, 1],
          [16, 28, 5.8, 3],
          [30, 27, 6.4, 1],
          [44, 28, 5.6, 4],
          [56, 28, 6.6, 0],
          [70, 26, 5.8, 3],
          [83, 29, 5.8, 1],
          [97, 26, 6.6, 4],
          [11, 42, 6.4, 1],
          [24, 42, 5.6, 4],
          [36, 40, 6.4, 0],
          [49, 42, 5.8, 2],
          [62, 41, 5.6, 1],
          [74, 42, 6.6, 2],
          [108, 38, 5.8, 0],
          [17, 56, 5.8, 2],
          [30, 55, 6.6, 3],
          [43, 56, 5.6, 1],
          [55, 54, 6.4, 4],
          [68, 56, 5.8, 0],
          [12, 69, 5.4, 0],
          [25, 68, 6, 1],
          [38, 69, 5.6, 2],
          [50, 68, 6, 3],
          [63, 69, 5.6, 2],
          [77, 68, 5.8, 4],
        ].map(([cx, cy, r, c], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} className={`a-dot d${c}`} />
        ))}
        {/* Magnifying glass */}
        <circle cx="88" cy="53" r="10.5" className="a-th-lens" />
        <line x1="95.5" y1="60.5" x2="104" y2="69" className="a-th-handle" />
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

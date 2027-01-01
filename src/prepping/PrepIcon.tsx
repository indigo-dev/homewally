import { SymPair } from '../components/Sym';
import { PREP_EMOJI, type PrepCategory } from '../lib/prepping';
import type { PrepScenarioId } from '../lib/preppingCatalog';

/** The picture of a supplies category in the symbol set of the app. */
export function PrepIcon({ category, size = 28 }: { category: PrepCategory; size?: number }) {
  return <SymPair main={PREP_EMOJI[category]} size={size} />;
}

/** Pictorial 6-shape SVG emblems for Emergency Scenarios (blackout, flood, cold wave, water outage, fire, storm). */
export function ScenarioIcon({ scenario, color, size = 32 }: { scenario: PrepScenarioId; color: string; size?: number }) {
  return (
    <svg className="prep-svg-icon" width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden>
      {renderScenarioSvg(scenario, color)}
    </svg>
  );
}

function renderScenarioSvg(id: PrepScenarioId, c: string) {
  const light = '#f8fafc';
  const stroke = 'rgba(15, 23, 42, 0.24)';

  switch (id) {
    case 'blackout':
      return (
        <g>
          <circle cx="18" cy="18" r="14" fill={c} opacity="0.18" />
          <path d="M20.5 6.5L10.5 19.5h7l-2 10 10-13h-7l2-10z" fill={c} stroke={stroke} strokeWidth="1.3" strokeLinejoin="round" />
        </g>
      );
    case 'flood':
      return (
        <g>
          <circle cx="18" cy="18" r="14" fill={c} opacity="0.18" />
          <path d="M11 19l7-6.5 7 6.5" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M7.5 23.5c2.2 0 2.6-2 5-2s2.8 2 5.5 2 2.8-2 5.5-2 2.8 2 5 2" stroke={c} strokeWidth="2.6" strokeLinecap="round" />
          <path
            d="M9 28c2 0 2.4-1.6 4.5-1.6s2.5 1.6 4.5 1.6 2.5-1.6 4.5-1.6 2.5 1.6 4.5 1.6"
            stroke={c}
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.7"
          />
        </g>
      );
    case 'coldWave':
      return (
        <g>
          <circle cx="18" cy="18" r="14" fill={c} opacity="0.18" />
          <g stroke={c} strokeWidth="2.3" strokeLinecap="round">
            <line x1="18" y1="7" x2="18" y2="29" />
            <line x1="7" y1="18" x2="29" y2="18" />
            <line x1="10.2" y1="10.2" x2="25.8" y2="25.8" />
            <line x1="25.8" y1="10.2" x2="10.2" y2="25.8" />
          </g>
          <circle cx="18" cy="18" r="3" fill={light} stroke={c} strokeWidth="2" />
        </g>
      );
    case 'waterOutage':
      return (
        <g>
          <circle cx="18" cy="18" r="14" fill={c} opacity="0.18" />
          <path d="M18 7.5S11 15.8 11 21a7 7 0 0 0 14 0c0-5.2-7-13.5-7-13.5z" fill={c} stroke={stroke} strokeWidth="1.3" />
          <line x1="9" y1="9" x2="27" y2="27" stroke={light} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="9" y1="9" x2="27" y2="27" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 'fireEvac':
      return (
        <g>
          <circle cx="18" cy="18" r="14" fill={c} opacity="0.18" />
          <path
            d="M18.5 7c3 4 7.5 7.5 7.5 13a8 8 0 0 1-16 0c0-2.8 1.2-5.4 3-7.4.3 2.2 1.7 3.4 2.8 3.4 0-3.7 1-6.5 2.7-9z"
            fill={c}
            stroke={stroke}
            strokeWidth="1.3"
          />
          <path d="M18 19.5c1.5 1.8 3 3.3 3 5.2a3 3 0 0 1-6 0c0-1.9 1.5-3.4 3-5.2z" fill="#fde047" />
        </g>
      );
    case 'storm':
      return (
        <g>
          <circle cx="18" cy="18" r="14" fill={c} opacity="0.18" />
          <path d="M12.5 20.5h12a4 4 0 0 0 .5-8 5.8 5.8 0 0 0-11.2 1.2 3.4 3.4 0 0 0-1.3 6.8z" fill={c} stroke={stroke} strokeWidth="1.3" />
          <path d="M11 25h11a2 2 0 1 1 0 4M10 28.5h6" stroke={c} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
  }
}

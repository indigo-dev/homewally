import { PREP_CATEGORY_COLORS, type PrepCategory } from '../lib/prepping';
import type { PrepScenarioId } from '../lib/preppingCatalog';

/**
 * Pictorial 12-shape SVG icon pack for Emergency Preparedness categories
 * (water canisters, canned food, flashlight, crank radio, battery/solar, first aid, stove, hygiene, documents, tools, care, grab-bag).
 */
export function PrepIcon({
  category,
  color,
  size = 28,
  className = '',
}: {
  category: PrepCategory;
  color?: string;
  size?: number;
  className?: string;
}) {
  const c = color || PREP_CATEGORY_COLORS[category];
  return (
    <svg className={`prep-svg-icon ${className}`.trim()} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden>
      {renderCategorySvg(category, c)}
    </svg>
  );
}

/** Pictorial 6-shape SVG emblems for Emergency Scenarios (blackout, flood, cold wave, water outage, fire, storm). */
export function ScenarioIcon({ scenario, color, size = 32 }: { scenario: PrepScenarioId; color: string; size?: number }) {
  return (
    <svg className="prep-svg-icon" width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden>
      {renderScenarioSvg(scenario, color)}
    </svg>
  );
}

function renderCategorySvg(cat: PrepCategory, c: string) {
  const stroke = 'rgba(15, 23, 42, 0.28)';
  const light = '#f8fafc';
  const gloss = 'rgba(255, 255, 255, 0.55)';

  switch (cat) {
    case 'water':
      return (
        <g>
          <rect x="13" y="5.5" width="7" height="3.5" rx="1.4" fill={light} stroke={stroke} strokeWidth="1.2" />
          <path
            d="M11 9.5h12.5a4.5 4.5 0 0 1 4.5 4.5v13a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 8 27V12.5A3 3 0 0 1 11 9.5z"
            fill={c}
            stroke={stroke}
            strokeWidth="1.4"
          />
          <rect x="21" y="12.2" width="4" height="6" rx="1.8" fill={light} opacity="0.35" />
          <path d="M18 16.5c0 0-3.5 4.2-3.5 6.4a3.5 3.5 0 0 0 7 0c0-2.2-3.5-6.4-3.5-6.4z" fill={light} opacity="0.92" />
        </g>
      );

    case 'food':
      return (
        <g>
          <ellipse cx="18" cy="9.5" rx="9.5" ry="3.2" fill={light} stroke={stroke} strokeWidth="1.3" />
          <path d="M8.5 9.5v17c0 1.8 4.3 3.2 9.5 3.2s9.5-1.4 9.5-3.2v-17" fill={c} stroke={stroke} strokeWidth="1.4" />
          <rect x="9.5" y="15" width="17" height="8" rx="1.5" fill={light} opacity="0.9" />
          <circle cx="15" cy="19" r="2.2" fill={c} />
          <path d="M19.5 17.5h4.5M19.5 20.5h3.5" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="18" cy="9.5" rx="7" ry="1.8" fill={c} opacity="0.35" />
        </g>
      );

    case 'light':
      return (
        <g transform="rotate(-35 18 18)">
          <path d="M21 12.5l6.5-2.5v16L21 23.5v-11z" fill={light} stroke={stroke} strokeWidth="1.3" />
          <rect x="6.5" y="13.5" width="14.5" height="9" rx="3" fill={c} stroke={stroke} strokeWidth="1.4" />
          <rect x="13" y="16" width="4" height="2.4" rx="1" fill={light} />
          <path d="M29.5 13l3-1.5M29.5 18h3.5M29.5 23l3 1.5" stroke={c} strokeWidth="2" strokeLinecap="round" />
        </g>
      );

    case 'radio':
      return (
        <g>
          <path d="M10 12.5L25 6.5" stroke={c} strokeWidth="2.2" strokeLinecap="round" />
          <rect x="5.5" y="12" width="25" height="17" rx="4" fill={c} stroke={stroke} strokeWidth="1.4" />
          <circle cx="13.2" cy="20.5" r="4.6" fill={light} />
          <circle cx="13.2" cy="20.5" r="1.8" fill={c} />
          <rect x="20.5" y="15.5" width="7" height="4.2" rx="1.4" fill={light} />
          <circle cx="22.5" cy="23.8" r="1.5" fill={light} />
          <circle cx="26.2" cy="23.8" r="1.5" fill={light} />
        </g>
      );

    case 'power':
      return (
        <g>
          <rect x="14" y="5.5" width="8" height="3.2" rx="1.2" fill={light} stroke={stroke} strokeWidth="1.2" />
          <rect x="9.5" y="8.5" width="17" height="22" rx="3.5" fill={c} stroke={stroke} strokeWidth="1.4" />
          <path d="M19.5 13l-5.5 7h4l-1.5 6 5.5-7h-4l1.5-6z" fill={light} />
        </g>
      );

    case 'firstAid':
      return (
        <g>
          <path d="M13.5 11V8.5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2V11" stroke={c} strokeWidth="2.4" strokeLinecap="round" />
          <rect x="5.5" y="11" width="25" height="19" rx="4" fill={c} stroke={stroke} strokeWidth="1.4" />
          <rect x="16" y="15" width="4" height="11" rx="1.2" fill={light} />
          <rect x="12.5" y="18.5" width="11" height="4" rx="1.2" fill={light} />
        </g>
      );

    case 'cooking':
      return (
        <g>
          <path
            d="M18 6.5c2.2 3 5.2 5.4 5.2 9.2a5.2 5.2 0 0 1-10.4 0c0-1.9.8-3.5 2-4.8.2 1.4 1.1 2.2 1.8 2.2 0-2.5.6-4.7 1.4-6.6z"
            fill={c}
            stroke={stroke}
            strokeWidth="1.2"
          />
          <rect x="9.5" y="22.5" width="17" height="6.5" rx="2.2" fill={c} stroke={stroke} strokeWidth="1.4" />
          <path d="M7.5 22.5h21" stroke={light} strokeWidth="2" strokeLinecap="round" />
        </g>
      );

    case 'hygiene':
      return (
        <g>
          <path d="M15.5 7.5h7M18 7.5v4" stroke={c} strokeWidth="2.2" strokeLinecap="round" />
          <rect x="11" y="11.5" width="14" height="18.5" rx="4.5" fill={c} stroke={stroke} strokeWidth="1.4" />
          <rect x="14" y="16.5" width="8" height="8" rx="2" fill={light} opacity="0.9" />
          <circle cx="27.5" cy="12" r="2" fill={c} opacity="0.65" />
          <circle cx="29" cy="17" r="1.4" fill={c} opacity="0.5" />
        </g>
      );

    case 'documents':
      return (
        <g>
          <path
            d="M8.5 7h12l7 7v15a2.5 2.5 0 0 1-2.5 2.5h-16.5A2.5 2.5 0 0 1 6 29V9.5A2.5 2.5 0 0 1 8.5 7z"
            fill={c}
            stroke={stroke}
            strokeWidth="1.4"
          />
          <path d="M20.5 7v7h7" fill={light} opacity="0.7" />
          <path d="M11 18h11M11 22h11M11 26h7" stroke={light} strokeWidth="2.1" strokeLinecap="round" />
        </g>
      );

    case 'tools':
      return (
        <g>
          <path
            d="M23.5 7.5a6 6 0 0 0-7.5 7.5L8.2 22.8a2.5 2.5 0 0 0 3.5 3.5l7.8-7.8a6 6 0 0 0 7.5-7.5l-3.2 3.2-3.5-3.5 3.2-3.2z"
            fill={c}
            stroke={stroke}
            strokeWidth="1.4"
          />
          <circle cx="10.2" cy="24.5" r="1.3" fill={light} />
        </g>
      );

    case 'familyCare':
      return (
        <g>
          <path
            d="M18 29.5S7.5 22.5 7.5 14.8a6 6 0 0 1 10.5-3.8A6 6 0 0 1 28.5 14.8c0 7.7-10.5 14.7-10.5 14.7z"
            fill={c}
            stroke={stroke}
            strokeWidth="1.4"
          />
          <path d="M12.5 14a3.2 3.2 0 0 1 3-2.5" stroke={gloss} strokeWidth="2.1" strokeLinecap="round" />
        </g>
      );

    case 'grabBag':
      return (
        <g>
          <path d="M13.5 10.5V8a2.5 2.5 0 0 1 2.5-2.5h4A2.5 2.5 0 0 1 22.5 8v2.5" stroke={c} strokeWidth="2.4" strokeLinecap="round" />
          <rect x="8" y="10.5" width="20" height="20" rx="5.5" fill={c} stroke={stroke} strokeWidth="1.4" />
          <rect x="11.5" y="19.5" width="13" height="7.5" rx="2.5" fill={light} opacity="0.9" />
          <path d="M13 15h10" stroke={gloss} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
  }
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

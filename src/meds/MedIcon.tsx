import { useId } from 'react';
import type { MedIconId, MedPillDesign } from '../lib/meds';

/**
 * Custom pictorial SVG icon pack + interactive Pill & Capsule Designer renderer for Medications.
 * Renders either a custom `pillDesign` (shape, surface texture & 1–2 colours) or one of 16
 * immediately recognizable pharmaceutical SVG symbols.
 */
export function MedIcon({
  icon,
  color = '#0ea5e9',
  design,
  size = 28,
  className = '',
}: {
  icon: MedIconId;
  color?: string;
  design?: MedPillDesign;
  size?: number;
  className?: string;
}) {
  const clipId = useId();
  return (
    <svg className={`med-svg-icon ${className}`.trim()} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden>
      {design ? renderCustomPill(design, clipId) : renderMedShape(icon, color)}
    </svg>
  );
}

function renderCustomPill(design: MedPillDesign, clipId: string) {
  const c1 = design.color1;
  const c2 = design.color2 || '#38bdf8';
  const stroke = 'rgba(15, 23, 42, 0.34)';
  const scoreStroke = 'rgba(15, 23, 42, 0.32)';
  const gloss = 'rgba(255, 255, 255, 0.56)';
  const isSplit = design.texture === 'split' || design.shape === 'capsule';
  const isAngled = design.shape === 'capsule' || design.shape === 'oval';
  const groupTransform = design.shape === 'capsule' ? 'rotate(-36 18 18)' : design.shape === 'oval' ? 'rotate(-20 18 18)' : undefined;

  const shapeGeom = () => {
    switch (design.shape) {
      case 'round':
        return <circle cx="18" cy="18" r="12" />;
      case 'oval':
        return <rect x="4.5" y="10.8" width="27" height="14.4" rx="7.2" />;
      case 'capsule':
        return <rect x="4.5" y="10.8" width="27" height="14.4" rx="7.2" />;
      case 'diamond':
        return <rect x="8.8" y="8.8" width="18.4" height="18.4" rx="4.2" transform="rotate(45 18 18)" />;
      case 'triangle':
        return <path d="M18 5.2L30.2 26.8A2.8 2.8 0 0 1 27.8 31H8.2a2.8 2.8 0 0 1-2.4-4.2L18 5.2z" />;
    }
  };

  return (
    <g transform={groupTransform}>
      <defs>
        <clipPath id={clipId}>{shapeGeom()}</clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="36" height="36" fill={c1} />
        {isSplit && <rect x="18" y="0" width="18" height="36" fill={c2} />}
        <rect x="0" y="23" width="36" height="13" fill="rgba(15, 23, 42, 0.1)" />

        {design.texture === 'speckled' && (
          <g fill={c2} opacity="0.88">
            <circle cx="12.5" cy="14" r="1.4" />
            <circle cx="21.5" cy="13.5" r="1.2" />
            <circle cx="16.5" cy="18.5" r="1.5" />
            <circle cx="23.5" cy="20.5" r="1.3" />
            <circle cx="12" cy="22.5" r="1.2" />
            <circle cx="18.5" cy="24" r="1.1" />
          </g>
        )}

        {isSplit && <line x1="18" y1="3" x2="18" y2="33" stroke={scoreStroke} strokeWidth="1.4" />}

        {design.texture === 'scored' && (
          <line
            x1={isAngled ? '18' : '9.5'}
            y1={isAngled ? '9' : '26.5'}
            x2={isAngled ? '18' : '26.5'}
            y2={isAngled ? '27' : '9.5'}
            stroke={scoreStroke}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        )}
        {design.texture === 'cross' && (
          <g stroke={scoreStroke} strokeWidth="1.7" strokeLinecap="round">
            <line x1="18" y1="7" x2="18" y2="29" />
            <line x1="7" y1="18" x2="29" y2="18" />
          </g>
        )}

        {design.texture === 'ring' && (
          <g stroke={scoreStroke} strokeWidth="1.3" opacity="0.7" fill="none">
            {design.shape === 'round' && <circle cx="18" cy="18" r="8.6" />}
            {(design.shape === 'oval' || design.shape === 'capsule') && <rect x="7.8" y="13.4" width="20.4" height="9.2" rx="4.6" />}
            {design.shape === 'diamond' && <rect x="11.5" y="11.5" width="13" height="13" rx="2.6" transform="rotate(45 18 18)" />}
            {design.shape === 'triangle' && <path d="M18 10.5L26.2 26.8H9.8L18 10.5z" />}
          </g>
        )}

        {isAngled ? (
          <path d="M9.5 14.5h17" stroke={gloss} strokeWidth="2.2" strokeLinecap="round" />
        ) : (
          <path d="M11.5 12.2a8.4 8.4 0 0 1 8.5-3.2" stroke={gloss} strokeWidth="2.1" strokeLinecap="round" />
        )}
      </g>

      <g stroke={stroke} strokeWidth="1.5" fill="none">
        {shapeGeom()}
      </g>
    </g>
  );
}

function renderMedShape(icon: MedIconId, c: string) {
  const stroke = 'rgba(15, 23, 42, 0.28)';
  const gloss = 'rgba(255, 255, 255, 0.55)';
  const light = '#f8fafc';

  switch (icon) {
    case 'capsule':
      return (
        <g transform="rotate(-38 18 18)">
          <rect x="6" y="11" width="24" height="14" rx="7" fill={light} stroke={stroke} strokeWidth="1.4" />
          <path d="M18 11h5a7 7 0 0 1 0 14h-5V11z" fill={c} />
          <line x1="18" y1="11.5" x2="18" y2="24.5" stroke={stroke} strokeWidth="1.3" />
          <path d="M10.5 14.5h15" stroke={gloss} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case 'capsule-soft':
      return (
        <g transform="rotate(-24 18 18)">
          <ellipse cx="18" cy="18" rx="12" ry="7.8" fill={c} stroke={stroke} strokeWidth="1.4" />
          <ellipse cx="18" cy="18" rx="9.2" ry="5.2" fill="rgba(255,255,255,0.18)" />
          <path d="M11 14.4c3.5-2 9.5-2 13 0" stroke={gloss} strokeWidth="2.3" strokeLinecap="round" />
        </g>
      );

    case 'tablet-round':
      return (
        <g>
          <circle cx="18" cy="18" r="11.5" fill={c} stroke={stroke} strokeWidth="1.4" />
          <circle cx="18" cy="18" r="8.6" fill="rgba(255,255,255,0.22)" />
          <line x1="10.2" y1="25.8" x2="25.8" y2="10.2" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M11.5 12.2a8.2 8.2 0 0 1 8.5-3" stroke={gloss} strokeWidth="2" strokeLinecap="round" />
        </g>
      );

    case 'tablet-oval':
      return (
        <g transform="rotate(-20 18 18)">
          <rect x="5.5" y="11.5" width="25" height="13" rx="6.5" fill={c} stroke={stroke} strokeWidth="1.4" />
          <rect x="8.2" y="13.8" width="19.6" height="8.4" rx="4.2" fill="rgba(255,255,255,0.16)" />
          <line x1="18" y1="12.5" x2="18" y2="23.5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M10.5 15h6" stroke={gloss} strokeWidth="2" strokeLinecap="round" />
        </g>
      );

    case 'tablet-double':
      return (
        <g>
          <circle cx="13.5" cy="21" r="8" fill={light} stroke={stroke} strokeWidth="1.4" />
          <line x1="8.2" y1="21" x2="18.8" y2="21" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="22.5" cy="14.5" r="8" fill={c} stroke={stroke} strokeWidth="1.4" />
          <line x1="17.2" y1="14.5" x2="27.8" y2="14.5" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
          <path d="M18.2 10.6a5.5 5.5 0 0 1 6-1.4" stroke={gloss} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );

    case 'effervescent':
      return (
        <g>
          <path d="M9.5 10h17l-2 19a2.5 2.5 0 0 1-2.5 2h-8a2.5 2.5 0 0 1-2.5-2l-2-19z" fill={light} stroke={stroke} strokeWidth="1.4" />
          <path d="M10.8 18h14.4l-1.2 10.5a2 2 0 0 1-2 1.7h-8a2 2 0 0 1-2-1.7L10.8 18z" fill={c} opacity="0.85" />
          <ellipse cx="18" cy="26.5" rx="4.2" ry="1.8" fill={light} />
          <circle cx="15" cy="14" r="1.7" fill={c} />
          <circle cx="20.5" cy="12" r="2.2" fill={c} />
          <circle cx="17.5" cy="8" r="1.4" fill={c} opacity="0.7" />
        </g>
      );

    case 'drops':
      return (
        <g>
          <path
            d="M18 5.5C18 5.5 9.5 15.6 9.5 21.8a8.5 8.5 0 0 0 17 0C26.5 15.6 18 5.5 18 5.5z"
            fill={c}
            stroke={stroke}
            strokeWidth="1.4"
          />
          <path d="M13.8 21.5a4.4 4.4 0 0 0 3.2 4.3" stroke={gloss} strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="25.5" cy="10" r="2.3" fill={c} opacity="0.7" />
        </g>
      );

    case 'syrup':
      return (
        <g>
          <rect x="14.2" y="5.5" width="7.6" height="4.2" rx="1.6" fill={c} stroke={stroke} strokeWidth="1.3" />
          <path
            d="M14.8 9.8h6.4v3l3.3 3.2a3.2 3.2 0 0 1 1 2.3v9.2a2.8 2.8 0 0 1-2.8 2.8h-9.4a2.8 2.8 0 0 1-2.8-2.8v-9.2a3.2 3.2 0 0 1 1-2.3l3.3-3.2v-3z"
            fill={c}
            stroke={stroke}
            strokeWidth="1.4"
          />
          <rect x="12.5" y="17.5" width="11" height="8" rx="1.8" fill={light} />
          <path d="M18 19.3v4.4M15.8 21.5h4.4" stroke={c} strokeWidth="2" strokeLinecap="round" />
        </g>
      );

    case 'spray':
      return (
        <g>
          <path d="M15.5 7.5h5l1 5h-7l1-5z" fill={light} stroke={stroke} strokeWidth="1.3" />
          <rect x="11.5" y="12.5" width="13" height="17.5" rx="3.4" fill={c} stroke={stroke} strokeWidth="1.4" />
          <rect x="14" y="17.2" width="8" height="7" rx="1.6" fill={light} />
          <path d="M23 7.5l3.5-1.5M23.5 9.8h3.5M23 12l3 1.4" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );

    case 'inhaler':
      return (
        <g>
          <rect x="17" y="5.5" width="8.5" height="9" rx="2.5" fill={light} stroke={stroke} strokeWidth="1.4" />
          <path
            d="M16 12.5h10.5v11.5a5 5 0 0 1-5 5H9.5a2.5 2.5 0 0 1-2.5-2.5v-4.2a2.5 2.5 0 0 1 2.5-2.5H16v-7.3z"
            fill={c}
            stroke={stroke}
            strokeWidth="1.4"
          />
          <rect x="8.5" y="21.5" width="3.2" height="5.4" rx="1" fill={light} opacity="0.8" />
          <path d="M23.2 14.8v6" stroke={gloss} strokeWidth="2" strokeLinecap="round" />
        </g>
      );

    case 'ointment':
      return (
        <g transform="rotate(-35 18 18)">
          <rect x="5.5" y="14.8" width="4.8" height="6.4" rx="1.4" fill={light} stroke={stroke} strokeWidth="1.3" />
          <path d="M10.3 13.5l17.7-2.2a2 2 0 0 1 2.2 2v9.4a2 2 0 0 1-2.2 2l-17.7-2.2v-9z" fill={c} stroke={stroke} strokeWidth="1.4" />
          <rect x="26.8" y="11.5" width="3.2" height="13" rx="1" fill={light} opacity="0.85" />
          <path d="M13.5 16h10" stroke={gloss} strokeWidth="2.1" strokeLinecap="round" />
        </g>
      );

    case 'eyedrops':
      return (
        <g>
          <path d="M18 5.5l2.8 6h-5.6L18 5.5z" fill={light} stroke={stroke} strokeWidth="1.3" />
          <rect x="11.5" y="11.5" width="13" height="17.5" rx="4.5" fill={c} stroke={stroke} strokeWidth="1.4" />
          <path d="M13.5 20.5c1.5-2.2 3-3.2 4.5-3.2s3 1 4.5 3.2c-1.5 2.2-3 3.2-4.5 3.2s-3-1-4.5-3.2z" fill={light} />
          <circle cx="18" cy="20.5" r="1.7" fill={c} />
        </g>
      );

    case 'patch':
      return (
        <g transform="rotate(-38 18 18)">
          <rect x="5" y="11.5" width="26" height="13" rx="6.5" fill={c} stroke={stroke} strokeWidth="1.4" />
          <rect x="13" y="13.2" width="10" height="9.6" rx="2.2" fill={light} opacity="0.92" />
          <circle cx="9.2" cy="15.5" r="1" fill={gloss} />
          <circle cx="9.2" cy="20.5" r="1" fill={gloss} />
          <circle cx="26.8" cy="15.5" r="1" fill={gloss} />
          <circle cx="26.8" cy="20.5" r="1" fill={gloss} />
        </g>
      );

    case 'syringe':
      return (
        <g transform="rotate(-40 18 18)">
          <path d="M4.5 18h6" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <rect x="10.5" y="13.8" width="14.5" height="8.4" rx="2.2" fill={light} stroke={stroke} strokeWidth="1.4" />
          <rect x="12" y="15.2" width="8.5" height="5.6" rx="1.2" fill={c} />
          <path d="M25 18h5.5M30.5 14.5v7" stroke={c} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="14.5" y1="13.8" x2="14.5" y2="16.5" stroke={stroke} strokeWidth="1.2" />
          <line x1="18" y1="13.8" x2="18" y2="16.5" stroke={stroke} strokeWidth="1.2" />
          <line x1="21.5" y1="13.8" x2="21.5" y2="16.5" stroke={stroke} strokeWidth="1.2" />
        </g>
      );

    case 'sachet':
      return (
        <g>
          <rect x="8.5" y="7" width="19" height="22" rx="3.2" fill={c} stroke={stroke} strokeWidth="1.4" />
          <line x1="8.5" y1="11.5" x2="27.5" y2="11.5" stroke={gloss} strokeWidth="1.6" strokeDasharray="2.5 2.5" />
          <rect x="12" y="15" width="12" height="9.5" rx="2" fill={light} />
          <circle cx="15.5" cy="19.5" r="1.2" fill={c} />
          <circle cx="18.5" cy="21" r="1.2" fill={c} />
          <circle cx="20.8" cy="18.6" r="1.1" fill={c} />
        </g>
      );

    case 'herbal':
      return (
        <g>
          <path
            d="M27.5 8.5C17 8.5 9.5 14.2 9.5 24.5c0 1 .2 2 .5 3 1 .3 2 .5 3 .5 10.3 0 16-7.5 16-18 0-.6-.5-1.5-1.5-1.5z"
            fill={c}
            stroke={stroke}
            strokeWidth="1.4"
          />
          <path d="M9.5 27.5C14 21 19 16.5 25.5 11.5" stroke={gloss} strokeWidth="2.1" strokeLinecap="round" />
          <path d="M16.5 20.5h4.8M18.8 17.5v-3.5" stroke={gloss} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
  }
}

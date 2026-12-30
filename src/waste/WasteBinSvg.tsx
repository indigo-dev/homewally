import type { MouseEventHandler } from 'react';
import type { WasteBinEmblem, WasteBinKind } from '../lib/waste';

/** What can stir in a bin: only the lid, two eyes, or (rarely) a tentacle. */
export type WasteLife = 'lid' | 'eyes' | 'tentacle';

/** Crisp, colour-customisable wheelie-bin SVG illustration supporting full-colour, coloured-lid, and two-tone designs. */
export function WasteBinSvg({
  color,
  bodyColor,
  kind,
  emblem = 'auto',
  size = 48,
  putOut = false,
  life,
  className = '',
  onClick,
  onRolled,
}: {
  /** Primary / lid colour. */
  color: string;
  /** Optional separate body colour (e.g. black body with yellow or blue lid). Defaults to `color`. */
  bodyColor?: string;
  kind: WasteBinKind;
  emblem?: WasteBinEmblem;
  size?: number;
  putOut?: boolean;
  life?: WasteLife | 'open';
  className?: string;
  onClick?: MouseEventHandler<SVGSVGElement>;
  /** the way to the kerb (`is-rolling`) is over */
  onRolled?: () => void;
}) {
  const body = bodyColor || color;
  const twoTone = body.toLowerCase() !== color.toLowerCase();
  const shownEmblem: WasteBinKind | null = emblem === 'none' ? null : emblem === 'auto' ? kind : emblem;

  return (
    <svg
      className={`waste-bin-svg ${putOut ? 'is-out' : ''} ${life ? `life-${life}` : ''} ${className}`}
      onClick={onClick}
      onAnimationEnd={onRolled && ((e) => e.animationName === 'waste-roll' && onRolled())}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      {/* Subtle ground shadow */}
      <ellipse cx="32" cy="59.5" rx="18" ry="2.6" fill="currentColor" opacity="0.14" />

      {/* Wheels */}
      <circle cx="20" cy="55" r="4.5" fill="#1e293b" />
      <circle cx="20" cy="55" r="1.8" fill="#94a3b8" />
      <circle cx="44" cy="55" r="4.5" fill="#1e293b" />
      <circle cx="44" cy="55" r="1.8" fill="#94a3b8" />

      {/* Inside, hidden behind the closed lid and the front of the bin */}
      <path d="M17 20.5C17 15.8 47 15.8 47 20.5z" fill="#0f172a" />
      {life === 'eyes' && (
        <g className="waste-eyes">
          {/* a dark head, so that the eyes stand out on light and dark cards */}
          <path d="M25 28c0-10 3.5-16.4 10.2-16.4S45.5 18 45.5 28z" fill="#334155" />
          <circle cx="31" cy="16" r="3.4" fill="#ffffff" />
          <circle cx="39.5" cy="16" r="3.4" fill="#ffffff" />
          <g className="waste-pupils" fill="#0f172a">
            <circle cx="31" cy="16.4" r="1.6" />
            <circle cx="39.5" cy="16.4" r="1.6" />
          </g>
        </g>
      )}
      {life === 'tentacle' && (
        <g className="waste-tentacle" strokeLinecap="round">
          <path d="M37 40C36 26 42 20 39 12c-1.6-4.4 3.4-7.6 6-4.4" stroke="#7c3aed" strokeWidth="4.6" />
          <path d="M39.6 24.5v.01M40.6 19.5v.01M40.4 14.6v.01M40.4 10v.01" stroke="#ddd6fe" strokeWidth="1.7" />
        </g>
      )}

      {/* Bin body */}
      <path d="M16 20h32l-3.2 33.2a3 3 0 0 1-3 2.8H22.2a3 3 0 0 1-3-2.8L16 20z" fill={body} />
      {/* Soft side shading + gloss */}
      <path d="M16 20h10l-1.8 36h-2a3 3 0 0 1-3-2.8L16 20z" fill="#ffffff" opacity="0.16" />
      <path d="M40 20h8l-3.2 33.2a3 3 0 0 1-3 2.8H39L40 20z" fill="#000000" opacity="0.18" />
      {/* Subtle rim shadow under lid */}
      <rect x="16" y="20.5" width="32" height="2.4" fill="#000000" opacity={twoTone ? '0.26' : '0.14'} />

      {/* Lid + handle */}
      <g className="waste-bin-lid">
        <path d="M13 18.5a2.5 2.5 0 0 1 2.5-2.5h33a2.5 2.5 0 0 1 2.5 2.5V21H13v-2.5z" fill={color} />
        <path d="M13 18.5a2.5 2.5 0 0 1 2.5-2.5h33a2.5 2.5 0 0 1 2.5 2.5V21H13v-2.5z" fill="#000000" opacity={twoTone ? '0.06' : '0.18'} />
        <path d="M14.5 17.5h35" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" opacity="0.34" />
        <path d="M24 16v-2.2A2.8 2.8 0 0 1 26.8 11h10.4A2.8 2.8 0 0 1 40 13.8V16" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
      </g>

      {/* Kind / custom emblem on body */}
      {shownEmblem && (
        <g stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.92">
          {shownEmblem === 'paper' && (
            <>
              <path d="M26 30h9l4 4v12H26z" />
              <path d="M35 30v4h4M29 38h6M29 42h4" />
            </>
          )}
          {shownEmblem === 'plastic' && (
            <>
              <path d="M32 29l4 7h-8l4-7z" />
              <path d="M25 43l3-5M39 43l-3-5M28 45h8" />
            </>
          )}
          {shownEmblem === 'bio' && (
            <>
              <path d="M25 44c0-9 6-14 14-14 0 8-5 14-14 14z" />
              <path d="M25 44l7-7" />
            </>
          )}
          {shownEmblem === 'glass' && (
            <>
              <path d="M30 28h4v4l3 4v9a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2v-9l3-4v-4z" />
              <path d="M29 38h6" />
            </>
          )}
          {shownEmblem === 'garden' && (
            <>
              <path d="M32 46V32" />
              <path d="M32 39c-5 0-7-3-7-7 4 0 7 2 7 7z" />
              <path d="M32 36c5 0 7-3 7-7-4 0-7 2-7 7z" />
            </>
          )}
          {shownEmblem === 'bulky' && (
            <>
              <rect x="24" y="34" width="16" height="8" rx="1.8" />
              <path d="M26 34v-3a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3M26 42v3M38 42v3" />
            </>
          )}
          {shownEmblem === 'hazardous' && (
            <>
              <path d="M32 29l9 16H23l9-16z" />
              <path d="M32 35v4M32 42.2h.01" />
            </>
          )}
          {shownEmblem === 'residual' && (
            <>
              <path d="M26 31v13M32 31v13M38 31v13" />
            </>
          )}
        </g>
      )}

      {/* Put-out checkmark badge */}
      {putOut && (
        <g className="waste-out-badge">
          <circle cx="51" cy="14" r="10.5" fill="#16a34a" stroke="#ffffff" strokeWidth="2.4" />
          <path d="M46.5 14.2l3 3 6-6.2" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

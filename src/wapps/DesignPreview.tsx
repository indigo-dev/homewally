import type { CSSProperties } from 'react';
import { DESIGN_PREVIEW_PALETTES, type DesignPreviewPalette } from './designs';
import type { UiStyle } from '../types';

function paletteVars(p: DesignPreviewPalette, accentOverride?: string): CSSProperties {
  const accent = accentOverride || p.accent;
  const accentBg = p.accentGrad && !accentOverride ? p.accentGrad : accent;
  return {
    '--dp-bg': p.bg,
    '--dp-surface': p.surface,
    '--dp-surface2': p.surface2,
    '--dp-rail': p.rail,
    '--dp-line': p.line,
    '--dp-text': p.text,
    '--dp-muted': p.muted,
    '--dp-accent': accent,
    '--dp-accent-bg': accentBg,
    '--dp-accent-text': p.accentText,
    '--dp-radius': p.radius,
    '--dp-pill': p.pillRadius,
    ...(p.font ? { '--dp-font': p.font } : {}),
  } as CSSProperties;
}

export function DesignPreview({ styleId, mode, accentOverride }: { styleId: UiStyle; mode: 'light' | 'dark'; accentOverride?: string }) {
  const palette = DESIGN_PREVIEW_PALETTES[styleId][mode];
  return (
    <div className={`dp-scene ${palette.glass ? 'is-glass' : ''}`} style={paletteVars(palette, accentOverride)} aria-hidden>
      <div className="dp-rail">
        <span className="dp-rail-dot is-on" />
        <span className="dp-rail-dot" />
        <span className="dp-rail-dot" />
        <span className="dp-rail-dot" />
      </div>
      <div className="dp-main">
        <div className="dp-head">
          <span className="dp-title-bar" />
          <span className="dp-cta" />
        </div>
        <div className="dp-grid">
          <div className="dp-card dp-card-clock">
            <span className="dp-clock">09:42</span>
            <span className="dp-day" />
            <span className="dp-sub" />
          </div>
          <div className="dp-card dp-card-list">
            <span className="dp-row">
              <i className="dp-av dp-av-1" />
              <b className="dp-line-a" />
            </span>
            <span className="dp-row">
              <i className="dp-av dp-av-2" />
              <b className="dp-line-b" />
            </span>
            <span className="dp-meter">
              <i />
            </span>
          </div>
          <div className="dp-card dp-card-wide">
            <span className="dp-chip is-on" />
            <span className="dp-chip" />
            <span className="dp-chip" />
          </div>
        </div>
      </div>
    </div>
  );
}

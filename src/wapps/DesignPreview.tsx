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

function MiniCanvas({ palette, accentOverride, compact }: { palette: DesignPreviewPalette; accentOverride?: string; compact?: boolean }) {
  return (
    <div
      className={`dp-scene ${compact ? 'is-compact' : 'is-detail'} ${palette.glass ? 'is-glass' : ''}`}
      style={paletteVars(palette, accentOverride)}
      aria-hidden
    >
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

export function DesignPreview({
  styleId,
  variant,
  mode = 'light',
  accentOverride,
}: {
  styleId: UiStyle;
  variant: 'card' | 'detail';
  mode?: 'light' | 'dark';
  accentOverride?: string;
}) {
  const pair = DESIGN_PREVIEW_PALETTES[styleId];
  if (variant === 'card') {
    return (
      <div className="dp-split" aria-hidden>
        <div className="dp-half dp-half-light">
          <MiniCanvas palette={pair.light} accentOverride={accentOverride} compact />
        </div>
        <div className="dp-half dp-half-dark">
          <MiniCanvas palette={pair.dark} accentOverride={accentOverride} compact />
        </div>
      </div>
    );
  }
  return <MiniCanvas palette={mode === 'dark' ? pair.dark : pair.light} accentOverride={accentOverride} />;
}

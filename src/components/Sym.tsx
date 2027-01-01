import { createElement } from 'react';
import { resolveSymbol, type SymbolSet } from '../lib/symbols';
import { useSymbolChoice } from '../lib/symbolChoice';
import { absoluteUrl } from '../lib/absoluteUrl';

/** An emoji drawn in the chosen symbol set. The size follows the font size (1em box). */
export function Sym({
  emoji,
  fallback,
  set,
  className = '',
  spoken = false,
}: {
  emoji: string;
  fallback?: string;
  set?: SymbolSet;
  className?: string;
  /** Part of a text or the only content of a button: screen readers name it as they name the character. */
  spoken?: boolean;
}) {
  const chosen = useSymbolChoice();
  const r = resolveSymbol(set ?? chosen, emoji, fallback);
  // createElement: the app's own JSX runtime would hand the character straight back to this component
  return r.mode === 'native'
    ? createElement('span', { className: `sym sym-native ${className}`, 'aria-hidden': !spoken }, r.text)
    : createElement('img', {
        className: `sym sym-image ${className}`,
        src: absoluteUrl(r.src),
        // also what stands there when a picture was never loaded and the device is offline
        alt: emoji,
        'aria-hidden': !spoken,
        draggable: false,
        loading: 'lazy',
      });
}

/** Two symbols in one picture: the thing itself, and small at the corner what it is about. */
export function SymPair({ main, badge, size, className = '' }: { main: string; badge?: string; size?: number; className?: string }) {
  return (
    <span className={`sym-pair ${className}`} style={size ? { fontSize: size } : undefined} aria-hidden>
      <Sym emoji={main} />
      {badge && <Sym emoji={badge} className="sym-badge" />}
    </span>
  );
}

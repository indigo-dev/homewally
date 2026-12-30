import type { CSSProperties } from 'react';
import type { SourceIcon as Icon } from '../modules/dataSources';

/** Symbol that came with the data of another Wapp. The box is 1em; one-colour symbols take the text colour. */
export function SourceIcon({ icon, className = '' }: { icon: Icon; className?: string }) {
  const cls = `src-icon ${icon.padded ? 'src-icon-padded' : ''} ${className}`;
  if (icon.mask)
    return <span className={`${cls} src-icon-mask`} style={{ '--src-icon': `url("${icon.src}")` } as CSSProperties} aria-hidden />;
  return <img className={cls} src={icon.src} alt="" draggable={false} />;
}

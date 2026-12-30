import type { CSSProperties } from 'react';
import type { Member } from '../types';

const tint = (c: string, pct = 16) => `color-mix(in srgb, ${c} ${pct}%, var(--surface))`;

/** Paper in the colours of the people a note is for. */
export function noteStyle(members: Member[]): CSSProperties {
  const colors = members.map((m) => m.color);
  if (colors.length === 0) colors.push('var(--accent)');
  return {
    background: colors.length === 1 ? tint(colors[0]) : `linear-gradient(135deg, ${colors.map((c) => tint(c)).join(', ')})`,
    ['--note-c' as string]: colors[0],
    ['--note-strip' as string]: colors.length === 1 ? colors[0] : `linear-gradient(90deg, ${colors.join(', ')})`,
  };
}

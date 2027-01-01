import { isValidElement, type ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { Sym } from '../components/Sym';
import { withSymbols } from './symbolText';

const kids = (type: unknown, props: object) => (withSymbols(type, props) as { children: unknown }).children;
const isSym = (n: unknown) => isValidElement(n) && (n as ReactElement).type === Sym;

describe('withSymbols', () => {
  it('draws a lone emoji and leaves plain text untouched', () => {
    expect(isSym(kids('span', { children: '🎂' }))).toBe(true);
    const props = { children: 'Oma' };
    expect(withSymbols('span', props)).toBe(props);
  });
  it('keeps mixed text together as one piece', () => {
    const el = kids('button', { children: '🎂 Oma' }) as ReactElement<{ children: unknown[] }>;
    expect(el.type).toBe('hw-t');
    expect(isSym(el.props.children[0])).toBe(true);
    expect(el.props.children[1]).toBe(' Oma');
  });
  it('joins text runs and keeps the position of siblings', () => {
    const b = { type: 'b' };
    const out = kids('p', { children: ['🎂', ' ', 7, b] }) as unknown[];
    expect(out).toHaveLength(4);
    expect(out.slice(1, 3)).toEqual([null, null]);
    expect(out[3]).toBe(b);
  });
  it('stays out of components, plain-text elements and faces', () => {
    const props = { children: '🎂' };
    expect(withSymbols(() => null, props)).toBe(props);
    expect(withSymbols('option', props)).toBe(props);
    const face = { children: '👨', 'data-device-emoji': true };
    expect(withSymbols('span', face)).toBe(face);
  });
});

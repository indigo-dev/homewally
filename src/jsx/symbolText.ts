import { createElement, type ReactNode } from 'react';
import { Sym } from '../components/Sym';
import { splitSymbols } from '../lib/symbols';

/** Elements that only take plain text, plus SVG text. */
const PLAIN = new Set(['option', 'title', 'textarea', 'style', 'script', 'text', 'tspan', 'hw-t']);

const isText = (c: unknown): c is string | number => typeof c === 'string' || typeof c === 'number';

function drawn(text: string): ReactNode {
  const parts = splitSymbols(text);
  if (!parts) return text;
  const nodes = parts.map((p, i) => (p.symbol ? createElement(Sym, { key: i, emoji: p.text, spoken: true }) : p.text));
  // Keeps one run of text one flex item, as it was before. An own element name: rules for `span` must not hit it.
  return nodes.length === 1 ? nodes[0] : createElement('hw-t', null, ...nodes);
}

/**
 * Draws emoji inside the text of a host element with the chosen symbol set, so they look the same on every device.
 * `data-device-emoji` on the element keeps the characters (faces of people).
 */
export function withSymbols<P>(type: unknown, props: P): P {
  if (typeof type !== 'string' || PLAIN.has(type)) return props;
  const { children } = props as { children?: unknown };
  if (children == null || 'data-device-emoji' in (props as object)) return props;
  if (typeof children === 'string') {
    const next = drawn(children);
    return next === children ? props : { ...props, children: next };
  }
  if (!Array.isArray(children) || !children.some((c) => typeof c === 'string' && splitSymbols(c))) return props;
  const out: unknown[] = [];
  let run = '';
  let merged = 0;
  // Joined pieces leave their places empty: siblings keep their position, so React does not remount them.
  const flush = () => {
    if (merged) out.push(drawn(run), ...Array<null>(merged - 1).fill(null));
    run = '';
    merged = 0;
  };
  for (const c of children) {
    if (isText(c)) {
      run += c;
      merged++;
    } else {
      flush();
      out.push(c);
    }
  }
  flush();
  return { ...props, children: out };
}

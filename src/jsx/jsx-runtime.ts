import * as runtime from 'react/jsx-runtime';
import { withSymbols } from './symbolText';

/** React's own runtime plus one step: emoji in text are drawn with the chosen symbol set (see symbolText.ts). */
export type { JSX } from 'react';
export const Fragment = runtime.Fragment;
export const jsx: typeof runtime.jsx = (type, props, key) => {
  const next = withSymbols(type, props);
  return runtime.jsx(type, next, key);
};
export const jsxs: typeof runtime.jsxs = (type, props, key) => runtime.jsxs(type, withSymbols(type, props), key);

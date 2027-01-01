import * as runtime from 'react/jsx-dev-runtime';
import { withSymbols } from './symbolText';

export type { JSX } from 'react';
export const Fragment = runtime.Fragment;
export const jsxDEV: typeof runtime.jsxDEV = (type, props, key, isStatic, source, self) =>
  runtime.jsxDEV(type, withSymbols(type, props), key, isStatic, source, self);

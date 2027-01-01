import manifest from './symbol-manifest.json';
import { t } from '../i18n';

/**
 * Symbol sets for everything that stands for a thing (shopping, recipes, reminders, chores, ...). One choice for the
 * whole app, see DESIGN_SYSTEM.md DS-23. The files live in public/symbols/<set>/ and are fetched by
 * scripts/fetch-symbols.mjs – nothing is loaded from the internet.
 */
export type SymbolSet = 'openmoji' | 'noto-3d' | 'fluent-3d' | 'noto' | 'fluent-flat' | 'twemoji';

export interface SymbolSetInfo {
  id: SymbolSet;
  /** name and note in the active language */
  label: string;
  ext: 'svg' | 'webp';
  note: string;
}

const SETS: Omit<SymbolSetInfo, 'label' | 'note'>[] = [
  { id: 'openmoji', ext: 'svg' },
  { id: 'noto-3d', ext: 'webp' },
  { id: 'fluent-3d', ext: 'webp' },
  { id: 'noto', ext: 'svg' },
  { id: 'fluent-flat', ext: 'svg' },
  { id: 'twemoji', ext: 'svg' },
];

export const SYMBOL_SETS: SymbolSetInfo[] = SETS.map((s) => ({
  ...s,
  get label() {
    return t(`symbolSets.${s.id}.label`);
  },
  get note() {
    return t(`symbolSets.${s.id}.note`);
  },
}));

export const DEFAULT_SYMBOL_SET: SymbolSet = 'openmoji';

const available = new Map<string, Set<string>>(
  Object.entries(manifest as Record<string, string[]>).map(([set, keys]) => [set, new Set(keys)]),
);
const infoById = new Map(SYMBOL_SETS.map((s) => [s.id, s]));

export function isSymbolSet(v: unknown): v is SymbolSet {
  return typeof v === 'string' && infoById.has(v as SymbolSet);
}

/** code points without FE0F, lower-case hex, joined by '-' (same as the fetch script) */
export function emojiKey(e: string): string {
  return [...e]
    .map((c) => c.codePointAt(0)!)
    .filter((cp) => cp !== 0xfe0f)
    .map((cp) => cp.toString(16))
    .join('-');
}

export type Resolved = { mode: 'native'; text: string } | { mode: 'image'; src: string };

/** Picks the file for an emoji in a set; falls back to `fallback` (e.g. the department), then to the device emoji. */
export function resolveSymbol(set: SymbolSet, emoji: string, fallback?: string): Resolved {
  const info = infoById.get(set);
  for (const e of fallback ? [emoji, fallback] : [emoji]) {
    const key = emojiKey(e);
    if (info && available.get(set)?.has(key)) return { mode: 'image', src: `symbols/${set}/${key}.${info.ext}` };
  }
  // a few pictures are missing in single sets; better another set than a different look on every device
  const key = emojiKey(emoji);
  if (available.get(DEFAULT_SYMBOL_SET)?.has(key)) return { mode: 'image', src: `symbols/${DEFAULT_SYMBOL_SET}/${key}.svg` };
  return { mode: 'native', text: emoji };
}

const MAYBE = /[\u2300-\u2bff\ud83c-\ud83e]/;
/** Every symbol the app has files for; longer sequences first. A joined or skin-toned emoji is never cut apart. */
const KNOWN = new RegExp(
  `(?<!\\u200d)(?:${[...new Set(Object.values(manifest as Record<string, string[]>).flat())]
    .sort((a, b) => b.length - a.length)
    .map((key) =>
      key
        .split('-')
        .map((cp) => `\\u{${cp}}\\ufe0f?`)
        .join(''),
    )
    .join('|')})(?![\\u200d\\ufe0e\\u{1f3fb}-\\u{1f3ff}])`,
  'gu',
);

/** Splits text into words and symbols; null if there is no known symbol in it. */
export function splitSymbols(text: string): { text: string; symbol: boolean }[] | null {
  if (!MAYBE.test(text)) return null;
  const parts: { text: string; symbol: boolean }[] = [];
  let at = 0;
  for (const m of text.matchAll(KNOWN)) {
    if (m.index > at) parts.push({ text: text.slice(at, m.index), symbol: false });
    parts.push({ text: m[0], symbol: true });
    at = m.index + m[0].length;
  }
  if (!parts.length) return null;
  if (at < text.length) parts.push({ text: text.slice(at), symbol: false });
  return parts;
}

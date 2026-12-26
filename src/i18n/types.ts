import type { de } from './de';

/** Plural forms of one text; the categories a language needs (Intl.PluralRules), `zero` = exactly 0. */
export interface Plural {
  zero?: string;
  one?: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
}

type Widen<T> = T extends string ? string : T extends { other: string } ? Plural : { [K in keyof T]: Widen<T[K]> };

/** Shape every language file must have (all keys of de.ts, plain strings or plural objects). */
export type Messages = Widen<typeof de>;

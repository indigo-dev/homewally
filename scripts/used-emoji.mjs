// Collects every emoji the app shows as a symbol: all string and JSX text in src/.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Faces of people belong to the person and keep the look of the device; games draw their own pieces. */
const SKIP = /(?:\.test\.tsx?|avatarPacks\.tsx|[\\/]lib[\\/]config\.ts|[\\/]games[\\/].*)$/;
/** Signs on controls, not things. */
const SIGNS = new Set(['©', 'ℹ', '↗', '↘', '▶', '⏸', '➕', '➖', '✔', '✖']);

/** emoji -> file key: code points without FE0F, lower-case hex, joined by '-' */
export function emojiKey(e) {
  return [...e]
    .map((c) => c.codePointAt(0))
    .filter((cp) => cp !== 0xfe0f)
    .map((cp) => cp.toString(16))
    .join('-');
}

export function usedEmoji(root = '.') {
  const found = new Map();
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, e.name);
      if (e.isDirectory()) walk(path);
      else if (/\.tsx?$/.test(path) && !SKIP.test(path)) {
        for (const [m] of readFileSync(path, 'utf8').matchAll(/\p{RGI_Emoji}|\p{Extended_Pictographic}/gv)) {
          const plain = m.replaceAll('\ufe0f', '');
          if (!SIGNS.has(plain)) found.set(emojiKey(m), plain);
        }
      }
    }
  };
  walk(join(root, 'src'));
  return [...found.values()];
}

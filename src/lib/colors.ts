import type { UiStyle } from '../types';

/**
 * Colour palettes. There is no palette setting: every UI style draws with its own palette.
 * Stored colours (people, subjects, shopping departments) stay unchanged in the config; `painter()` maps
 * them to the palette of the style when they are drawn. Colours from the base palette keep their slot
 * (Papa stays "the first colour"). Other colours (subjects, departments) keep their own shade – snapping them
 * to twelve slots made different subjects look the same – and are only greyed in the muted palette.
 */

/** base palette – the vivid colours people pick from */
export const PALETTE = [
  '#3b82f6',
  '#e8613c',
  '#22a06b',
  '#a855f7',
  '#eab308',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#6366f1',
  '#84cc16',
  '#ef4444',
  '#64748b',
];

/** "Edel": muted, slightly greyed tones in the spirit of fashion colour cards */
const MUTED = [
  '#4f6d9a', // Dusty Blue
  '#c4705a', // Terrakotta
  '#5f8a6e', // Salbei
  '#8b74a6', // Lavendel
  '#c9a24a', // Ocker
  '#c27a8e', // Altrosa
  '#4f8f8a', // Petrol
  '#d08a52', // Bernstein
  '#6c70a8', // Immergrün
  '#93a35e', // Moos
  '#a9545c', // Marsala
  '#7b8590', // Schiefer
];

/** HomeWally: the spectrum of the logo bars, completed to twelve slots in the same spirit */
const WALLY = [
  '#0ea5e9', // sky
  '#f43f5e', // rose
  '#10b981', // emerald
  '#8b5cf6', // violet
  '#f59e0b', // amber
  '#ec4899', // pink
  '#14b8a6', // teal
  '#fb923c', // orange
  '#6366f1', // indigo
  '#84cc16', // lime
  '#e11d48', // red
  '#64748b', // slate
];

export type ColorPalette = 'vivid' | 'muted' | 'wally';

/** the palette a UI style draws with */
export function stylePalette(style: UiStyle): ColorPalette {
  if (style === 'wally') return 'wally';
  if (style === 'minimal' || style === 'minimum') return 'muted';
  return 'vivid';
}

/* ---------------------------------------------------------------- colour maths */

type Hsl = [h: number, s: number, l: number];

function hexToHsl(hex: string): Hsl | null {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(hex.trim());
  if (!m) return null;
  let v = m[1];
  if (v.length === 3) v = v.replace(/./g, (c) => c + c);
  const r = parseInt(v.slice(0, 2), 16) / 255;
  const g = parseInt(v.slice(2, 4), 16) / 255;
  const b = parseInt(v.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return [h, s * 100, l * 100];
}

function hslToHex([h, s, l]: Hsl): string {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const x = (v: number) =>
    Math.round(v * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${x(f(0))}${x(f(8))}${x(f(4))}`;
}

/* ---------------------------------------------------------------- schemes and painting */

/** A palette resolved to its twelve colours. Objects are cached, so equal settings give the same scheme. */
export interface ColorScheme {
  palette: ColorPalette;
  colors: string[];
}

/** Maps a stored colour to a scheme; undefined stays undefined. */
export interface Paint {
  (color: string): string;
  (color: string | undefined): string | undefined;
  /**
   * For colours that are not picked from the palette (subjects): never snaps to a palette slot, so two
   * shades stay two shades – only the muted palette greys them.
   */
  shade(color: string): string;
}

/** the twelve colours of a palette */
export function paletteColors(palette: ColorPalette): string[] {
  return palette === 'muted' ? MUTED : palette === 'wally' ? WALLY : PALETTE;
}

const schemes = new Map<ColorPalette, ColorScheme>();

export function colorScheme(palette: ColorPalette): ColorScheme {
  let s = schemes.get(palette);
  if (!s) {
    s = { palette, colors: paletteColors(palette) };
    schemes.set(palette, s);
  }
  return s;
}

function mapColor(scheme: ColorScheme, color: string, slots: boolean): string {
  if (scheme.palette === 'vivid') return color;
  const slot = slots ? PALETTE.indexOf(color.toLowerCase()) : -1;
  if (slot >= 0) return scheme.colors[slot];
  // HomeWally's spectrum is in the same family as the subject colours: they keep their shade
  if (scheme.palette === 'wally') return color;
  const hsl = hexToHsl(color);
  if (!hsl) return color;
  // muted: greyed, calmer and with medium lightness – every colour stays apart from the others
  return hslToHex([hsl[0], Math.min(hsl[1] * 0.55, 48), 40 + (hsl[2] - 40) * 0.45]);
}

const painters = new WeakMap<ColorScheme, Paint>();

/**
 * The paint function of a scheme (cached per scheme). Stored colours (people, subjects, shopping
 * departments) stay unchanged in the config and are only mapped when they are drawn.
 */
export function painter(scheme: ColorScheme): Paint {
  let p = painters.get(scheme);
  if (!p) {
    const cache = new Map<string, string>();
    const cached = (color: string, slots: boolean) => {
      const key = (slots ? 's' : 'h') + color.toLowerCase();
      let out = cache.get(key);
      if (out === undefined) {
        out = mapColor(scheme, color, slots);
        cache.set(key, out);
      }
      return out;
    };
    p = ((color: string | undefined) => (color ? cached(color, true) : color)) as Paint;
    p.shade = (color: string) => cached(color, false);
    painters.set(scheme, p);
  }
  return p;
}

/** Default yellower-lime accent for the Robot UI style (clean contrast on pure white & obsidian black). */
export const DEFAULT_ROBOT_ACCENT = '#c2f000';

/** Curated robotics accent presets (default lime first, rich yellow always included). */
export const ROBOT_ACCENTS = [
  '#c2f000', // Lime (yellower)
  '#f5c400', // Rich Yellow
  '#22d3ee', // Cyan
  '#3b82f6', // Electric Blue
  '#10b981', // Bio Emerald
  '#ec4899', // Laser Magenta
] as const;

/** Default coral-red accent for the Concept UI style. */
export const DEFAULT_CONCEPT_ACCENT = '#ef5a43';

/** Curated architectural Concept accent presets (default coral red first, rich yellow always included). */
export const CONCEPT_ACCENTS = [
  '#ef5a43', // Architectural Coral Red
  '#f5c400', // Rich Yellow
  '#2563eb', // Blueprint Blue
  '#0d9488', // Studio Teal
  '#8b5cf6', // Graphite Violet
  '#c2f000', // Lime
] as const;

/** Default Nothing-inspired signal red accent for the Minimum UI style. */
export const DEFAULT_MINIMUM_ACCENT = '#d71921';

/** Curated Minimum accent presets (Nothing Red default, TimeTiles & hardware signal colours). */
export const MINIMUM_ACCENTS = [
  '#d71921', // Nothing Red
  '#ff4d00', // Signal Orange
  '#f5c400', // Matrix Yellow
  '#00c2ff', // Tile Cyan
  '#10b981', // LED Green
  '#52525b', // Monochrome Slate
] as const;

/** Normalizes 3- or 6-digit hex colour input to lowercase `#rrggbb`, returning null when invalid. */
export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const full = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (full) return `#${full[1].toLowerCase()}`;
  const short = /^#([0-9a-f]{3})$/i.exec(trimmed);
  if (!short) return null;
  const [r, g, b] = short[1].toLowerCase();
  return `#${r}${r}${g}${g}${b}${b}`;
}

/** WCAG 2.1 relative luminance (0 = black, 1 = white) for a valid hex colour. */
export function relativeLuminance(hex: string): number {
  const norm = normalizeHexColor(hex) ?? DEFAULT_ROBOT_ACCENT;
  const lin = [1, 3, 5].map((i) => {
    const c = parseInt(norm.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

/** WCAG 2.1 contrast ratio (1..21) between two hex colours. */
export function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/** Picks crisp dark ink or pure white for text drawn on a solid hex fill (WCAG relative luminance). */
export function contrastInk(hex: string) {
  const white = contrastRatio('#ffffff', hex);
  const dark = contrastRatio('#091100', hex);
  if (dark >= 4.5 && dark >= white) return '#091100';
  return white >= 4.5 ? '#ffffff' : '#000000';
}

const DARK_SEG_INK = '#0f172a' as const;
const LIGHT_SEG_INK = '#ffffff' as const;
// Cover Minimum's light secondary surface and Flow's dark sheet with a 5% white overlay.
const LIGHT_SURFACE_REF = '#e9e9ec' as const;
const DARK_SURFACE_REF = '#252731' as const;
const MIN_SEG_CONTRAST = 4.5;
const DARK_INK_LUMINANCE_THRESHOLD = 0.38;

/**
 * Resolves a WCAG AA (>= 4.5:1) readable foreground accent colour for text and icons
 * drawn directly on `--surface` / `--surface-2`, preserving the exact hue of `hex`.
 * Bright accents (e.g. Robot Lime `#c2f000`, Yellow `#f5c400`, Cyan `#22d3ee`) stay
 * vivid on dark surfaces and deepen gracefully on light surfaces.
 */
export function accentInk(hex: string, darkMode: boolean): string {
  const norm = normalizeHexColor(hex);
  if (!norm) return hex;
  const refBg = darkMode ? DARK_SURFACE_REF : LIGHT_SURFACE_REF;
  if (contrastRatio(norm, refBg) >= MIN_SEG_CONTRAST) return norm;
  const hsl = hexToHsl(norm);
  if (!hsl) return norm;
  const [h, s, l] = hsl;
  const step = darkMode ? 2 : -2;
  let curL = l;
  let candidate = norm;
  for (let i = 0; i < 45; i++) {
    curL = Math.max(8, Math.min(92, curL + step));
    candidate = hslToHex([h, s, curL]);
    if (contrastRatio(candidate, refBg) >= MIN_SEG_CONTRAST) return candidate;
  }
  return candidate;
}

/**
 * Resolves a solid person-segment fill + high-contrast text ink (WCAG AA >= 4.5:1)
 * for the integrated person bar without mutating the stored user colour.
 *
 * Uses perceptual luminance (matching `contrastInk`): genuinely light fills (yellow,
 * lime, bright pastels) pair with dark ink, whereas saturated mid-to-dark colours
 * (pink, sky/royal blue, green, orange, purple, red) pair with pure white text and
 * gently deepen lightness if needed to guarantee WCAG AA >= 4.5:1.
 */
export function personSegmentColors(hex: string, _darkMode = false): { bg: string; fg: '#0f172a' | '#ffffff' } {
  const norm = normalizeHexColor(hex);
  if (!norm) return { bg: hex, fg: LIGHT_SEG_INK };

  const preferDarkText = relativeLuminance(norm) > DARK_INK_LUMINANCE_THRESHOLD;
  const fg = preferDarkText ? DARK_SEG_INK : LIGHT_SEG_INK;
  if (contrastRatio(fg, norm) >= MIN_SEG_CONTRAST) {
    return { bg: norm, fg };
  }

  // Gently nudge HSL lightness (keeping the exact hue) until WCAG AA >= 4.5:1 is met.
  const hsl = hexToHsl(norm);
  if (!hsl) return { bg: norm, fg };
  const [h, s, l] = hsl;
  const step = preferDarkText ? 2 : -2;
  let curL = l;
  let candidate = norm;
  for (let i = 0; i < 25; i++) {
    curL = Math.max(8, Math.min(92, curL + step));
    candidate = hslToHex([h, s, curL]);
    if (contrastRatio(fg, candidate) >= MIN_SEG_CONTRAST) return { bg: candidate, fg };
  }
  return { bg: candidate, fg };
}

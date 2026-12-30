import { describe, expect, it } from 'vitest';
import {
  accentInk,
  colorScheme,
  CONCEPT_ACCENTS,
  contrastInk,
  contrastRatio,
  DEFAULT_CONCEPT_ACCENT,
  DEFAULT_MINIMUM_ACCENT,
  DEFAULT_ROBOT_ACCENT,
  MINIMUM_ACCENTS,
  normalizeHexColor,
  painter,
  PALETTE,
  paletteColors,
  personSegmentColors,
  relativeLuminance,
  ROBOT_ACCENTS,
  stylePalette,
} from './colors';

describe('stylePalette', () => {
  it('gives every style its own colours', () => {
    expect(stylePalette('wally')).toBe('wally');
    expect(stylePalette('minimal')).toBe('muted');
    expect(stylePalette('classic')).toBe('vivid');
    expect(stylePalette('robot')).toBe('vivid');
    expect(stylePalette('minimum')).toBe('muted');
    for (const p of ['vivid', 'muted', 'wally'] as const) expect(paletteColors(p)).toHaveLength(PALETTE.length);
  });
});

describe('robot accent helpers', () => {
  it('normalizes 3- and 6-digit hex colours and rejects invalid ones', () => {
    expect(normalizeHexColor('#a3e635')).toBe('#a3e635');
    expect(normalizeHexColor(' #0F8 ')).toBe('#00ff88');
    expect(normalizeHexColor('lime')).toBeNull();
    expect(normalizeHexColor(123)).toBeNull();
  });

  it('picks high-contrast ink for bright lime, yellow and deep red/blue accents', () => {
    expect(contrastInk(DEFAULT_ROBOT_ACCENT)).toBe('#091100');
    expect(contrastInk('#f5c400')).toBe('#091100');
    expect(contrastInk('#22d3ee')).toBe('#091100');
    expect(contrastInk(DEFAULT_CONCEPT_ACCENT)).toBe('#091100');
    expect(contrastInk(DEFAULT_MINIMUM_ACCENT)).toBe('#ffffff');
    expect(contrastInk('#2563eb')).toBe('#ffffff');
    expect(contrastInk('#000000')).toBe('#ffffff');
  });

  it('includes a rich yellow swatch in Robot, Concept and Minimum preset palettes', () => {
    expect(ROBOT_ACCENTS).toContain('#f5c400');
    expect(CONCEPT_ACCENTS).toContain('#f5c400');
    expect(MINIMUM_ACCENTS).toContain('#f5c400');
    expect(ROBOT_ACCENTS[0]).toBe(DEFAULT_ROBOT_ACCENT);
    expect(CONCEPT_ACCENTS[0]).toBe(DEFAULT_CONCEPT_ACCENT);
    expect(MINIMUM_ACCENTS[0]).toBe(DEFAULT_MINIMUM_ACCENT);
  });
});

describe('painter', () => {
  it('leaves colours unchanged in the vivid palette', () => {
    const paint = painter(colorScheme('vivid'));
    expect(paint('#3b82f6')).toBe('#3b82f6');
    expect(paint('#123456')).toBe('#123456');
  });

  it('keeps the slot of base palette colours', () => {
    const paint = painter(colorScheme('wally'));
    PALETTE.forEach((c, i) => expect(paint(c)).toBe(paletteColors('wally')[i]));
  });

  it('keeps other colours (subjects) apart instead of snapping them to twelve slots', () => {
    const paint = painter(colorScheme('wally'));
    expect(paint('#1e90ff')).toBe('#1e90ff');
    // German, Spanish and History used to become the same orange/red
    for (const p of ['vivid', 'muted', 'wally'] as const) {
      const pt = painter(colorScheme(p));
      const out = ['#ef4444', '#f97316', '#b45309', '#92400e', '#a16207', '#c084fc', '#a855f7'].map((c) => pt(c));
      expect(new Set(out).size).toBe(out.length);
    }
  });

  it('greys out colours in the muted palette', () => {
    const paint = painter(colorScheme('muted'));
    expect(paint('#ff0000')).not.toBe('#ff0000');
    expect(paint(undefined)).toBeUndefined();
  });

  it('caches schemes and painters', () => {
    expect(colorScheme('wally')).toBe(colorScheme('wally'));
    expect(painter(colorScheme('muted'))).toBe(painter(colorScheme('muted')));
  });
});

describe('personSegmentColors (DESIGN_SYSTEM §6)', () => {
  it('computes WCAG relative luminance and contrast ratio accurately', () => {
    expect(relativeLuminance('#000000')).toBeCloseTo(0, 4);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 4);
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
  });

  it('guarantees >= 4.5:1 WCAG AA contrast for every palette colour in light and dark modes', () => {
    for (const p of ['vivid', 'muted', 'wally'] as const) {
      for (const hex of paletteColors(p)) {
        for (const darkMode of [false, true]) {
          const { bg, fg } = personSegmentColors(hex, darkMode);
          expect(contrastRatio(fg, bg), `${p} ${hex} (dark=${darkMode}) -> ${bg}/${fg}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('uses crisp white text on saturated pink & blue fills and dark ink on bright yellow & lime fills', () => {
    for (const saturated of ['#ec4899', '#0ea5e9', '#3b82f6', '#f43f5e', '#10b981', '#a855f7']) {
      for (const darkMode of [false, true]) {
        const res = personSegmentColors(saturated, darkMode);
        expect(res.fg, `${saturated} (dark=${darkMode})`).toBe('#ffffff');
        expect(contrastRatio(res.fg, res.bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
    for (const bright of ['#eab308', '#f59e0b', '#84cc16', '#f5c400', '#c2f000']) {
      for (const darkMode of [false, true]) {
        const res = personSegmentColors(bright, darkMode);
        expect(res.fg, `${bright} (dark=${darkMode})`).toBe('#0f172a');
        expect(contrastRatio(res.fg, res.bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe('accentInk (readable foreground accent on light & dark surfaces)', () => {
  it('guarantees >= 4.5:1 WCAG AA contrast for every preset & palette colour in light and dark modes', () => {
    const allColours = [...ROBOT_ACCENTS, ...CONCEPT_ACCENTS, ...MINIMUM_ACCENTS, ...PALETTE, '#ffffff', '#000000'];
    for (const hex of allColours) {
      const lightInk = accentInk(hex, false);
      expect(contrastRatio(lightInk, '#ffffff'), `light on white ${hex} -> ${lightInk}`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(lightInk, '#edf0f5'), `light on surface-2 ${hex} -> ${lightInk}`).toBeGreaterThanOrEqual(4.5);

      expect(contrastRatio(lightInk, '#e9e9ec')).toBeGreaterThanOrEqual(4.5);
      const darkInk = accentInk(hex, true);
      expect(contrastRatio(darkInk, '#191c25')).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(darkInk, '#252731')).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(darkInk, '#0c0e12'), `dark on surface ${hex} -> ${darkInk}`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(darkInk, '#151921'), `dark on surface-2 ${hex} -> ${darkInk}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('deepens Robot Lime/Yellow/Cyan on light surfaces while keeping them vivid in dark mode', () => {
    for (const bright of [DEFAULT_ROBOT_ACCENT, '#f5c400', '#22d3ee']) {
      expect(accentInk(bright, false)).not.toBe(bright);
      expect(accentInk(bright, true)).toBe(bright);
    }
  });
});

it('keeps foreground ink readable for every preset and arbitrary RGB fills, including midtones', () => {
  const colors = [...ROBOT_ACCENTS, ...CONCEPT_ACCENTS, ...MINIMUM_ACCENTS, '#777777', '#747474', '#797979'];
  for (let i = 0; i < 4096; i++)
    colors.push(
      '#' +
        i
          .toString(16)
          .padStart(3, '0')
          .replace(/./g, (x) => x + x),
    );
  for (const hex of colors) expect(contrastRatio(contrastInk(hex), hex), hex).toBeGreaterThanOrEqual(4.5);
});

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function listModuleCssFiles(srcDir) {
  const out = [];
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = join(srcDir, entry.name);
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      if (file.isFile() && file.name.endsWith('.css')) {
        out.push(join('src', entry.name, file.name));
      }
    }
  }
  return out.sort();
}

describe('responsive CSS guardrails (AGENTS.md §7)', () => {
  it('wraps every module stylesheet in @layer modules and guards wide minmax() tracks against narrow phone overflow', () => {
    const files = listModuleCssFiles(join(process.cwd(), 'src'));
    expect(files.length).toBeGreaterThan(15);

    const violations = [];
    // Matches `minmax(280px, 1fr)` (and larger) without `min(100%, ...)` inside auto-fill/auto-fit grids
    const unguardedWideTrack = /repeat\(\s*auto-(?:fill|fit)\s*,\s*minmax\(\s*(\d+)px\s*,/g;

    for (const relPath of files) {
      const content = readFileSync(join(process.cwd(), relPath), 'utf8');
      if (!/@layer\s+(?:app|modules)\b/.test(content)) {
        violations.push(`${relPath}: missing @layer app/modules wrapper`);
      }
      for (const match of content.matchAll(unguardedWideTrack)) {
        const px = Number(match[1]);
        if (px >= 280) {
          violations.push(`${relPath}: unguarded "${match[0]}" (use minmax(min(100%, ${px}px), 1fr) for narrow screens)`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('defines shared modal footer and mobile field-row collapse rules in src/styles.css', () => {
    const stylesRaw = readFileSync(join(process.cwd(), 'src', 'styles.css'), 'utf8');
    expect(stylesRaw).toContain('.event-editor-foot');
    expect(stylesRaw).toMatch(/@media\s*\(max-width:\s*520px\)[\s\S]*\.field-row/);
  });
});

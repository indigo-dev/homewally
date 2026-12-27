import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogModules } from '../src/wapps/builtInCatalog';

const SYSTEM_PERSONAS = ['store', 'settings'];
const REQUIRED_HEADINGS = [
  '## 1. Thema & Versprechen',
  '## 2. Anwender & Haushaltstypen',
  '## 3. Typische Alltagssituationen',
  '## 4. Kern-Erwartungen',
  '## 5. Ausdrückliche Nicht-Erwartungen',
  '## 6. Vertrauen, Rollen & Diskretion',
  '## 7. Prüfszenarien',
];

describe('HomeWally functional Personas contract (specs/personas.md)', () => {
  const root = process.cwd();
  const personasDir = join(root, 'specs', 'personas');
  const expectedIds = [...new Set([...catalogModules, ...SYSTEM_PERSONAS])].sort();

  it('anchors Personas in AGENTS.md and specs/personas.md', () => {
    expect(existsSync(join(root, 'specs', 'personas.md'))).toBe(true);
    const agentsMd = readFileSync(join(root, 'AGENTS.md'), 'utf8');
    expect(agentsMd).toContain('specs/personas.md');
  });

  it('has a persona file for every built-in Wapp plus store and settings (no missing or orphan files)', () => {
    expect(existsSync(personasDir)).toBe(true);
    const actualIds = readdirSync(personasDir)
      .filter((name) => name.endsWith('.md'))
      .map((name) => name.slice(0, -'.md'.length))
      .sort();
    expect(actualIds).toEqual(expectedIds);
  });

  it('enforces all 7 required sections and the tablet/smartphone perspective in every persona', () => {
    const violations = [];
    for (const id of expectedIds) {
      const filePath = join(personasDir, `${id}.md`);
      if (!existsSync(filePath)) {
        violations.push(`${id}: missing file`);
        continue;
      }
      const content = readFileSync(filePath, 'utf8');

      if (!content.startsWith('# Persona · ')) {
        violations.push(`${id}: missing "# Persona · <Titel>" title`);
      }
      if (content.includes('<!--')) {
        violations.push(`${id}: contains leftover HTML template comment`);
      }

      let lastIndex = -1;
      const positions = [];
      for (const heading of REQUIRED_HEADINGS) {
        const idx = content.indexOf(heading);
        if (idx === -1) {
          violations.push(`${id}: missing heading "${heading}"`);
        } else if (idx < lastIndex) {
          violations.push(`${id}: heading "${heading}" out of order`);
        } else {
          lastIndex = idx;
          positions.push({ heading, idx });
        }
      }

      for (let i = 0; i < positions.length; i++) {
        const start = positions[i].idx + positions[i].heading.length;
        const end = i + 1 < positions.length ? positions[i + 1].idx : content.length;
        const body = content.slice(start, end).trim();
        if (body.length < 40) {
          violations.push(`${id}: section "${positions[i].heading}" is too short or empty`);
        }
      }

      const sec3Idx = content.indexOf('## 3. Typische Alltagssituationen');
      const sec4Idx = content.indexOf('## 4. Kern-Erwartungen');
      if (sec3Idx !== -1 && sec4Idx !== -1 && sec4Idx > sec3Idx) {
        const sec3 = content.slice(sec3Idx, sec4Idx);
        if (!sec3.includes('Geräteperspektive') || !sec3.includes('Wand-Tablet') || !sec3.includes('Smartphone')) {
          violations.push(`${id}: section 3 must include Geräteperspektive for Wand-Tablet and Smartphone`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});

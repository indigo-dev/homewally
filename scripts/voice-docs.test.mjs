import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { liveTools } from '../src/voice/liveTools';

describe('VOICE_COMMANDS.md completeness', () => {
  it('documents every voice command intent defined in ACTION_ARGUMENTS', () => {
    const doc = readFileSync(join(process.cwd(), 'VOICE_COMMANDS.md'), 'utf8');
    const intents = liveTools.map((t) => t.name);
    expect(intents.length).toBeGreaterThan(0);
    for (const intent of intents) {
      expect(doc, `Missing intent "${intent}" in VOICE_COMMANDS.md`).toContain(`\`${intent}`);
    }
  });
});

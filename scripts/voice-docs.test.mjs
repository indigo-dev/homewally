import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMMAND_SCHEMA } from '../src/voice/command';

describe('VOICE_COMMANDS.md completeness', () => {
  it('documents every voice command intent defined in COMMAND_SCHEMA', () => {
    const doc = readFileSync(join(process.cwd(), 'VOICE_COMMANDS.md'), 'utf8');
    const intents = Object.keys(COMMAND_SCHEMA.properties).filter((k) => k !== 'transcript' && k !== 'reply');
    expect(intents.length).toBeGreaterThan(0);
    for (const intent of intents) {
      expect(doc, `Missing intent "${intent}" in VOICE_COMMANDS.md`).toContain(`\`${intent}`);
    }
  });
});

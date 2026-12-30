import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (...parts) => readFileSync(join(process.cwd(), ...parts), 'utf8');

describe('android wake word', () => {
  const fetchScript = read('scripts', 'fetch-wakeword.mjs');
  const engine = read('android/app/src/main/java/io/github/indigodev/homewally/WakeWordEngine.java');

  it('downloads exactly the model that the engine loads, pinned by checksum', () => {
    const model = /const MODEL_NAME = '([^']+)'/.exec(fetchScript)?.[1];
    expect(model).toBeTruthy();
    expect(engine).toContain(`MODEL_NAME = "${model}"`);
    expect(engine).toContain('MODEL_ASSETS = "wakeword"');
    expect(fetchScript).toMatch(/MODEL_SHA256 = '[0-9a-f]{64}'/);
  });

  it('uses a valid closed grammar that contains the wake phrase and an escape for other speech', () => {
    const literal = /GRAMMAR = ("(?:[^"\\]|\\.)*")/.exec(engine)?.[1];
    const grammar = JSON.parse(JSON.parse(literal));
    const phrase = /PHRASE = "([^"]+)"/.exec(engine)?.[1];
    expect(grammar).toContain(phrase);
    expect(grammar).toContain('[unk]');
  });
});

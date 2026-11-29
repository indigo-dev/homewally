import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('android kws keywords.txt', () => {
  it('stays valid for sherpa-onnx EncodeBase (no spaces inside @name, all BPE tokens exist)', () => {
    const dir = join(process.cwd(), 'android', 'app', 'src', 'main', 'assets', 'kws');
    const raw = readFileSync(join(dir, 'keywords.txt'));
    expect(raw[0]).not.toBe(0xef); // no UTF-8 BOM

    const tokensPath = join(dir, 'tokens.txt');
    const vocab = existsSync(tokensPath)
      ? new Set(
          readFileSync(tokensPath, 'utf8')
            .split(/\r?\n/)
            .map((l) => l.trim().split(/\s+/)[0])
            .filter(Boolean),
        )
      : null;

    const lines = raw
      .toString('utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    expect(lines.length).toBeGreaterThan(0);

    for (const line of lines) {
      // sherpa-onnx splits every line on whitespace; any word after `@Label` is parsed as a BPE token!
      const parts = line.split(/\s+/);
      const tokens = parts.filter((p) => !p.startsWith('@') && !p.startsWith(':') && !p.startsWith('#'));
      expect(tokens.length).toBeGreaterThan(0);
      for (const tok of tokens) {
        expect(tok).toBe(tok.toUpperCase());
        if (vocab) expect(vocab.has(tok), `Unknown KWS token "${tok}" in line "${line}"`).toBe(true);
      }
    }
  });
});

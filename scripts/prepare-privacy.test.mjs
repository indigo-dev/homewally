import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

it('stages only the bilingual policy and icon and refuses unexpected content', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'homewally-privacy-'));
  const run = () => spawnSync(process.execPath, [resolve('scripts/prepare-privacy.mjs')], { cwd });
  try {
    for (const name of ['privacy.html', 'icon.svg']) cpSync(join('public', name), join(cwd, 'public', name));
    const target = join(cwd, 'hosting/privacy');
    expect(run().status).toBe(0);
    expect(readdirSync(target).sort()).toEqual(['icon.svg', 'index.html']);
    expect(readFileSync(join(target, 'index.html'), 'utf8')).toBe(readFileSync('public/privacy.html', 'utf8'));
    writeFileSync(join(target, 'bundle.js'), 'unexpected');
    expect(run().status).not.toBe(0);
  } finally {
    rmSync(cwd, { force: true, recursive: true });
  }
});

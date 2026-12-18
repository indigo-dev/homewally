import { mkdtemp, readFile, writeFile, rm, copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inventory, template, prepare } from '../backends/firebase/template.mjs';
import { expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { preview, scenarios, project, region } from '../backends/firebase/setup-plan.mjs';

const plan = (state) => preview(state, project, region);
it('plans only missing steps, checking access before first pairing', () => {
  const keys = ['web', 'auth', 'database', 'rules', 'indexes', 'access', 'admin'];
  const state = { ...scenarios.empty };
  for (const [i, key] of keys.entries()) {
    expect(plan(state)).toEqual({ reason: null, actions: keys.slice(i) });
    state[key] = scenarios.ready[key];
    if (key === 'database') expect(state).toEqual(scenarios.resume);
  }
  state.data = 'family';
  expect(plan(state)).toEqual({ reason: null, actions: [] });
  expect(plan(state)).toEqual(plan(scenarios.ready));
});
it.each(['foreign', 'rules', 'location', 'permissions', 'incompatible', 'unsafe'])('blocks %s without partial actions', (name) => {
  expect(plan(scenarios[name])).toEqual({ reason: expect.any(String), actions: [] });
});
it('fails closed on missing, inconsistent, unknown or unsafe inventory', () => {
  for (const key of Object.keys(scenarios.ready)) {
    const state = { ...scenarios.ready };
    delete state[key];
    expect(plan(state).reason).toBeTruthy();
    expect(plan({ ...scenarios.ready, [key]: 'invalid' })).toEqual({ reason: expect.any(String), actions: [] });
  }
  for (const patch of [
    { web: null },
    { access: null },
    { admin: null },
    { extra: true },
    { tools: false },
    { signedIn: false },
    { owner: false },
    { plan: 'blaze' },
  ]) {
    expect(plan({ ...scenarios.ready, ...patch }).reason).toBeTruthy();
  }
  expect(plan({ ...scenarios.empty, data: 'foreign' }).reason).toBe('data');
});
const run = (...args) => spawnSync(process.execPath, ['backends/firebase/setup.mjs', ...args], { encoding: 'utf8', timeout: 5000 });
const args = ['--project', project, '--region', region];
it('prints a bilingual simulation and supports resuming and repeated setup', () => {
  const empty = run(...args);
  expect(empty.status).toBe(0);
  expect(empty.stdout).toContain('7. Erst nach');
  const resume = run(...args, '--scenario', 'resume', '--lang', 'en');
  expect(resume.status).toBe(0);
  expect(resume.stdout).toContain('1. Install reviewed');
  expect(resume.stdout).not.toContain('Register the');
  const ready = run(...args, '--scenario', 'ready');
  expect(ready.status).toBe(0);
  expect(ready.stdout).toContain('Keine Änderungen vorgesehen');
});
it('blocks missing confirmation, wrong target, failed access and unsupported flags', () => {
  for (const input of [
    [],
    ['--project', project],
    ['--project', 'private-input', '--region', region],
    ['--project', project, '--region', 'other'],
    [...args, '--scenario', 'unsafe'],
  ]) {
    const result = run(...input);
    expect(result.status).toBe(2);
    expect(result.stdout).not.toContain('1. ');
    expect(result.stderr).toContain('gesperrt');
    expect(result.stdout + result.stderr).not.toContain('private-input');
  }
  for (const input of [['--apply'], ['--scenario', 'constructor'], ['--project', project], ['--lang', 'xx']]) {
    expect(run(...args, ...input).status).toBe(1);
  }
});

it('pins the local template including the emulator config and exact index inventory', async () => {
  const { spec, contents } = await template();
  expect(spec).toMatchObject({ project, region, version: 1, schema: 1, minProtocol: 1, epoch: 1, auth: { providers: ['anonymous'] } });
  expect(JSON.parse(contents[2])).toEqual({ indexes: [], fieldOverrides: [] });
  expect(JSON.parse(contents[3]).firestore).toEqual({ rules: 'firestore.rules', indexes: 'firestore.indexes.json' });
  expect(JSON.parse(contents[3])).not.toHaveProperty('hosting');
});
it('inspects actual prefixes without touching existing files, including CRLF checkouts', async ({ onTestFinished }) => {
  const dir = await mkdtemp(join(tmpdir(), 'homewally-inventory-'));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const { contents } = await template();
  const { missing } = await inventory(dir);
  expect(missing).toHaveLength(4);
  for (const [index, name] of missing.entries()) {
    expect((await inventory(dir)).missing).toEqual(missing.slice(index));
    await writeFile(join(dir, name), contents[index].replaceAll('\n', '\r\n'));
  }
  expect((await prepare(dir)).missing).toEqual([]);
  for (const [i, name] of missing.entries()) {
    const file = join(dir, name);
    await writeFile(file, 'foreign');
    await expect(prepare(dir)).rejects.toThrow();
    expect(await readFile(file, 'utf8')).toBe('foreign');
    await writeFile(file, contents[i]);
  }
  await writeFile(join(dir, 'unknown.json'), '{}');
  await expect(prepare(dir)).rejects.toThrow('unknown');
});
it('rejects gaps, non-files and a changed template before publishing any output', async ({ onTestFinished }) => {
  const dir = await mkdtemp(join(tmpdir(), 'homewally-drift-'));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const { missing } = await inventory(dir);
  await copyFile(join('backends/firebase', missing[1]), join(dir, missing[1]));
  await expect(prepare(dir)).rejects.toThrow('unknown');
  await mkdir(join(dir, missing[0]));
  await expect(inventory(dir)).rejects.toThrow('unknown');
  await rm(join(dir, missing[0]), { recursive: true });
  for (const name of missing) await copyFile(join('backends/firebase', name), join(dir, name));
  await writeFile(join(dir, missing[1]), 'unsafe');
  await expect(template(dir)).rejects.toThrow('rules');
  await writeFile(join(dir, missing[0]), '{}');
  await expect(template(dir)).rejects.toThrow('version');
});
it('only accepts explicit local targets and keeps the existing scenario interface separate', () => {
  expect(run(...args, '--local', 'plan', '--lang', 'en').stdout).toContain('Verified files');
  expect(run('--local', 'prepare').status).toBe(2);
  expect(run('--local', 'check', '--project', 'real-project', '--region', region).status).toBe(2);
  expect(run('--local', 'prepare', '--project', project, '--region', 'other').status).toBe(2);
  expect(run(...args, '--local', 'prepare', '--scenario', 'empty').status).toBe(1);
  expect(run(...args, '--local', 'deploy').status).toBe(1);
});

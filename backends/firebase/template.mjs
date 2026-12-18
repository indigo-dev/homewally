import { createHash, randomUUID } from 'node:crypto';
import { link, lstat, mkdir, open, readdir, readFile, unlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { project, region, version } from './setup-plan.mjs';

export const output = join(import.meta.dirname, '.family-local');
export const fingerprint = '5feebd4df87651222808f8264d533173a610d2e5cf60e7eff72c8c40d509b5f4';
const files = ['template.v1.json', 'firestore.rules', 'firestore.indexes.json', 'firebase.json'];
const digest = (text) => createHash('sha256').update(text).digest('hex');
const failure = (key) => {
  throw Error(key);
};
async function textAt(path) {
  const stat = await lstat(path);
  if (!stat.isFile() || stat.size > 262144) failure('unknown');
  return (await readFile(path, 'utf8')).replaceAll('\r\n', '\n');
}

// Pin the manifest separately so replacing rules and their recorded hash cannot silently change v1.
export async function template(source = import.meta.dirname) {
  const contents = await Promise.all(files.map((name) => textAt(join(source, name))));
  if (digest(contents[0]) !== fingerprint) failure('version');
  const spec = JSON.parse(contents[0]);
  if (spec.project !== project || spec.region !== region || spec.version !== version) failure('version');
  for (const [index, name] of files.entries()) {
    if (index && digest(contents[index]) !== spec.sha256[name]) failure(['version', 'rules', 'indexes', 'unknown'][index]);
  }
  return { spec, contents };
}

export async function inventory(directory = output) {
  const { contents } = await template();
  let names = [];
  try {
    const stat = await lstat(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) failure('unknown');
    names = await readdir(directory);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const installed = files.slice(0, names.length);
  if (names.some((name) => !installed.includes(name))) failure('unknown');
  for (const [i, name] of installed.entries()) {
    if ((await textAt(join(directory, name))) !== contents[i]) failure(['version', 'rules', 'indexes', 'unknown'][i]);
  }
  return { installed, missing: files.slice(installed.length) };
}

// Only publish complete files. An existing destination always wins, even after a concurrent preflight.
async function install(directory, name, contents) {
  const temp = join(dirname(directory), '.family-stage-' + randomUUID());
  const handle = await open(temp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(contents);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await link(temp, join(directory, name));
  } finally {
    await unlink(temp);
  }
}

export async function prepare(directory = output, afterStep = () => {}) {
  const plan = await inventory(directory);
  if (!plan.missing.length) return plan;
  try {
    await mkdir(directory, { mode: 0o700 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  for (const name of plan.missing) {
    const { contents } = await template();
    const current = await inventory(directory);
    if (current.missing[0] !== name) failure('unknown');
    await install(directory, name, contents[files.indexOf(name)]);
    await afterStep(name);
  }
  return inventory(directory);
}

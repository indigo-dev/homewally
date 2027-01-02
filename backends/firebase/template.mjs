import { createHash, randomUUID } from 'node:crypto';
import { link, lstat, mkdir, open, readdir, readFile, unlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { project, region, version } from './setup-plan.mjs';

export const output = join(import.meta.dirname, '.family-local');
export const fingerprint = '3f61b7bf21a57977c050d6c2b081420e67eb1d7d3a558448ddada386d4caab42';
export const currentRulesVersion = 'v1.10';
export const denyAllRules =
  "rules_version = '2';\nservice cloud.firestore {\n  match /databases/{database}/documents {\n    match /{document=**} {\n      allow read, write: if false;\n    }\n  }\n}\n";
export const knownPreviousRules = Object.freeze({
  '640aa10deca51c6fde94d2b5c80d0c7e40552b92a3f41c5cd8ad5c9c6fe82c9c': 'v1.0',
  '8b73041ad43fc8077e4972dd51303a80ab633e7e544a48b815a4897c6a6d8f69': 'v1.1',
  '891bf2816e7db043986ec395a9f1c1e45e67adff325b61f7fd34f560889bb3aa': 'v1.2',
  '00c2c87f179423f07f8f7c13730c95d83f7843d7d91a330240fbabd954d12f32': 'v1.3',
  c7cf87c817de01048845dd99da8edfc6598012e6884cec56074136146922998d: 'v1.4',
  '2acd333a4347582c6a7a66e456b0895dd1f46813f53c3ef04b59bba4febadb44': 'v1.5',
  '69b46d9a2cdb30765c935f11fed92e01635cafc2cda1a8783f4096cd1625398a': 'v1.6',
  '6e311a4e9a8c71e87f74f412e71f5ed1efef22f2ba0d26118538bc9ca9fc185e': 'v1.7',
  '9d7aabfee7be1cf02a9f681475e7abb3d5668c0a3884d5a562218b9fe9a89dc5': 'v1.8',
  cec910010fd74d0d4bd843c1d03c41a866cf916c239ff93dffcca773627b8e1d: 'v1.9',
});
const files = ['template.v1.json', 'firestore.rules', 'firestore.indexes.json', 'firebase.json'];
const digest = (text) => createHash('sha256').update(text).digest('hex');
export function classifyRules(content, currentRules) {
  if (typeof content !== 'string') return { state: 'unknown', hash: null };
  const normalized = content.replaceAll('\r\n', '\n');
  const hash = digest(normalized);
  if (normalized === currentRules) return { state: 'current', hash, version: currentRulesVersion };
  if (Object.hasOwn(knownPreviousRules, hash)) return { state: 'upgradeable', hash, version: knownPreviousRules[hash] };
  if (normalized === denyAllRules || normalized.trim() === denyAllRules.trim()) return { state: 'locked', hash, version: 'locked' };
  return { state: 'unknown', hash };
}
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

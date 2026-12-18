// Synthetic inventory only. No Firebase SDK, credentials or deployment operations.
export const project = 'demo-homewally-pilot';
export const region = 'europe-west3';
export const version = 1;

// Only a contiguous prefix of these steps is a known, resumable state.
const steps = [
  ['web', 'homewally'],
  ['auth', 'anonymous'],
  ['database', region],
  ['rules', version],
  ['indexes', version],
  ['access', 'passed'],
  ['admin', 'paired'],
];
const empty = {
  project,
  tools: true,
  signedIn: true,
  owner: true,
  plan: 'spark',
  dedicated: true,
  version,
  data: 'empty',
  web: null,
  auth: null,
  database: null,
  rules: null,
  indexes: null,
  access: null,
  admin: null,
};

function state(count) {
  return { ...empty, ...Object.fromEntries(steps.slice(0, count)), data: count === steps.length ? 'family' : 'empty' };
}

export const scenarios = {
  empty: state(0),
  resume: state(3),
  ready: state(steps.length),
  foreign: { ...state(0), dedicated: false, data: 'foreign', web: 'other' },
  rules: { ...state(3), rules: 'unknown' },
  location: { ...state(3), database: 'other' },
  permissions: { ...state(0), owner: false },
  incompatible: { ...state(4), version: 2 },
  unsafe: { ...state(5), access: 'failed' },
};

export function preview(snapshot, target, location) {
  const block = (reason) => ({ reason, actions: [] });
  if (target !== project || snapshot?.project !== target) return block('project');
  if (location !== region) return block('region');
  if (!Object.keys(empty).every((key) => Object.hasOwn(snapshot, key)) || Object.keys(snapshot).length !== Object.keys(empty).length)
    return block('unknown');
  for (const key of ['tools', 'signedIn', 'owner', 'plan', 'dedicated', 'version']) {
    if (snapshot[key] !== empty[key]) return block(key);
  }
  let completed = 0;
  for (const [key, value] of steps) {
    if (snapshot[key] === null) continue;
    if (snapshot[key] !== value) return block(key);
    if (steps[completed][0] !== key) return block('unknown');
    completed++;
  }
  if (snapshot.data !== state(completed).data) return block('data');
  return { reason: null, actions: steps.slice(completed).map(([key]) => key) };
}

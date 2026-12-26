import { ACTION_ARGUMENTS } from './command';
import { toStandardJsonSchema } from './transport';
const string = { type: 'string' };
const strings = { type: 'array', items: string };
function tool(name: string, description: string, properties: Record<string, unknown> = {}, required = Object.keys(properties)) {
  return { name, description, parameters: { type: 'object', properties, required } };
}
export const liveTools = [
  ...Object.entries(ACTION_ARGUMENTS).map(([name, value]) =>
    tool(name, 'Execute the HomeWally ' + name + ' action.', { value: toStandardJsonSchema(value) }),
  ),
  tool('recipes', 'Search family recipes by name. Return matching IDs.', { query: string }),
  tool(
    'draftMeal',
    'Create or replace the entire pending meal draft. Carry forward requested changes. Ask for confirmation before committing.',
    {
      recipeId: string,
      date: string,
      slot: { type: 'string', enum: ['breakfast', 'lunch', 'dinner'] },
      shopping: { type: 'boolean' },
      exclude: strings,
    },
  ),
  tool('commitMeal', 'After explicit confirmation, commit the revision returned by draftMeal.', { revision: { type: 'integer' } }),
  tool('undo', 'Undo the most recent change.'),
  tool(
    'snoozeReminder',
    'Snooze the one visible reminder banner for 15 minutes. Only on explicit request. Does not reschedule events or deadlines.',
  ),
  tool('endConversation', 'End the conversation when the user says goodbye.'),
];
export function oncePerCall(run: (name: string, args: Record<string, unknown>) => unknown) {
  const calls = new Map<string, Promise<unknown>>();
  let queue: Promise<unknown> = Promise.resolve();
  return (id: string, name: string, args: Record<string, unknown>) => {
    if (!id) return Promise.resolve({ error: 'Missing call ID' });
    let pending = calls.get(id);
    if (!pending) {
      pending = queue.then(() => run(name, args)).catch(() => ({ error: 'Action failed' }));
      calls.set(id, pending);
      queue = pending;
    }
    return pending;
  };
}

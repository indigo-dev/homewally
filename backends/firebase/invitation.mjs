export function webConfig({ projectId, appId, apiKey }) {
  if (
    typeof projectId !== 'string' ||
    !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) ||
    projectId.startsWith('demo-') ||
    typeof appId !== 'string' ||
    !/^1:[1-9][0-9]{0,19}:web:[a-f0-9]{12,64}$/.test(appId) ||
    typeof apiKey !== 'string' ||
    !/^AIza[A-Za-z0-9_-]{35}$/.test(apiKey)
  )
    throw Error('Invalid Web configuration');
  return { projectId, appId, apiKey };
}
export function encodeInvitation(config, id) {
  if (typeof id !== 'string' || !/^[0-9a-f]{48}$/.test(id)) throw Error('Invalid invite');
  return JSON.stringify({ v: 2, kind: 'homewally-family', ...webConfig(config), id });
}
export function decodeInvitation(text, expected) {
  if (typeof text !== 'string' || text.length > 400) throw Error('Invalid invitation');
  const data = JSON.parse(text);
  if (text !== encodeInvitation(data, data.id) || (expected && text !== encodeInvitation(expected, data.id)))
    throw Error('Unexpected invitation');
  return { config: webConfig(data), id: data.id };
}

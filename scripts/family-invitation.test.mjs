import { it, expect } from 'vitest';
import { encodeInvitation, decodeInvitation } from '../backends/firebase/invitation.mjs';
const config = { projectId: 'family-test', appId: '1:123456:web:' + 'a'.repeat(22), apiKey: 'AIza' + 'B'.repeat(35) };
const id = 'af'.repeat(24);
const text = encodeInvitation(config, id);

it('exports only the web config and invitation and binds retries to all three fields', () => {
  expect(encodeInvitation({ ...config, uid: 'private', token: 'not-for-sharing', refreshToken: 'private' }, id)).toBe(text);
  expect(decodeInvitation(text, config)).toEqual({ config, id });
  for (const field of Object.keys(config))
    expect(() => decodeInvitation(text, { ...config, [field]: config[field].replace(/.$/, 'c') })).toThrow();
});
it('rejects links, foreign protocols, duplicate keys and injected endpoints', () => {
  for (const bad of [
    'https://example.org',
    'null',
    '',
    text + ' ',
    text.repeat(3),
    text.replace('{', '{"v":2,'),
    text.replace('homewally-family', 'invite'),
    text.replace('"v":2', '"v":1'),
    text.replace('family-test', 'demo-test'),
    text.replace('family-test', '..'),
    text.replace(':web:', ':android:'),
    text.replace(id, 'short'),
    text.replace('AIza', 'test'),
    text.replace('{', '{"authDomain":"example.org",'),
  ]) {
    expect(() => decodeInvitation(bad)).toThrow();
  }
});

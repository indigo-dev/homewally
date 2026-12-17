import { CapacitorHttp } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({ CapacitorHttp: { post: vi.fn() } }));
vi.mock('../native/platform', () => ({ capabilities: { nativeHttp: true } }));

const post = vi.mocked(CapacitorHttp.post);
const { syncSplidGroup } = await import('./splid');

afterEach(() => {
  post.mockReset();
  vi.unstubAllEnvs();
});

describe('Splid client in the Android app (native direct, no Cloudflare Worker)', () => {
  it('never sends an incomplete pair to Splid', async () => {
    vi.stubEnv('VITE_SPLID_APP_ID', 'fake-app');
    vi.stubEnv('VITE_SPLID_CLIENT_KEY', ' ');
    await expect(syncSplidGroup('PWJE2BP7A', { url: '', key: '' }, [], 'Ausgleich')).rejects.toMatchObject({ code: 'proxy_missing' });
    expect(post).not.toHaveBeenCalled();
  });
  it('calls Splid Parse endpoints directly via CapacitorHttp even without a proxy URL', async () => {
    vi.stubEnv('VITE_SPLID_APP_ID', 'fake-app');
    vi.stubEnv('VITE_SPLID_CLIENT_KEY', 'fake-client');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    post.mockImplementation(async ({ url, data }) => {
      if (url.endsWith('/joinGroupWithAnyCode')) {
        return { status: 200, headers: {}, url, data: { result: { objectId: 'g1', shortCode: 'PWJE2BP7A' } } };
      }
      if (data?.className === 'GroupInfo') {
        return {
          status: 200,
          headers: {},
          url,
          data: { result: { results: [{ GlobalId: 'i1', name: 'Familienurlaub', defaultCurrencyCode: 'EUR' }] } },
        };
      }
      if (data?.className === 'Person') {
        return {
          status: 200,
          headers: {},
          url,
          data: { result: { results: [{ GlobalId: 'p1', name: 'Anna', isDeleted: false }] } },
        };
      }
      return { status: 200, headers: {}, url, data: { result: { results: [] } } };
    });

    const res = await syncSplidGroup('PWJ E2B P7A', { url: '', key: '' }, [], 'Ausgleich');
    expect(res.link).toMatchObject({ groupId: 'g1', groupName: 'Familienurlaub', inviteCode: 'PWJE2BP7A' });
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://splid.herokuapp.com/parse/functions/joinGroupWithAnyCode',
        headers: expect.objectContaining({ 'x-parse-application-id': 'fake-app', 'x-parse-client-key': 'fake-client' }),
      }),
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

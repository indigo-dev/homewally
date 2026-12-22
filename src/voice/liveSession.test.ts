import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectLive } from './liveSession';
import { liveModels } from './liveTypes';
import { oncePerCall } from './liveTools';
function config(provider: 'gemini' | 'openai') {
  const ctrl = new AbortController();
  return {
    ctrl,
    provider,
    signal: ctrl.signal,
    key: 'test',
    instructions: 'test',
    languageCode: 'de-DE',
    voiceName: provider === 'gemini' ? 'Kore' : 'cedar',
    speak: false,
    ready: vi.fn(),
    activity: vi.fn(),
    userInput: vi.fn(),
    transcript: vi.fn(),
    error: vi.fn(),
    run: vi.fn(() => ({ done: true })),
  };
}
afterEach(() => {
  vi.unstubAllGlobals();
});
describe('live voice adapters', () => {
  it('deduplicates in-flight tool calls including failures', async () => {
    const run = vi.fn(() => {
      throw Error('failed');
    });
    const call = oncePerCall(run);
    const [first, retry] = await Promise.all([call('1', 'undo', {}), call('1', 'undo', {})]);
    expect(first).toEqual(retry);
    expect(first).toHaveProperty('error');
    expect(run).toHaveBeenCalledTimes(1);
  });
  it('streams Gemini text and tool results, skips muted audio and ignores events after close', async () => {
    const c = config('gemini');
    const close = vi.fn(),
      send = vi.fn();
    const socket = { readyState: 1, send, close, onopen: () => {}, onmessage: async (_e: { data: string }) => {} };
    vi.stubGlobal(
      'WebSocket',
      Object.assign(
        class {
          constructor() {
            return socket;
          }
        },
        { OPEN: 1 },
      ),
    );
    const ctx = { resume: vi.fn(), close: vi.fn(), createBuffer: vi.fn() };
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          return ctx;
        }
      },
    );
    const post = await connectLive(c);
    socket.onopen();
    expect(JSON.parse(send.mock.calls[0][0]).setup.model).toBe('models/' + liveModels.gemini);
    expect(JSON.parse(send.mock.calls[0][0]).setup.generationConfig.speechConfig).toEqual({
      languageCode: 'de-DE',
      voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
    });
    const event = (data: unknown) => socket.onmessage({ data: JSON.stringify(data) });
    await event({ setupComplete: {} });
    expect(c.ready).toHaveBeenCalledWith(false);
    post('Saturday');
    expect(JSON.parse(send.mock.lastCall![0])).toEqual({ realtimeInput: { text: 'Saturday' } });
    await event({ serverContent: { outputTranscription: { text: 'OK' }, modelTurn: { parts: [{ inlineData: { data: 'AAAA' } }] } } });
    expect(ctx.createBuffer).not.toHaveBeenCalled();
    expect(c.transcript).toHaveBeenCalledWith('OK', true);
    const tool = { toolCall: { functionCalls: [{ id: 'one', name: 'undo', args: {} }] } };
    await event(tool);
    await event(tool);
    expect(c.run).toHaveBeenCalledTimes(1);
    socket.readyState = 3;
    post('not delivered');
    expect(c.error).toHaveBeenCalledOnce();
    expect(c.userInput).toHaveBeenCalledOnce();
    c.ctrl.abort();
    await event(tool);
    expect(c.run).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledOnce();
    expect(ctx.close).toHaveBeenCalledOnce();
  });
  it('negotiates OpenAI WebRTC, sends tool output, resumes speech and releases microphone', async () => {
    const c = config('openai'),
      stop = vi.fn();
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop }], getAudioTracks: () => [] }) } });
    const dc = { readyState: 'open', send: vi.fn(), onopen: () => {}, onmessage: async (_e: { data: string }) => {} };
    const pc = {
      close: vi.fn(),
      createDataChannel: () => dc,
      createOffer: async () => ({ sdp: 'offer' }),
      setLocalDescription: vi.fn(),
      setRemoteDescription: vi.fn(),
    };
    vi.stubGlobal(
      'RTCPeerConnection',
      class {
        constructor() {
          return pc;
        }
      },
    );
    vi.stubGlobal(
      'Audio',
      class {
        pause() {}
      },
    );
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => new Response('answer'));
    vi.stubGlobal('fetch', fetcher);
    const post = await connectLive(c);
    dc.onopen();
    expect(c.ready).toHaveBeenCalledWith(true);
    expect(pc.setRemoteDescription).toHaveBeenCalledWith({ type: 'answer', sdp: 'answer' });
    expect(JSON.parse(String((fetcher.mock.calls[0][1].body as FormData).get('session'))).model).toBe(liveModels.openai);
    expect(JSON.parse(String((fetcher.mock.calls[0][1].body as FormData).get('session'))).audio.output.voice).toBe('cedar');
    post('hello');
    const event = (data: unknown) => dc.onmessage({ data: JSON.stringify(data) });
    await event({ type: 'response.function_call_arguments.done', response_id: 'r', call_id: '1', name: 'recipes', arguments: '{}' });
    await event({ type: 'response.done', response: { id: 'r', status: 'completed' } });
    expect(c.run).toHaveBeenCalledWith('recipes', {});
    expect(dc.send.mock.calls.map(([x]) => JSON.parse(x).item?.type)).toContain('function_call_output');
    expect(JSON.parse(dc.send.mock.lastCall![0])).toEqual({ type: 'response.create' });
    dc.readyState = 'closed';
    post('not delivered');
    expect(c.error).toHaveBeenCalledOnce();
    expect(c.userInput).toHaveBeenCalledOnce();
    c.ctrl.abort();
    expect(pc.close).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });
});

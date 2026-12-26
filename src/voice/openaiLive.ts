import { t } from '../i18n';
import { liveModels, type LiveConfig, type LiveResources } from './liveTypes';
import { liveTools } from './liveTools';
export async function connectOpenAI(config: LiveConfig, { stream, onClose, call, fail }: LiveResources): Promise<(text: string) => void> {
  const stop = config.signal;
  const pc = new RTCPeerConnection();
  const player = new Audio();
  onClose(() => {
    pc.close();
    player.pause();
    player.srcObject = null;
  });
  player.muted = !config.speak;
  pc.ontrack = (e) => {
    if (stop.aborted) return;
    player.srcObject = e.streams[0];
    void player.play().catch(() => {});
  };
  if (stream) for (const track of stream.getAudioTracks()) pc.addTrack(track, stream);
  else pc.addTransceiver('audio', { direction: 'recvonly' });
  const dc = pc.createDataChannel('oai-events');
  const send = (event: unknown) => {
    if (!stop.aborted && dc.readyState === 'open') dc.send(JSON.stringify(event));
  };
  dc.onopen = () => config.ready(Boolean(stream));
  dc.onclose = fail;
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') fail();
  };
  const pending = new Map<string, (() => Promise<void>)[]>();
  let responding = false;
  dc.onmessage = async (e) => {
    if (stop.aborted) return;
    try {
      const m = JSON.parse(e.data);
      config.activity();
      if (m.type === 'error') {
        config.error(m.error?.message || t('voice.wentWrong'));
        return;
      }
      if (m.type === 'input_audio_buffer.speech_started') {
        config.userInput();
        config.speaking?.(false);
      }
      if (m.type === 'output_audio_buffer.started') config.speaking?.(true);
      if (m.type === 'output_audio_buffer.stopped' || m.type === 'output_audio_buffer.cleared') config.speaking?.(false);
      if (m.type === 'response.created') {
        responding = true;
        config.transcript('', true);
      }
      if (m.type === 'response.output_audio_transcript.delta') config.transcript(m.delta, false);
      if (m.type === 'response.function_call_arguments.done') {
        const work = () => {
          let parsed: unknown;
          try {
            parsed = JSON.parse(m.arguments);
          } catch {
            send({
              type: 'conversation.item.create',
              item: { type: 'function_call_output', call_id: m.call_id, output: JSON.stringify({ error: 'Invalid arguments' }) },
            });
            return Promise.resolve();
          }
          const args = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
          return call(m.call_id, m.name, args).then((result) =>
            send({
              type: 'conversation.item.create',
              item: { type: 'function_call_output', call_id: m.call_id, output: JSON.stringify(result) },
            }),
          );
        };
        pending.set(m.response_id, [...(pending.get(m.response_id) ?? []), work]);
      }
      if (m.type === 'response.done') {
        responding = false;
        const jobs = pending.get(m.response.id);
        pending.delete(m.response.id);
        if (jobs && m.response.status === 'completed') {
          await Promise.all(jobs.map((start) => start()));
          send({ type: 'response.create' });
        }
      }
    } catch {
      fail();
    }
  };
  const offer = await pc.createOffer();
  stop.throwIfAborted();
  await pc.setLocalDescription(offer);
  stop.throwIfAborted();
  const body = new FormData();
  body.set('sdp', offer.sdp ?? '');
  body.set(
    'session',
    JSON.stringify({
      type: 'realtime',
      model: liveModels.openai,
      ...(config.voiceName ? { audio: { output: { voice: config.voiceName } } } : {}),
      instructions: config.instructions,
      tools: liveTools.map((f) => ({ ...f, type: 'function' })),
    }),
  );
  const res = await fetch('https://api.openai.com/v1/realtime/calls', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + config.key },
    body,
    signal: stop,
  });
  if (!res.ok) throw Error(t('voice.errors.error', { provider: 'OpenAI', status: res.status }));
  const answerSdp = await res.text();
  stop.throwIfAborted();
  await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
  return (text) => {
    if (stop.aborted || dc.readyState !== 'open') return fail();
    config.userInput();
    config.activity();
    if (responding) {
      send({ type: 'response.cancel' });
      send({ type: 'output_audio_buffer.clear' });
    }
    send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
    send({ type: 'response.create' });
  };
}

import { liveModels, type LiveConfig, type LiveResources } from './liveTypes';
import { liveTools } from './liveTools';
export async function connectGemini(config: LiveConfig, { stream, onClose, call, fail }: LiveResources): Promise<(text: string) => void> {
  const stop = config.signal;
  const ctx = new AudioContext({ sampleRate: 16000 });
  onClose(() => {
    void ctx.close();
  });
  await ctx.resume();
  stop.throwIfAborted();
  if (stream) {
    await ctx.audioWorklet.addModule(new URL('./liveCapture.js?no-inline', import.meta.url));
    stop.throwIfAborted();
  }
  const ws = new WebSocket(
    'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=' +
      encodeURIComponent(config.key),
  );
  onClose(() => ws.close());
  ws.binaryType = 'arraybuffer';
  const send = (data: unknown) => {
    if (!stop.aborted && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
  };
  ws.onopen = () =>
    send({
      setup: {
        model: 'models/' + liveModels.gemini,
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            languageCode: config.languageCode,
            ...(config.voiceName ? { voiceConfig: { prebuiltVoiceConfig: { voiceName: config.voiceName } } } : {}),
          },
        },
        systemInstruction: { parts: [{ text: config.instructions }] },
        tools: [{ functionDeclarations: liveTools.map(({ parameters, ...tool }) => ({ ...tool, parametersJsonSchema: parameters })) }],
        outputAudioTranscription: {},
        inputAudioTranscription: {},
      },
    });
  ws.onerror = fail;
  ws.onclose = fail;
  let next = 0,
    newTurn = true;
  const sources = new Set<AudioBufferSourceNode>();
  const cancelled = new Set<string>();
  ws.onmessage = async (e) => {
    if (stop.aborted) return;
    try {
      const m = JSON.parse(typeof e.data === 'string' ? e.data : new TextDecoder().decode(e.data));
      config.activity();
      for (const id of m.toolCallCancellation?.ids ?? []) cancelled.add(id);
      if (m.setupComplete) {
        if (stream) {
          const capture = new AudioWorkletNode(ctx, 'homewally-live');
          const mic = ctx.createMediaStreamSource(stream);
          mic.connect(capture);
          capture.connect(ctx.destination);
          capture.port.onmessage = (e) =>
            send({
              realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: btoa(String.fromCharCode(...new Uint8Array(e.data))) } },
            });
          onClose(() => {
            mic.disconnect();
            capture.disconnect();
            capture.port.close();
          });
        }
        config.ready(Boolean(stream));
      }
      const content = m.serverContent;
      if (content?.inputTranscription?.text) config.userInput();
      if (content?.interrupted) {
        for (const node of sources) {
          try {
            node.stop();
          } catch {
            // node already stopped or ended
          }
        }
        sources.clear();
        config.speaking?.(false);
        next = 0;
        newTurn = true;
      }
      if (content?.outputTranscription?.text) {
        config.transcript(content.outputTranscription.text, newTurn);
        newTurn = false;
      }
      for (const p of content?.modelTurn?.parts ?? []) {
        if (!p.inlineData || !config.speak) continue;
        const bytes = Uint8Array.from(atob(p.inlineData.data), (x) => x.charCodeAt(0));
        const evenLength = bytes.byteLength - (bytes.byteLength % 2);
        if (evenLength === 0) continue;
        const samples = new Int16Array(bytes.buffer, bytes.byteOffset, evenLength / 2);
        const buffer = ctx.createBuffer(1, samples.length, 24000);
        buffer.copyToChannel(
          Float32Array.from(samples, (x) => x / 32768),
          0,
        );
        const node = ctx.createBufferSource();
        node.buffer = buffer;
        node.connect(ctx.destination);
        sources.add(node);
        if (sources.size === 1) config.speaking?.(true);
        node.onended = () => {
          sources.delete(node);
          if (!sources.size && !stop.aborted) {
            config.speaking?.(false);
            config.activity();
          }
        };
        next = Math.max(next, ctx.currentTime);
        node.start(next);
        next += buffer.duration;
      }
      if (content?.turnComplete) newTurn = true;
      if (m.toolCall) {
        const functionResponses = [];
        for (const f of m.toolCall.functionCalls) {
          if (cancelled.has(f.id)) continue;
          const result = await call(f.id, f.name, f.args ?? {});
          if (cancelled.has(f.id)) continue;
          functionResponses.push({ id: f.id, name: f.name, response: { result } });
        }
        if (functionResponses.length) send({ toolResponse: { functionResponses } });
      }
      if (m.error) fail();
    } catch {
      fail();
    }
  };
  return (text) => {
    if (stop.aborted || ws.readyState !== WebSocket.OPEN) return fail();
    config.userInput();
    config.activity();
    send({ realtimeInput: { text } });
  };
}

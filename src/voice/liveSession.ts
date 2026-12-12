import { type LiveConfig } from './liveTypes';
import { connectOpenAI } from './openaiLive';
import { connectGemini } from './geminiLive';
import { oncePerCall } from './liveTools';
import { t } from '../i18n';
export async function connectLive(config: LiveConfig): Promise<(text: string) => void> {
  const stop = config.signal;
  const cleanup: (() => void)[] = [];
  const dispose = () => {
    for (const fn of cleanup.splice(0).reverse()) fn();
  };
  stop.addEventListener('abort', dispose, { once: true });
  const call = oncePerCall((name, args) => (stop.aborted ? { error: 'Closed' } : config.run(name, args)));
  const fail = () => {
    if (!stop.aborted) config.error(t('voice.wentWrong'));
  };
  try {
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      /* text remains available */
    }
    if (stream) cleanup.push(() => stream.getTracks().forEach((track) => track.stop()));
    stop.throwIfAborted();
    const connect = config.provider === 'openai' ? connectOpenAI : connectGemini;
    return await connect(config, { stream, onClose: (fn) => cleanup.push(fn), call, fail });
  } catch (error) {
    dispose();
    throw error;
  }
}

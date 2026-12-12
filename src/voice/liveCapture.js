/* AudioWorklet runs outside React and batches microphone samples into 64 ms packets. */
class LiveCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Int16Array(1024);
    this.offset = 0;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel)
      for (const sample of channel) {
        this.samples[this.offset++] = Math.round(Math.max(-1, Math.min(1, sample)) * 32767);
        if (this.offset === this.samples.length) {
          this.port.postMessage(this.samples.buffer, [this.samples.buffer]);
          this.samples = new Int16Array(1024);
          this.offset = 0;
        }
      }
    return true;
  }
}
registerProcessor('homewally-live', LiveCapture);

import { isRecord, numberIn, oneOf, persisted, usePersisted } from './persisted';

const KEY = 'fc.sounds';

export const REMINDER_LEADS = [0, 5, 10, 15, 30] as const;
export type ReminderLead = (typeof REMINDER_LEADS)[number];

export interface SoundSettings {
  /** master switch for all synthesized sounds */
  enabled: boolean;
  /** 0.1 .. 1.0 */
  volume: number;
  /** UI action cues (to-dos, shopping, local events, voice) */
  actions: boolean;
  /** Games corner cues (hits, matches, wins, records) */
  games: boolean;
  /** silence sounds and spoken reminders during night/quiet hours */
  quietEnabled: boolean;
  /** 0..23 */
  quietFrom: number;
  /** 0..23 */
  quietTo: number;
  /** show a visual reminder banner before timed calendar events */
  remindersEnabled: boolean;
  /** minutes before event start (0 = at start) */
  reminderMinutes: ReminderLead;
  /** play the calm chime when an event reminder appears */
  reminderSound: boolean;
  /** optional: read the upcoming event aloud */
  reminderSpeak: boolean;
}

export const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  enabled: true,
  volume: 0.55,
  actions: true,
  games: true,
  quietEnabled: true,
  quietFrom: 21,
  quietTo: 7,
  remindersEnabled: true,
  reminderMinutes: 15,
  reminderSound: true,
  reminderSpeak: false,
};

const hour = (v: unknown, fallback: number) => Math.round(numberIn(v, 0, 23, fallback));

export function parseSoundSettings(raw: unknown): SoundSettings {
  const v = isRecord(raw) ? raw : {};
  return {
    enabled: typeof v.enabled === 'boolean' ? v.enabled : DEFAULT_SOUND_SETTINGS.enabled,
    volume: Math.round(numberIn(v.volume, 0.1, 1, DEFAULT_SOUND_SETTINGS.volume) * 100) / 100,
    actions: typeof v.actions === 'boolean' ? v.actions : DEFAULT_SOUND_SETTINGS.actions,
    games: typeof v.games === 'boolean' ? v.games : DEFAULT_SOUND_SETTINGS.games,
    quietEnabled: typeof v.quietEnabled === 'boolean' ? v.quietEnabled : DEFAULT_SOUND_SETTINGS.quietEnabled,
    quietFrom: hour(v.quietFrom, DEFAULT_SOUND_SETTINGS.quietFrom),
    quietTo: hour(v.quietTo, DEFAULT_SOUND_SETTINGS.quietTo),
    remindersEnabled: typeof v.remindersEnabled === 'boolean' ? v.remindersEnabled : DEFAULT_SOUND_SETTINGS.remindersEnabled,
    reminderMinutes: oneOf(v.reminderMinutes, REMINDER_LEADS, DEFAULT_SOUND_SETTINGS.reminderMinutes),
    reminderSound: typeof v.reminderSound === 'boolean' ? v.reminderSound : DEFAULT_SOUND_SETTINGS.reminderSound,
    reminderSpeak: typeof v.reminderSpeak === 'boolean' ? v.reminderSpeak : DEFAULT_SOUND_SETTINGS.reminderSpeak,
  };
}

export const soundSettings = persisted<SoundSettings>(KEY, parseSoundSettings);
export const useSoundSettings = () => usePersisted(soundSettings);
export const updateSoundSettings = (patch: Partial<SoundSettings>) => soundSettings.set((s) => ({ ...s, ...patch }));

/** True if `now` falls inside the configured quiet hours (supports overnight ranges like 21 → 7). */
export function isQuietTime(s: Pick<SoundSettings, 'quietEnabled' | 'quietFrom' | 'quietTo'>, now = new Date()): boolean {
  if (!s.quietEnabled || s.quietFrom === s.quietTo) return false;
  const h = now.getHours();
  return s.quietFrom < s.quietTo ? h >= s.quietFrom && h < s.quietTo : h >= s.quietFrom || h < s.quietTo;
}

/* ------------------------------------------------------------------ Web Audio synthesizer */

export type SoundName =
  | 'todoDone'
  | 'shopPop'
  | 'eventSaved'
  | 'voiceStart'
  | 'voiceOk'
  | 'voiceError'
  | 'gameStart'
  | 'gameSelect'
  | 'gameHit'
  | 'gameWall'
  | 'gameMatch'
  | 'gameCombo'
  | 'gameLine'
  | 'gameLaser'
  | 'gameOrb'
  | 'gamePowerup'
  | 'gameSplit'
  | 'gameBlast'
  | 'gameSplash'
  | 'gameError'
  | 'gameWin'
  | 'gameRecord'
  | 'gameLose'
  | 'reminder'
  | 'snooze';

type Category = 'actions' | 'games' | 'reminder';

const CATEGORY: Record<SoundName, Category> = {
  todoDone: 'actions',
  shopPop: 'actions',
  eventSaved: 'actions',
  voiceStart: 'actions',
  voiceOk: 'actions',
  voiceError: 'actions',
  gameStart: 'games',
  gameSelect: 'games',
  gameHit: 'games',
  gameWall: 'games',
  gameMatch: 'games',
  gameCombo: 'games',
  gameLine: 'games',
  gameLaser: 'games',
  gameOrb: 'games',
  gamePowerup: 'games',
  gameSplit: 'games',
  gameBlast: 'games',
  gameSplash: 'games',
  gameError: 'games',
  gameWin: 'games',
  gameRecord: 'games',
  gameLose: 'games',
  reminder: 'reminder',
  snooze: 'reminder',
};

interface Note {
  /** frequency in Hz */
  f: number;
  /** optional end frequency in Hz for pitch glides / sweeps */
  fEnd?: number;
  /** start offset in seconds */
  at: number;
  /** decay duration in seconds */
  dur: number;
  /** relative amplitude 0..1 */
  gain?: number;
  type?: OscillatorType;
}

/** Confident, warm marimba/synth tone recipes with clear presence on wall tablets. */
const RECIPES: Record<SoundName, Note[]> = {
  todoDone: [
    { f: 523.25, at: 0, dur: 0.19, gain: 0.78 },
    { f: 783.99, at: 0.075, dur: 0.28, gain: 0.9 },
    { f: 1046.5, at: 0.135, dur: 0.34, gain: 0.46 },
  ],
  shopPop: [{ f: 659.25, fEnd: 740, at: 0, dur: 0.095, gain: 0.68, type: 'triangle' }],
  eventSaved: [
    { f: 587.33, at: 0, dur: 0.16, gain: 0.78 },
    { f: 739.99, at: 0.08, dur: 0.26, gain: 0.88 },
  ],
  voiceStart: [
    { f: 440, at: 0, dur: 0.13, gain: 0.7 },
    { f: 587.33, at: 0.07, dur: 0.22, gain: 0.82 },
  ],
  voiceOk: [
    { f: 659.25, at: 0, dur: 0.13, gain: 0.7 },
    { f: 880, at: 0.075, dur: 0.24, gain: 0.85 },
  ],
  voiceError: [
    { f: 311.13, at: 0, dur: 0.15, gain: 0.72, type: 'triangle' },
    { f: 246.94, at: 0.11, dur: 0.24, gain: 0.72, type: 'triangle' },
  ],
  gameStart: [
    { f: 523.25, at: 0, dur: 0.12, gain: 0.75, type: 'triangle' },
    { f: 659.25, at: 0.07, dur: 0.14, gain: 0.82, type: 'triangle' },
    { f: 783.99, at: 0.14, dur: 0.28, gain: 0.92, type: 'sine' },
    { f: 1046.5, at: 0.14, dur: 0.26, gain: 0.45, type: 'triangle' },
  ],
  gameSelect: [{ f: 587.33, fEnd: 659.25, at: 0, dur: 0.06, gain: 0.52, type: 'triangle' }],
  gameHit: [{ f: 740, fEnd: 620, at: 0, dur: 0.075, gain: 0.65, type: 'triangle' }],
  gameWall: [{ f: 420, fEnd: 330, at: 0, dur: 0.065, gain: 0.5, type: 'triangle' }],
  gameMatch: [
    { f: 659.25, at: 0, dur: 0.12, gain: 0.72 },
    { f: 987.77, at: 0.065, dur: 0.22, gain: 0.84 },
  ],
  gameCombo: [
    { f: 783.99, at: 0, dur: 0.11, gain: 0.75 },
    { f: 987.77, at: 0.055, dur: 0.13, gain: 0.82 },
    { f: 1174.66, at: 0.11, dur: 0.25, gain: 0.92 },
  ],
  gameLine: [
    { f: 480, fEnd: 1280, at: 0, dur: 0.22, gain: 0.8, type: 'triangle' },
    { f: 720, fEnd: 1560, at: 0.04, dur: 0.2, gain: 0.55, type: 'sine' },
  ],
  gameLaser: [
    { f: 1480, fEnd: 340, at: 0, dur: 0.14, gain: 0.78, type: 'sawtooth' },
    { f: 1220, fEnd: 290, at: 0.07, dur: 0.14, gain: 0.72, type: 'triangle' },
    { f: 1020, fEnd: 240, at: 0.14, dur: 0.16, gain: 0.68, type: 'triangle' },
  ],
  gameOrb: [
    { f: 160, fEnd: 58, at: 0, dur: 0.28, gain: 0.85, type: 'triangle' },
    { f: 523.25, at: 0.02, dur: 0.14, gain: 0.7 },
    { f: 783.99, at: 0.08, dur: 0.18, gain: 0.78 },
    { f: 1046.5, at: 0.14, dur: 0.26, gain: 0.86 },
    { f: 1318.5, at: 0.2, dur: 0.34, gain: 0.88 },
  ],
  gamePowerup: [
    { f: 440, at: 0, dur: 0.09, gain: 0.72, type: 'triangle' },
    { f: 554.37, at: 0.055, dur: 0.1, gain: 0.78, type: 'triangle' },
    { f: 659.25, at: 0.11, dur: 0.11, gain: 0.84, type: 'triangle' },
    { f: 880, at: 0.165, dur: 0.24, gain: 0.9, type: 'sine' },
  ],
  gameSplit: [
    { f: 520, fEnd: 940, at: 0, dur: 0.1, gain: 0.76, type: 'triangle' },
    { f: 680, fEnd: 1180, at: 0.06, dur: 0.12, gain: 0.72, type: 'triangle' },
  ],
  gameBlast: [
    { f: 175, fEnd: 42, at: 0, dur: 0.34, gain: 0.95, type: 'triangle' },
    { f: 110, fEnd: 34, at: 0.02, dur: 0.38, gain: 0.9, type: 'sawtooth' },
  ],
  gameSplash: [
    { f: 540, fEnd: 210, at: 0, dur: 0.14, gain: 0.72, type: 'sine' },
    { f: 380, fEnd: 150, at: 0.08, dur: 0.2, gain: 0.68, type: 'triangle' },
  ],
  gameError: [
    { f: 246.94, at: 0, dur: 0.1, gain: 0.64, type: 'triangle' },
    { f: 196.0, at: 0.08, dur: 0.15, gain: 0.62, type: 'triangle' },
  ],
  gameWin: [
    { f: 523.25, at: 0, dur: 0.16, gain: 0.78 },
    { f: 659.25, at: 0.095, dur: 0.16, gain: 0.84 },
    { f: 783.99, at: 0.19, dur: 0.2, gain: 0.88 },
    { f: 1046.5, at: 0.29, dur: 0.42, gain: 0.95 },
  ],
  gameRecord: [
    { f: 523.25, at: 0, dur: 0.14, gain: 0.78 },
    { f: 659.25, at: 0.08, dur: 0.14, gain: 0.84 },
    { f: 783.99, at: 0.16, dur: 0.18, gain: 0.88 },
    { f: 1046.5, at: 0.25, dur: 0.46, gain: 0.96 },
    { f: 1318.5, at: 0.25, dur: 0.44, gain: 0.52 },
  ],
  gameLose: [
    { f: 349.23, at: 0, dur: 0.2, gain: 0.84, type: 'triangle' },
    { f: 329.63, at: 0.17, dur: 0.2, gain: 0.84, type: 'triangle' },
    { f: 293.66, at: 0.34, dur: 0.22, gain: 0.86, type: 'triangle' },
    { f: 220.0, fEnd: 185.0, at: 0.52, dur: 0.46, gain: 0.92, type: 'sawtooth' },
    { f: 110.0, fEnd: 92.5, at: 0.52, dur: 0.46, gain: 0.65, type: 'triangle' },
  ],
  reminder: [
    { f: 392.0, at: 0, dur: 0.45, gain: 0.82 },
    { f: 523.25, at: 0.18, dur: 0.65, gain: 0.92 },
  ],
  snooze: [
    { f: 523.25, at: 0, dur: 0.16, gain: 0.58 },
    { f: 392, at: 0.11, dur: 0.3, gain: 0.54 },
  ],
};

let audioCtx: AudioContext | null = null;
let masterOut: AudioNode | null = null;
let clickNoiseBuf: AudioBuffer | null = null;
let clickNoiseCtx: AudioContext | null = null;
let lastDialTickAt = 0;
let mutedDepth = 0;
let reminderCue = 0;

/** Runs `fn` while suppressing duplicate synthesized cues (e.g. when UI already played the cue on tap before an animation finishes). */
export function withSoundMuted<T>(fn: () => T): T {
  mutedDepth++;
  try {
    return fn();
  } finally {
    mutedDepth = Math.max(0, mutedDepth - 1);
  }
}

function getAudioDestination(ctx: AudioContext): AudioNode {
  if (masterOut && masterOut.context === ctx) return masterOut;
  if (typeof ctx.createDynamicsCompressor === 'function') {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 10;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.08;
    limiter.connect(ctx.destination);
    masterOut = limiter;
    return limiter;
  }
  masterOut = ctx.destination;
  return masterOut;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx || audioCtx.state === 'closed') {
    try {
      audioCtx = new Ctor();
      masterOut = null;
    } catch {
      return null;
    }
  }
  return audioCtx;
}

/** Plays a soft synthesized cue if allowed by the user's sound settings and quiet hours. */
export function playSound(name: SoundName, opts?: { force?: boolean; now?: Date; pitch?: number }): void {
  if (mutedDepth > 0) return;
  const s = soundSettings.get();
  if (!opts?.force) {
    if (!s.enabled) return;
    if (isQuietTime(s, opts?.now)) return;
    const cat = CATEGORY[name];
    if (cat === 'actions' && !s.actions) return;
    if (cat === 'games' && !s.games) return;
    if (cat === 'reminder' && !s.reminderSound) return;
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  const pitch = opts?.pitch && opts.pitch > 0 ? opts.pitch : 1;
  // Browsers can defer resume() until the first tap. Don't replay an old chime over Snooze.
  const cue = CATEGORY[name] === 'reminder' ? ++reminderCue : undefined;
  const render = () => {
    if (cue !== undefined && cue !== reminderCue) return;
    const base = ctx.currentTime + 0.01;
    // clear, present amplitude without clipping on wall tablets
    const master = Math.max(0.04, Math.min(1, s.volume)) * 0.42;
    for (const n of RECIPES[name]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = n.type ?? 'sine';
      const t0 = base + n.at;
      osc.frequency.setValueAtTime(n.f * pitch, t0);
      if (n.fEnd && n.fEnd > 0) {
        osc.frequency.exponentialRampToValueAtTime(n.fEnd * pitch, t0 + n.dur);
      }

      const peak = master * (n.gain ?? 0.75);
      const attack = 0.008;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);

      osc.connect(g);
      g.connect(getAudioDestination(ctx));
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.02);
    }
  };

  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(render)
      .catch(() => {});
  } else {
    render();
  }
}

function getClickNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (clickNoiseBuf && clickNoiseCtx === ctx) return clickNoiseBuf;
  if (typeof ctx.createBuffer !== 'function') return null;
  const len = Math.max(1, Math.floor(ctx.sampleRate * 0.016));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const env = Math.exp((-i / len) * 5.5);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  clickNoiseBuf = buf;
  clickNoiseCtx = ctx;
  return buf;
}

/**
 * Plays a crisp, tactile mechanical ratchet detent click when turning the rotary timer dial.
 * Respects user sound settings, action cues, and quiet hours; lightly accented on 5-minute marks.
 */
export function playDialTick(major = false, opts?: { force?: boolean; now?: Date }): void {
  const s = soundSettings.get();
  if (!opts?.force) {
    if (!s.enabled || !s.actions) return;
    if (isQuietTime(s, opts?.now)) return;
  }
  const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (perfNow - lastDialTickAt < 22) return;
  lastDialTickAt = perfNow;

  const ctx = getAudioContext();
  if (!ctx) return;

  const render = () => {
    const t0 = ctx.currentTime + 0.002;
    const dest = getAudioDestination(ctx);
    const master = Math.max(0.05, Math.min(1, s.volume)) * 0.44;

    // 1. Short band-passed noise transient for the mechanical ratchet click
    const noiseBuf = getClickNoiseBuffer(ctx);
    if (noiseBuf && typeof ctx.createBufferSource === 'function' && typeof ctx.createBiquadFilter === 'function') {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(major ? 2600 : 2150, t0);
      filter.Q.setValueAtTime(3.2, t0);
      const ng = ctx.createGain();
      const nPeak = master * (major ? 0.62 : 0.38);
      ng.gain.setValueAtTime(0.0001, t0);
      ng.gain.linearRampToValueAtTime(nPeak, t0 + 0.0015);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.014);
      src.connect(filter);
      filter.connect(ng);
      ng.connect(dest);
      src.start(t0);
      src.stop(t0 + 0.018);
    }

    // 2. Subtle woody/metallic body thock so the detent feels physical on tablet speakers
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(major ? 920 : 720, t0);
    osc.frequency.exponentialRampToValueAtTime(major ? 340 : 290, t0 + 0.015);
    const peak = master * (major ? 0.5 : 0.3);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.017);
    osc.connect(g);
    g.connect(dest);
    osc.start(t0);
    osc.stop(t0 + 0.02);
  };

  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(render)
      .catch(() => {});
  } else {
    render();
  }
}

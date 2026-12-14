import { registerPlugin } from '@capacitor/core';
import { capabilities } from './platform';
import { getLanguage, locale } from '../i18n';
import { getVoiceSettings } from '../voice/settings';

export interface SpeechVoice {
  /** stable system voice identifier */
  name: string;
  /** human-readable label for the settings dropdown */
  label: string;
  lang: string;
  quality?: number;
  network?: boolean;
}

/**
 * Reading text aloud in the app language. The Android WebView has no `speechSynthesis`, so inside HomeWally
 * the Android speech output does it (android/.../SpeechPlugin.java); on the website the browser's voices.
 */
interface SpeechPlugin {
  speak(opts: { text: string; lang: string; voice?: string }): Promise<void>;
  getVoices(opts?: { lang?: string }): Promise<{ voices: SpeechVoice[] }>;
  stop(): Promise<void>;
}

const Speech = registerPlugin<SpeechPlugin>('Speech');

const browser = () => (typeof speechSynthesis === 'undefined' ? null : speechSynthesis);

const NATURAL_VOICE = /natural|neural|google|wavenet|enhanced|premium|siri|katja|conrad|amala|anna|petra|helena|serena|daniel|samantha/i;
const ROBOTIC_VOICE = /espeak|compact|eloquence/i;

function rankBrowserVoice(v: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService'>, targetLocale: string): number {
  let score = 0;
  if (v.lang.toLowerCase() === targetLocale.toLowerCase()) score += 50;
  if (NATURAL_VOICE.test(v.name)) score += 30;
  if (ROBOTIC_VOICE.test(v.name)) score -= 40;
  if (!v.localService) score += 5; // cloud neural voices on Chrome/Edge usually sound smoother
  return score;
}

/** Picks the user's chosen browser voice (if present) or the most natural voice for the active language. */
export function pickBestBrowserVoice<T extends Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService'>>(
  voices: readonly T[],
  targetLocale: string,
  preferredName = '',
): T | undefined {
  const langPrefix = targetLocale.split('-')[0].toLowerCase();
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  if (preferredName) {
    const exact = matching.find((v) => v.name === preferredName) ?? voices.find((v) => v.name === preferredName);
    if (exact) return exact;
  }
  if (!matching.length) return undefined;
  return [...matching].sort((a, b) => rankBrowserVoice(b, targetLocale) - rankBrowserVoice(a, targetLocale))[0];
}

/** Lists available TTS voices for the active language on Android or in the browser. */
export async function listVoices(targetLocale = locale()): Promise<SpeechVoice[]> {
  if (capabilities.nativeSpeech) {
    try {
      const { voices } = await Speech.getVoices({ lang: targetLocale });
      return Array.isArray(voices) ? voices : [];
    } catch {
      return [];
    }
  }
  const synth = browser();
  if (!synth) return [];
  const langPrefix = targetLocale.split('-')[0].toLowerCase();
  const load = () =>
    synth
      .getVoices()
      .filter((v) => v.lang.toLowerCase().startsWith(langPrefix))
      .sort((a, b) => rankBrowserVoice(b, targetLocale) - rankBrowserVoice(a, targetLocale))
      .map((v): SpeechVoice => ({
        name: v.name,
        label: `${v.name} (${v.lang})`,
        lang: v.lang,
        network: !v.localService,
      }));
  const initial = load();
  if (initial.length > 0) return initial;
  // browsers often populate voices asynchronously on first call
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(load()), 400);
    const onChange = () => {
      window.clearTimeout(timer);
      synth.removeEventListener?.('voiceschanged', onChange);
      resolve(load());
    };
    synth.addEventListener?.('voiceschanged', onChange);
  });
}

/** Queues the text; resolves when it has been spoken (or could not be). */
export function speak(text: string, opts?: { voice?: string }): Promise<void> {
  if (!text) return Promise.resolve();
  const preferredVoice = opts?.voice ?? getVoiceSettings().ttsVoice;
  const targetLocale = locale();
  if (capabilities.nativeSpeech) {
    // no voice installed for the language etc.: stay silent, the card shows the answer anyway
    return Speech.speak({ text, lang: targetLocale, ...(preferredVoice ? { voice: preferredVoice } : {}) }).catch(() => {});
  }
  const synth = browser();
  if (!synth) return Promise.resolve();
  const u = new SpeechSynthesisUtterance(text);
  // read aloud in the app language (a German voice would mangle English answers and vice versa)
  u.lang = targetLocale;
  const voices = synth.getVoices();
  const voice =
    pickBestBrowserVoice(voices, targetLocale, preferredVoice) ?? voices.find((v) => v.lang.toLowerCase().startsWith(getLanguage()));
  if (voice) u.voice = voice;
  return new Promise((resolve) => {
    u.onend = u.onerror = () => resolve();
    synth.speak(u);
  });
}

export function stopSpeaking() {
  if (capabilities.nativeSpeech) Speech.stop().catch(() => {});
  else browser()?.cancel();
}

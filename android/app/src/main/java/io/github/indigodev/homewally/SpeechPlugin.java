package io.github.indigodev.homewally;

import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Reads the voice control's answers aloud with the Android speech output. The Android WebView has no
 * speechSynthesis, so inside HomeWally the Android speech output does it; on the website the browser's voices.
 * Counterpart in the web app: src/native/speech.ts
 */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {

    private static final int STARTING = 0, READY = 1, FAILED = -1;

    private TextToSpeech tts;
    private volatile int state = STARTING;
    /** calls that arrived before the engine was ready */
    private final List<Runnable> waiting = new ArrayList<>();
    /** utterance id → call, resolved when the text is spoken (or stopped) */
    private final Map<String, PluginCall> running = new HashMap<>();
    private int nextId = 0;

    @Override
    public void load() {
        tts = new TextToSpeech(getContext(), status -> {
            List<Runnable> queued;
            synchronized (this) {
                state = status == TextToSpeech.SUCCESS ? READY : FAILED;
                queued = new ArrayList<>(waiting);
                waiting.clear();
            }
            for (Runnable r : queued) r.run();
        });
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override
            public void onStart(String id) {}

            @Override
            public void onDone(String id) {
                PluginCall call = take(id);
                if (call != null) call.resolve();
            }

            @Override
            public void onStop(String id, boolean interrupted) {
                PluginCall call = take(id);
                if (call != null) call.resolve();
            }

            @Override
            public void onError(String id, int errorCode) {
                PluginCall call = take(id);
                if (call != null) call.reject("Speech output failed (" + errorCode + ")");
            }

            @Override
            @SuppressWarnings("deprecation")
            public void onError(String id) {
                PluginCall call = take(id);
                if (call != null) call.reject("Speech output failed");
            }
        });
    }

    private synchronized PluginCall take(String id) {
        return running.remove(id);
    }

    private void whenReady(Runnable action) {
        synchronized (this) {
            if (state == STARTING) {
                waiting.add(action);
                return;
            }
        }
        action.run();
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        if (text == null || text.trim().isEmpty()) {
            call.resolve();
            return;
        }
        whenReady(() -> say(call));
    }

    @PluginMethod
    public void getVoices(PluginCall call) {
        whenReady(() -> {
            JSArray out = new JSArray();
            if (state == READY && tts != null) {
                String langTag = call.getString("lang", "");
                Locale target = langTag != null && !langTag.isEmpty() ? Locale.forLanguageTag(langTag) : Locale.getDefault();
                List<Voice> matching = sortedVoicesFor(target);
                int idx = 0;
                for (Voice v : matching) {
                    idx++;
                    JSObject item = new JSObject();
                    item.put("name", v.getName());
                    item.put("label", friendlyVoiceLabel(v, idx));
                    item.put("lang", v.getLocale().toLanguageTag());
                    item.put("quality", v.getQuality());
                    item.put("network", v.isNetworkConnectionRequired());
                    out.put(item);
                }
            }
            JSObject ret = new JSObject();
            ret.put("voices", out);
            call.resolve(ret);
        });
    }

    private List<Voice> sortedVoicesFor(Locale target) {
        List<Voice> matching = new ArrayList<>();
        try {
            Set<Voice> all = tts.getVoices();
            if (all == null) return matching;
            String wantLang = target.getLanguage();
            for (Voice v : all) {
                if (v == null || v.getLocale() == null) continue;
                if (!wantLang.isEmpty() && !wantLang.equalsIgnoreCase(v.getLocale().getLanguage())) continue;
                Set<String> features = v.getFeatures();
                if (features != null && features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                matching.add(v);
            }
            String wantCountry = target.getCountry();
            matching.sort(
                Comparator.comparingInt((Voice v) -> voiceRank(v, wantCountry)).reversed().thenComparing(Voice::getName)
            );
        } catch (Exception ignored) {
        }
        return matching;
    }

    private static int voiceRank(Voice v, String wantCountry) {
        int score = v.getQuality() * 10;
        if (!wantCountry.isEmpty() && wantCountry.equalsIgnoreCase(v.getLocale().getCountry())) score += 500;
        // Prefer on-device HD voices over network voices when quality ties (zero latency, works offline)
        if (!v.isNetworkConnectionRequired()) score += 20;
        return score;
    }

    private static String friendlyVoiceLabel(Voice v, int index) {
        String langName = v.getLocale().getDisplayName(v.getLocale());
        String raw = v.getName() != null ? v.getName() : "";
        // Google TTS voice names look like "de-de-x-deb-local" or "de-de-x-deg-network"
        String code = "";
        int xIdx = raw.indexOf("-x-");
        if (xIdx >= 0) {
            String rest = raw.substring(xIdx + 3);
            int dash = rest.indexOf('-');
            code = dash > 0 ? rest.substring(0, dash).toUpperCase(Locale.ROOT) : rest.toUpperCase(Locale.ROOT);
        }
        String suffix = v.isNetworkConnectionRequired()
            ? "Online"
            : (v.getQuality() >= Voice.QUALITY_HIGH ? "HD" : "");
        StringBuilder sb = new StringBuilder();
        sb.append(langName.isEmpty() ? v.getLocale().toLanguageTag() : langName);
        sb.append(" · ").append(code.isEmpty() ? "#" + index : code);
        if (!suffix.isEmpty()) sb.append(" (").append(suffix).append(")");
        return sb.toString();
    }

    private boolean applyVoice(Locale target, String preferredName) {
        List<Voice> voices = sortedVoicesFor(target);
        Voice chosen = null;
        if (preferredName != null && !preferredName.isEmpty()) {
            for (Voice v : voices) {
                if (preferredName.equals(v.getName())) {
                    chosen = v;
                    break;
                }
            }
        }
        if (chosen == null && !voices.isEmpty()) {
            chosen = voices.get(0);
        }
        if (chosen != null) {
            try {
                if (tts.setVoice(chosen) == TextToSpeech.SUCCESS) return true;
            } catch (Exception ignored) {
            }
        }
        return false;
    }

    private void say(PluginCall call) {
        if (state != READY || tts == null) {
            call.reject("No speech output on this device", "UNAVAILABLE");
            return;
        }
        String lang = call.getString("lang");
        String preferredVoice = call.getString("voice", "");
        Locale target = lang != null && !lang.isEmpty() ? Locale.forLanguageTag(lang) : Locale.getDefault();
        if (!applyVoice(target, preferredVoice)) {
            int res = tts.setLanguage(target);
            if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                call.reject("No voice for " + lang, "NO_VOICE");
                return;
            }
        }
        String id;
        synchronized (this) {
            id = "u" + (nextId++);
            running.put(id, call);
        }
        String text = call.getString("text", "");
        int maxLen = TextToSpeech.getMaxSpeechInputLength();
        if (text != null && maxLen > 0 && text.length() > maxLen) {
            text = text.substring(0, maxLen);
        }
        // QUEUE_ADD: several answers of one command are read one after the other (stop() clears the queue)
        if (tts.speak(text, TextToSpeech.QUEUE_ADD, new Bundle(), id) != TextToSpeech.SUCCESS) {
            PluginCall c = take(id);
            if (c != null) c.reject("Speech output failed");
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        List<PluginCall> active;
        synchronized (this) {
            waiting.clear();
            active = new ArrayList<>(running.values());
            running.clear();
        }
        for (PluginCall c : active) c.resolve();
        if (tts != null && state == READY) tts.stop();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        List<PluginCall> active;
        synchronized (this) {
            waiting.clear();
            active = new ArrayList<>(running.values());
            running.clear();
        }
        for (PluginCall c : active) c.resolve();
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
    }
}

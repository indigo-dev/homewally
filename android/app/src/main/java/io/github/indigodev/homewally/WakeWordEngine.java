package io.github.indigodev.homewally;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AutomaticGainControl;
import android.media.audiofx.NoiseSuppressor;
import android.os.PowerManager;
import android.util.Log;

import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Objects;

/**
 * Shared on-device Vosk wake-word ("OK Wally") and room sound activity engine.
 * Used directly by WakeWordPlugin in pure foreground mode (no persistent notification)
 * and by WakeWordService only when background sound-wake during screen-off is explicitly requested.
 */
final class WakeWordEngine {

    private static final String TAG = "HomeWallyWake";
    private static final int SAMPLE_RATE = 16000;
    private static final int CHUNK_SAMPLES = 1600; // 100 ms at 16 kHz
    private static final long WAKE_COOLDOWN_MS = 2200;
    private static final long SOUND_THROTTLE_MS = 1800;

    private static final String KEYWORD = "OK_Wally";
    private static final String PHRASE = "okay wally";
    /** Closed vocabulary: everything that is not the wake phrase ends up as "okay" or unknown. */
    private static final String GRAMMAR = "[\"okay wally\", \"okay\", \"[unk]\"]";
    private static final double MIN_CONFIDENCE = 0.8;
    /** Vosk decides at a pause in speech. With constant background noise, decide after 1 s of a stable phrase. */
    private static final int MAX_PENDING_CHUNKS = 10;
    /** Written by scripts/fetch-wakeword.mjs. Vosk needs real files, so the model is unpacked once. */
    private static final String MODEL_ASSETS = "wakeword";
    private static final String MODEL_NAME = "vosk-model-small-en-us-0.15";
    private static final long MODEL_RETRY_MS = 60_000;

    private final Context appContext;
    private final Runnable onWakeScreen;

    private volatile WakeWordService.Listener listener;
    private volatile boolean wakeWordEnabled = false;
    private volatile boolean soundMonitorEnabled = false;
    private volatile boolean wakeOnSound = false;
    private volatile float soundThreshold = 0.045f;
    private volatile String testSessionId;
    private volatile boolean paused = false;

    private volatile Thread worker;
    private volatile AudioRecord activeRecorder;
    private AutomaticGainControl agc;
    private NoiseSuppressor noiseSuppressor;

    WakeWordEngine(Context context, Runnable onWakeScreen) {
        this.appContext = context.getApplicationContext();
        this.onWakeScreen = onWakeScreen;
    }

    void setListener(WakeWordService.Listener l) {
        this.listener = l;
    }

    void setPaused(boolean value) {
        this.paused = value;
    }

    synchronized boolean configure(
            boolean wakeWord,
            boolean soundMonitor,
            boolean wakeOnSound,
            float soundThreshold,
            String testSessionId
    ) {
        boolean startingTest = testSessionId != null && !testSessionId.equals(this.testSessionId);
        this.wakeWordEnabled = wakeWord;
        this.soundMonitorEnabled = soundMonitor;
        this.wakeOnSound = wakeOnSound;
        this.soundThreshold = soundThreshold;
        this.testSessionId = testSessionId;
        if (startingTest) this.paused = false;

        if (!wakeWord && !soundMonitor) {
            stop();
            return true;
        }
        if (ContextCompat.checkSelfPermission(appContext, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            Log.w(TAG, "RECORD_AUDIO permission missing; stopping wake engine");
            reportTestStatus(testSessionId, "failed");
            stop();
            return false;
        }
        if (worker == null || !worker.isAlive()) {
            paused = false;
            worker = new Thread(this::listenLoop, "HomeWallyWakeEngine");
            worker.start();
        }
        return true;
    }

    synchronized void stop() {
        Thread current = worker;
        worker = null; // ends the loop, even if the thread is still busy unpacking or loading the model
        AudioRecord rec = activeRecorder;
        if (rec != null) {
            try {
                if (rec.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) rec.stop();
            } catch (Exception ignored) {
            }
        }
        if (current != null) {
            current.interrupt();
            try {
                current.join(1500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
    }

    private boolean isCurrentWorker() {
        return Thread.currentThread() == worker;
    }

    private Model loadModel() {
        try {
            return new Model(unpackModel().getAbsolutePath());
        } catch (Throwable t) {
            Log.e(TAG, "Failed to load the Vosk wake-word model", t);
            return null;
        }
    }

    /** Copies the model out of the APK once. The final rename makes sure that a partial copy is never used. */
    private File unpackModel() throws IOException {
        synchronized (WakeWordEngine.class) {
            File root = new File(appContext.getNoBackupFilesDir(), MODEL_ASSETS);
            File target = new File(root, MODEL_NAME);
            if (target.isDirectory()) return target;
            deleteRecursively(root); // earlier model versions and interrupted copies
            File partial = new File(root, MODEL_NAME + ".partial");
            copyAssets(MODEL_ASSETS + "/" + MODEL_NAME, partial);
            if (!partial.renameTo(target)) throw new IOException("Could not store the wake-word model");
            return target;
        }
    }

    private void copyAssets(String assetPath, File target) throws IOException {
        String[] children = appContext.getAssets().list(assetPath);
        if (children != null && children.length > 0) {
            if (!target.isDirectory() && !target.mkdirs()) throw new IOException("Could not create " + target);
            for (String child : children) copyAssets(assetPath + "/" + child, new File(target, child));
            return;
        }
        byte[] buffer = new byte[64 * 1024];
        try (InputStream in = appContext.getAssets().open(assetPath);
             OutputStream out = new FileOutputStream(target)) {
            int read;
            while ((read = in.read(buffer)) != -1) {
                if (!isCurrentWorker()) throw new IOException("Unpacking the wake-word model was cancelled");
                out.write(buffer, 0, read);
            }
        }
    }

    private static void deleteRecursively(File file) {
        File[] children = file.listFiles();
        if (children != null) {
            for (File child : children) deleteRecursively(child);
        }
        file.delete();
    }

    /** True if a final Vosk result contains the wake phrase and both words are certain enough. */
    private static boolean containsWakePhrase(String resultJson) throws JSONException {
        JSONArray words = new JSONObject(resultJson).optJSONArray("result");
        if (words == null) return false;
        for (int i = 0; i + 1 < words.length(); i++) {
            JSONObject first = words.getJSONObject(i);
            JSONObject second = words.getJSONObject(i + 1);
            if (PHRASE.equals(first.optString("word") + " " + second.optString("word"))
                    && Math.min(first.optDouble("conf", 0), second.optDouble("conf", 0)) >= MIN_CONFIDENCE) {
                return true;
            }
        }
        return false;
    }

    private void listenLoop() {
        AudioRecord recorder = null;
        Model model = null;
        Recognizer recognizer = null;
        int pendingChunks = 0;
        long modelRetryAt = 0;
        String recognizerSession = null;
        String readySession = null;
        short[] pcm = new short[CHUNK_SAMPLES];
        long lastWakeAt = 0;
        long lastSoundAt = 0;

        try {
            while (isCurrentWorker()) {
                if (paused) {
                    if (recorder != null) {
                        releaseRecorder(recorder);
                        recorder = null;
                    }
                    if (recognizer != null) {
                        recognizer.close();
                        recognizer = null;
                    }
                    sleepQuietly(120);
                    continue;
                }

                String session = testSessionId;
                if (!Objects.equals(session, recognizerSession)) {
                    if (recognizer != null) {
                        recognizer.close();
                        recognizer = null;
                    }
                    recognizerSession = session;
                    modelRetryAt = 0;
                    readySession = null;
                    lastWakeAt = 0;
                }

                if (recorder == null) {
                    recorder = createRecorder();
                    if (recorder == null) {
                        sleepQuietly(500);
                        continue;
                    }
                    activeRecorder = recorder;
                    recorder.startRecording();
                }

                if (wakeWordEnabled) {
                    if (model == null && System.currentTimeMillis() >= modelRetryAt) {
                        model = loadModel();
                        if (model == null) modelRetryAt = System.currentTimeMillis() + MODEL_RETRY_MS;
                    }
                    if (session != null && model == null) {
                        reportTestStatus(session, "failed");
                        sleepQuietly(500);
                        continue;
                    }
                    if (model != null && recognizer == null) {
                        recognizer = new Recognizer(model, SAMPLE_RATE, GRAMMAR);
                        recognizer.setWords(true);
                        pendingChunks = 0;
                    }
                } else if (model != null) {
                    if (recognizer != null) {
                        recognizer.close();
                        recognizer = null;
                    }
                    model.close();
                    model = null;
                }

                int read = recorder.read(pcm, 0, pcm.length);
                if (read <= 0) {
                    sleepQuietly(40);
                    continue;
                }
                if (!Objects.equals(session, testSessionId)) continue;

                double sumSq = 0;
                for (int i = 0; i < read; i++) {
                    float f = pcm[i] / 32768.0f;
                    sumSq += f * f;
                }
                float rms = (float) Math.sqrt(sumSq / read);
                long now = System.currentTimeMillis();

                if (soundMonitorEnabled && rms >= soundThreshold && now - lastSoundAt >= SOUND_THROTTLE_MS) {
                    lastSoundAt = now;
                    if (wakeOnSound && !isScreenInteractive() && onWakeScreen != null) {
                        onWakeScreen.run();
                    }
                    WakeWordService.Listener l = listener;
                    if (l != null) l.onSoundActivity(rms);
                }

                if (recognizer != null) {
                    if (session != null && !session.equals(readySession)) {
                        readySession = session;
                        reportTestStatus(session, "ready");
                    }
                    String result = null;
                    if (recognizer.acceptWaveForm(pcm, read)) {
                        result = recognizer.getResult();
                    } else if (!recognizer.getPartialResult().contains(PHRASE)) {
                        pendingChunks = 0;
                    } else if (++pendingChunks >= MAX_PENDING_CHUNKS) {
                        result = recognizer.getFinalResult();
                    }
                    if (result == null) continue;
                    pendingChunks = 0;
                    if (!containsWakePhrase(result) || now - lastWakeAt < WAKE_COOLDOWN_MS) continue;

                    lastWakeAt = now;
                    if (!Objects.equals(session, testSessionId)) continue;
                    if (session != null) {
                        reportTestStatus(session, "detected");
                        continue;
                    }
                    Log.i(TAG, "Wake word detected");
                    WakeWordService.Listener l = listener;
                    if (l != null) {
                        paused = true;
                        releaseRecorder(recorder);
                        recorder = null;
                        recognizer.close();
                        recognizer = null;
                        if (onWakeScreen != null) onWakeScreen.run();
                        l.onWakeWord(KEYWORD);
                    } else if (onWakeScreen != null) {
                        onWakeScreen.run();
                    }
                }
            }
        } catch (Throwable t) {
            Log.e(TAG, "WakeWord listen loop stopped with error", t);
            reportTestStatus(recognizerSession, "failed");
        } finally {
            if (activeRecorder == recorder) activeRecorder = null;
            if (recorder != null) releaseRecorder(recorder);
            if (recognizer != null) recognizer.close();
            if (model != null) model.close();
        }
    }

    private void reportTestStatus(String sessionId, String status) {
        WakeWordService.Listener current = listener;
        if (current != null && sessionId != null && sessionId.equals(testSessionId)) {
            current.onWakeWordTest(sessionId, status);
        }
    }

    private AudioRecord createRecorder() {
        if (ContextCompat.checkSelfPermission(appContext, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            return null;
        }
        int minBuf = AudioRecord.getMinBufferSize(
                SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT
        );
        int bufSize = Math.max(minBuf * 2, CHUNK_SAMPLES * 4);
        // Prefer MIC over VOICE_RECOGNITION: wall tablets often attenuate far-field audio on VOICE_RECOGNITION.
        int[] sources = {MediaRecorder.AudioSource.MIC, MediaRecorder.AudioSource.VOICE_RECOGNITION};
        for (int src : sources) {
            try {
                AudioRecord rec = new AudioRecord(
                        src,
                        SAMPLE_RATE,
                        AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT,
                        bufSize
                );
                if (rec.getState() == AudioRecord.STATE_INITIALIZED) {
                    attachAudioEffects(rec.getAudioSessionId());
                    return rec;
                }
                rec.release();
            } catch (Exception ignored) {
            }
        }
        return null;
    }

    private void attachAudioEffects(int sessionId) {
        releaseAudioEffects();
        try {
            if (AutomaticGainControl.isAvailable()) {
                agc = AutomaticGainControl.create(sessionId);
                if (agc != null) agc.setEnabled(true);
            }
        } catch (Throwable ignored) {
        }
        try {
            if (NoiseSuppressor.isAvailable()) {
                noiseSuppressor = NoiseSuppressor.create(sessionId);
                if (noiseSuppressor != null) noiseSuppressor.setEnabled(true);
            }
        } catch (Throwable ignored) {
        }
    }

    private void releaseAudioEffects() {
        if (agc != null) {
            try {
                agc.release();
            } catch (Throwable ignored) {
            }
            agc = null;
        }
        if (noiseSuppressor != null) {
            try {
                noiseSuppressor.release();
            } catch (Throwable ignored) {
            }
            noiseSuppressor = null;
        }
    }

    private void releaseRecorder(AudioRecord rec) {
        releaseAudioEffects();
        try {
            if (rec.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) rec.stop();
        } catch (Exception ignored) {
        }
        try {
            rec.release();
        } catch (Exception ignored) {
        }
    }

    private boolean isScreenInteractive() {
        PowerManager pm = appContext.getSystemService(PowerManager.class);
        return pm == null || pm.isInteractive();
    }

    private static void sleepQuietly(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ignored) {
        }
    }
}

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

import com.k2fsa.sherpa.onnx.FeatureConfig;
import com.k2fsa.sherpa.onnx.FeatureConfigKt;
import com.k2fsa.sherpa.onnx.KeywordSpotter;
import com.k2fsa.sherpa.onnx.KeywordSpotterConfig;
import com.k2fsa.sherpa.onnx.KeywordSpotterKt;
import com.k2fsa.sherpa.onnx.OnlineModelConfig;
import com.k2fsa.sherpa.onnx.OnlineStream;

import java.util.Arrays;
import java.util.Objects;

/**
 * Shared on-device sherpa-onnx wake-word ("OK Wally") and room sound activity engine.
 * Used directly by WakeWordPlugin in pure foreground mode (no persistent notification)
 * and by WakeWordService only when background sound-wake during screen-off is explicitly requested.
 */
final class WakeWordEngine {

    private static final String TAG = "HomeWallyWake";
    private static final int SAMPLE_RATE = 16000;
    private static final int CHUNK_SAMPLES = 1600; // 100 ms at 16 kHz
    private static final long WAKE_COOLDOWN_MS = 2200;
    private static final long SOUND_THROTTLE_MS = 1800;

    private final Context appContext;
    private final Runnable onWakeScreen;

    private volatile WakeWordService.Listener listener;
    private volatile boolean wakeWordEnabled = false;
    private volatile boolean soundMonitorEnabled = false;
    private volatile boolean wakeOnSound = false;
    private volatile float soundThreshold = 0.045f;
    private volatile String testSessionId;
    private volatile boolean paused = false;
    private volatile boolean stopRequested = false;

    private Thread worker;
    private volatile AudioRecord activeRecorder;
    private KeywordSpotter spotter;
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
            stopRequested = false;
            paused = false;
            worker = new Thread(this::listenLoop, "HomeWallyWakeEngine");
            worker.start();
        }
        return true;
    }

    synchronized void stop() {
        stopRequested = true;
        AudioRecord rec = activeRecorder;
        if (rec != null) {
            try {
                if (rec.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) rec.stop();
            } catch (Exception ignored) {
            }
        }
        if (worker != null) {
            worker.interrupt();
            try {
                worker.join(1500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            worker = null;
        }
    }

    private KeywordSpotter ensureSpotter() {
        if (spotter != null) return spotter;
        try {
            OnlineModelConfig model = KeywordSpotterKt.getKwsModelConfig(1);
            if (model == null) return null;
            model.getTransducer().setEncoder("kws/encoder.onnx");
            model.getTransducer().setDecoder("kws/decoder.onnx");
            model.getTransducer().setJoiner("kws/joiner.onnx");
            model.setTokens("kws/tokens.txt");
            model.setNumThreads(2);
            model.setModelType("zipformer2");

            FeatureConfig feat = FeatureConfigKt.getFeatureConfig(SAMPLE_RATE, 80);
            KeywordSpotterConfig cfg = new KeywordSpotterConfig(
                    feat,
                    model,
                    12,
                    "kws/keywords.txt",
                    2.5f,
                    0.12f,
                    1
            );
            spotter = new KeywordSpotter(appContext.getAssets(), cfg);
            return spotter;
        } catch (Throwable t) {
            Log.e(TAG, "Failed to initialize sherpa-onnx KeywordSpotter", t);
            return null;
        }
    }

    private void listenLoop() {
        AudioRecord recorder = null;
        OnlineStream stream = null;
        String streamSession = null;
        String readySession = null;
        short[] pcm = new short[CHUNK_SAMPLES];
        float[] samples = new float[CHUNK_SAMPLES];
        long lastWakeAt = 0;
        long lastSoundAt = 0;

        try {
            while (!stopRequested) {
                if (paused) {
                    if (recorder != null) {
                        releaseRecorder(recorder);
                        recorder = null;
                    }
                    if (stream != null) {
                        stream.release();
                        stream = null;
                    }
                    sleepQuietly(120);
                    continue;
                }

                String session = testSessionId;
                if (!Objects.equals(session, streamSession)) {
                    if (stream != null) {
                        stream.release();
                        stream = null;
                    }
                    streamSession = session;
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

                KeywordSpotter kws = wakeWordEnabled ? ensureSpotter() : null;
                if (session != null && wakeWordEnabled && kws == null) {
                    reportTestStatus(session, "failed");
                    sleepQuietly(500);
                    continue;
                }
                if (kws != null && stream == null) {
                    stream = kws.createStream("");
                } else if (kws == null && stream != null) {
                    stream.release();
                    stream = null;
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
                    samples[i] = f;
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

                if (kws != null && stream != null) {
                    if (session != null && !session.equals(readySession)) {
                        readySession = session;
                        reportTestStatus(session, "ready");
                    }
                    float[] chunk = read == samples.length ? samples : Arrays.copyOf(samples, read);
                    stream.acceptWaveform(chunk, SAMPLE_RATE);
                    while (kws.isReady(stream)) {
                        kws.decode(stream);
                    }
                    String kw = kws.getResult(stream).getKeyword();
                    if (kw != null && !kw.isEmpty()) {
                        kws.reset(stream);
                        if (now - lastWakeAt >= WAKE_COOLDOWN_MS) {
                            lastWakeAt = now;
                            if (!Objects.equals(session, testSessionId)) continue;
                            if (session != null) {
                                reportTestStatus(session, "detected");
                                continue;
                            }
                            Log.i(TAG, "Wake word detected: " + kw);
                            WakeWordService.Listener l = listener;
                            if (l != null) {
                                paused = true;
                                releaseRecorder(recorder);
                                recorder = null;
                                stream.release();
                                stream = null;
                                if (onWakeScreen != null) onWakeScreen.run();
                                l.onWakeWord(kw);
                            } else if (onWakeScreen != null) {
                                onWakeScreen.run();
                            }
                        }
                    }
                }
            }
        } catch (Throwable t) {
            Log.e(TAG, "WakeWord listen loop stopped with error", t);
            reportTestStatus(streamSession, "failed");
        } finally {
            activeRecorder = null;
            if (recorder != null) releaseRecorder(recorder);
            if (stream != null) stream.release();
            if (spotter != null) {
                spotter.release();
                spotter = null;
            }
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

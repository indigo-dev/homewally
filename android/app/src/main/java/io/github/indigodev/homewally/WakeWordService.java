package io.github.indigodev.homewally;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AutomaticGainControl;
import android.media.audiofx.NoiseSuppressor;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import com.k2fsa.sherpa.onnx.FeatureConfig;
import com.k2fsa.sherpa.onnx.FeatureConfigKt;
import com.k2fsa.sherpa.onnx.KeywordSpotter;
import com.k2fsa.sherpa.onnx.KeywordSpotterConfig;
import com.k2fsa.sherpa.onnx.KeywordSpotterKt;
import com.k2fsa.sherpa.onnx.OnlineModelConfig;
import com.k2fsa.sherpa.onnx.OnlineStream;

import java.util.Objects;

/**
 * Foreground microphone service for offline "OK Wally" wake-word detection (sherpa-onnx) and optional
 * room sound/silence monitoring. Everything stays 100% on-device; audio is never stored or uploaded.
 */
public class WakeWordService extends Service {

    private static final String TAG = "HomeWallyWake";
    private static final String CHANNEL_ID = "homewally_wakeword";
    private static final int NOTIFICATION_ID = 4102;
    private static final int SAMPLE_RATE = 16000;
    private static final int CHUNK_SAMPLES = 1600; // 100 ms at 16 kHz
    private static final long WAKE_COOLDOWN_MS = 2200;
    private static final long SOUND_THROTTLE_MS = 1800;

    public static final String ACTION_START = "io.github.indigodev.homewally.WAKE_START";
    public static final String ACTION_STOP = "io.github.indigodev.homewally.WAKE_STOP";
    public static final String ACTION_SET_PAUSED = "io.github.indigodev.homewally.WAKE_PAUSED";
    public static final String ACTION_WAKE_SCREEN = "io.github.indigodev.homewally.WAKE_SCREEN";

    public static final String EXTRA_WAKE_WORD = "wakeWord";
    public static final String EXTRA_TEST_SESSION_ID = "testSessionId";
    public static final String EXTRA_SOUND_MONITOR = "soundMonitor";
    public static final String EXTRA_SOUND_THRESHOLD = "soundThreshold";
    public static final String EXTRA_KEEP_CPU_AWAKE = "keepCpuAwake";
    public static final String EXTRA_WAKE_ON_SOUND = "wakeOnSound";
    public static final String EXTRA_PAUSED = "paused";

    public interface Listener {
        void onWakeWord(String keyword);
        void onWakeWordTest(String sessionId, String status);
        void onSoundActivity(float level);
    }

    private static volatile Listener listener;
    private static volatile boolean running = false;
    private static volatile boolean paused = false;

    public static void setListener(Listener l) {
        listener = l;
    }

    public static boolean isRunning() {
        return running;
    }

    public static void setPaused(boolean value) {
        paused = value;
    }

    private volatile boolean wakeWordEnabled = false;
    private volatile String testSessionId;
    private volatile boolean soundMonitorEnabled = false;
    private volatile boolean wakeOnSound = false;
    private volatile float soundThreshold = 0.045f;
    private volatile boolean keepCpuAwake = false;
    private volatile boolean stopRequested = false;

    private Thread worker;
    private KeywordSpotter spotter;
    private PowerManager.WakeLock cpuLock;
    private AutomaticGainControl agc;
    private NoiseSuppressor noiseSuppressor;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP.equals(intent.getAction())) {
            stopEverything();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_SET_PAUSED.equals(intent.getAction())) {
            paused = intent.getBooleanExtra(EXTRA_PAUSED, false);
            return START_NOT_STICKY;
        }

        String nextTestSession = intent.getStringExtra(EXTRA_TEST_SESSION_ID);
        boolean startingTest = nextTestSession != null && !nextTestSession.equals(testSessionId);
        wakeWordEnabled = intent.getBooleanExtra(EXTRA_WAKE_WORD, false);
        soundMonitorEnabled = intent.getBooleanExtra(EXTRA_SOUND_MONITOR, false);
        wakeOnSound = intent.getBooleanExtra(EXTRA_WAKE_ON_SOUND, false);
        soundThreshold = intent.getFloatExtra(EXTRA_SOUND_THRESHOLD, 0.045f);
        keepCpuAwake = intent.getBooleanExtra(EXTRA_KEEP_CPU_AWAKE, false);
        testSessionId = nextTestSession;
        if (startingTest) paused = false;

        if (!wakeWordEnabled && !soundMonitorEnabled) {
            stopEverything();
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            Log.w(TAG, "RECORD_AUDIO permission missing; stopping wake service");
            reportTestStatus(testSessionId, "failed");
            stopEverything();
            stopSelf();
            return START_NOT_STICKY;
        }

        try {
            promoteToForeground();
            syncCpuWakeLock();
            ensureWorker();
        } catch (Throwable t) {
            Log.e(TAG, "Failed to start WakeWordService", t);
            reportTestStatus(testSessionId, "failed");
            stopEverything();
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private void promoteToForeground() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "OK Wally",
                    NotificationManager.IMPORTANCE_MIN
            );
            ch.setShowBadge(false);
            ch.setSound(null, null);
            ch.enableVibration(false);
            nm.createNotificationChannel(ch);
        }

        Intent launch = new Intent(this, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
                this,
                0,
                launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String title = wakeWordEnabled ? "OK Wally" : "HomeWally";
        String body = wakeWordEnabled ? "Listening for \"OK Wally\"" : "Room sound monitor active";
        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_launcher_monochrome)
                .setContentTitle(title)
                .setContentText(body)
                .setOngoing(true)
                .setSilent(true)
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setContentIntent(pi)
                .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private synchronized void syncCpuWakeLock() {
        if (keepCpuAwake) {
            if (cpuLock == null) {
                PowerManager pm = getSystemService(PowerManager.class);
                if (pm != null) {
                    cpuLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "HomeWally:WakeWordCpu");
                    cpuLock.setReferenceCounted(false);
                }
            }
            if (cpuLock != null && !cpuLock.isHeld()) {
                cpuLock.acquire();
            }
        } else if (cpuLock != null && cpuLock.isHeld()) {
            cpuLock.release();
        }
    }

    private synchronized void ensureWorker() {
        if (worker != null && worker.isAlive()) return;
        stopRequested = false;
        paused = false;
        running = true;
        worker = new Thread(this::listenLoop, "HomeWallyWakeWord");
        worker.start();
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
            spotter = new KeywordSpotter(getAssets(), cfg);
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
                    if (wakeOnSound && !isScreenInteractive()) {
                        wakeDeviceScreen();
                    }
                    Listener l = listener;
                    if (l != null) l.onSoundActivity(rms);
                }

                if (kws != null && stream != null) {
                    if (session != null && !session.equals(readySession)) {
                        readySession = session;
                        reportTestStatus(session, "ready");
                    }
                    float[] chunk = read == samples.length ? samples : java.util.Arrays.copyOf(samples, read);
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
                            Listener l = listener;
                            if (l != null) {
                                // Immediately pause so the WebView can acquire the microphone for the spoken command.
                                paused = true;
                                releaseRecorder(recorder);
                                recorder = null;
                                stream.release();
                                stream = null;
                                wakeDeviceScreen();
                                l.onWakeWord(kw);
                            } else {
                                wakeDeviceScreen();
                            }
                        }
                    }
                }
            }
        } catch (Throwable t) {
            Log.e(TAG, "WakeWord listen loop stopped with error", t);
            reportTestStatus(streamSession, "failed");
        } finally {
            if (recorder != null) releaseRecorder(recorder);
            if (stream != null) stream.release();
            running = false;
        }
    }

    private void reportTestStatus(String sessionId, String status) {
        Listener current = listener;
        if (current != null && sessionId != null && sessionId.equals(testSessionId)) {
            current.onWakeWordTest(sessionId, status);
        }
    }

    private AudioRecord createRecorder() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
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
        PowerManager pm = getSystemService(PowerManager.class);
        return pm == null || pm.isInteractive();
    }

    @SuppressWarnings("deprecation")
    private void wakeDeviceScreen() {
        PowerManager pm = getSystemService(PowerManager.class);
        if (pm != null && !pm.isInteractive()) {
            PowerManager.WakeLock screenLock = pm.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                    "HomeWally:WakeScreen"
            );
            screenLock.acquire(4000);
        }
        Intent wake = new Intent(this, MainActivity.class);
        wake.setAction(ACTION_WAKE_SCREEN);
        wake.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        try {
            startActivity(wake);
        } catch (Exception ignored) {
        }
    }

    private static void sleepQuietly(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ignored) {
        }
    }

    private synchronized void stopEverything() {
        stopRequested = true;
        running = false;
        if (worker != null) {
            worker.interrupt();
            try {
                worker.join(800);
            } catch (InterruptedException ignored) {
            }
            worker = null;
        }
        if (spotter != null) {
            spotter.release();
            spotter = null;
        }
        if (cpuLock != null && cpuLock.isHeld()) {
            cpuLock.release();
        }
    }

    @Override
    public void onDestroy() {
        stopEverything();
        super.onDestroy();
    }
}

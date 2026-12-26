package io.github.indigodev.homewally;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

import androidx.core.app.NotificationCompat;

/**
 * Optional foreground microphone service used ONLY when background room-sound wake during
 * true screen-off sleep (`keepCpuAwake`) is explicitly enabled. Standard "OK Wally" wake-word
 * listening runs directly inside WakeWordPlugin while HomeWally is in the foreground (no notification).
 */
public class WakeWordService extends Service {

    private static final String TAG = "HomeWallyWake";
    private static final String CHANNEL_ID = "homewally_wakeword";
    private static final int NOTIFICATION_ID = 4102;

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
    private static volatile WakeWordEngine activeEngine;

    public static void setListener(Listener l) {
        listener = l;
        WakeWordEngine eng = activeEngine;
        if (eng != null) eng.setListener(l);
    }

    public static void setPaused(boolean value) {
        WakeWordEngine eng = activeEngine;
        if (eng != null) eng.setPaused(value);
    }

    private WakeWordEngine engine;
    private PowerManager.WakeLock cpuLock;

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
            setPaused(intent.getBooleanExtra(EXTRA_PAUSED, false));
            return START_NOT_STICKY;
        }

        boolean wakeWordEnabled = intent.getBooleanExtra(EXTRA_WAKE_WORD, false);
        boolean soundMonitorEnabled = intent.getBooleanExtra(EXTRA_SOUND_MONITOR, false);
        boolean wakeOnSound = intent.getBooleanExtra(EXTRA_WAKE_ON_SOUND, false);
        float soundThreshold = intent.getFloatExtra(EXTRA_SOUND_THRESHOLD, 0.045f);
        boolean keepCpuAwake = intent.getBooleanExtra(EXTRA_KEEP_CPU_AWAKE, false);
        String testSessionId = intent.getStringExtra(EXTRA_TEST_SESSION_ID);

        if (!wakeWordEnabled && !soundMonitorEnabled) {
            // If launched via startForegroundService(), Android 8+ requires startForeground() before stopSelf().
            try {
                promoteToForeground(false);
            } catch (Throwable ignored) {
            }
            stopEverything();
            stopSelf();
            return START_NOT_STICKY;
        }

        try {
            promoteToForeground(wakeWordEnabled);
            syncCpuWakeLock(keepCpuAwake);
            if (engine == null) {
                engine = new WakeWordEngine(this, this::wakeDeviceScreen);
                activeEngine = engine;
            }
            engine.setListener(listener);
            if (!engine.configure(wakeWordEnabled, soundMonitorEnabled, wakeOnSound, soundThreshold, testSessionId)) {
                stopEverything();
                stopSelf();
            }
        } catch (Throwable t) {
            Log.e(TAG, "Failed to start WakeWordService", t);
            stopEverything();
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private void promoteToForeground(boolean wakeWordEnabled) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "HomeWally",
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
        String body = wakeWordEnabled ? "Listening for \"OK Wally\"" : "Room sound wake active";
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

    private synchronized void syncCpuWakeLock(boolean keepCpuAwake) {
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

    private synchronized void stopEverything() {
        if (engine != null) {
            engine.stop();
            if (activeEngine == engine) activeEngine = null;
            engine = null;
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

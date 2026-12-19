package io.github.indigodev.homewally;

import android.Manifest;
import android.app.KeyguardManager;
import android.content.Intent;
import android.os.Build;
import android.os.PowerManager;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Bridges offline "OK Wally" wake-word detection, room sound activity, Android Assistant launch
 * signals, and display dim/wake controls to the web app (src/native/wakeword.ts).
 *
 * By default (`keepCpuAwake = false`), wake-word & room sound detection run directly in the
 * foreground while HomeWally (including its photo-frame screensaver) is visible on an unlocked
 * display — requiring NO foreground service and NO persistent status-bar notification, and
 * releasing the microphone immediately on standby, lock, or app switch.
 */
@CapacitorPlugin(
        name = "WakeWord",
        permissions = {
                @Permission(alias = "microphone", strings = {Manifest.permission.RECORD_AUDIO})
        }
)
public class WakeWordPlugin extends Plugin {
    private volatile PluginCall requestedStart;
    private WakeWordEngine foregroundEngine;
    private WakeWordService.Listener sharedListener;

    private boolean activityResumed = true;
    private boolean fgConfigured = false;
    private boolean fgWakeWord = false;
    private boolean fgSoundMonitor = false;
    private boolean fgWakeOnSound = false;
    private float fgThreshold = 0.045f;
    private String fgTestSessionId = null;

    @Override
    public void load() {
        sharedListener = new WakeWordService.Listener() {
            @Override
            public void onWakeWord(String keyword) {
                JSObject data = new JSObject();
                data.put("keyword", keyword);
                notifyListeners("wakeword", data);
            }

            @Override
            public void onWakeWordTest(String sessionId, String status) {
                JSObject data = new JSObject();
                data.put("sessionId", sessionId);
                data.put("status", status);
                notifyListeners("wakewordTest", data);
            }

            @Override
            public void onSoundActivity(float level) {
                JSObject data = new JSObject();
                data.put("level", level);
                notifyListeners("soundActivity", data);
            }
        };
        WakeWordService.setListener(sharedListener);
        foregroundEngine = new WakeWordEngine(getContext(), this::undimCurrentWindow);
        foregroundEngine.setListener(sharedListener);
    }

    @PluginMethod
    public void consumePendingAssist(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("assist", MainActivity.consumePendingAssistLaunch());
        call.resolve(ret);
    }

    @PluginMethod
    public void start(PluginCall call) {
        requestedStart = call;
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "onMicPermission");
            return;
        }
        startWithConfig(call);
    }

    @PermissionCallback
    private void onMicPermission(PluginCall call) {
        if (requestedStart != call) {
            call.reject("Microphone request no longer active", "START_FAILED");
            return;
        }
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestedStart = null;
            call.reject("Microphone permission denied", "PERMISSION_DENIED");
            return;
        }
        startWithConfig(call);
    }

    private void startWithConfig(PluginCall call) {
        requestedStart = null;
        boolean wakeWord = Boolean.TRUE.equals(call.getBoolean("wakeWord", false));
        boolean soundMonitor = Boolean.TRUE.equals(call.getBoolean("soundMonitor", false));
        boolean wakeOnSound = Boolean.TRUE.equals(call.getBoolean("wakeOnSound", false));
        boolean keepCpuAwake = Boolean.TRUE.equals(call.getBoolean("keepCpuAwake", false));
        Double threshold = call.getDouble("soundThreshold", 0.045);
        float thresh = threshold != null ? threshold.floatValue() : 0.045f;
        String testSessionId = call.getString("testSessionId");

        if (!wakeWord && !soundMonitor) {
            clearForegroundConfig();
            stopBackgroundService();
            call.resolve();
            return;
        }

        if (keepCpuAwake) {
            // Explicit background sound-wake while screen is off: delegate to foreground service.
            clearForegroundConfig();
            Intent intent = new Intent(getContext(), WakeWordService.class);
            intent.setAction(WakeWordService.ACTION_START);
            intent.putExtra(WakeWordService.EXTRA_WAKE_WORD, wakeWord);
            intent.putExtra(WakeWordService.EXTRA_TEST_SESSION_ID, testSessionId);
            intent.putExtra(WakeWordService.EXTRA_SOUND_MONITOR, soundMonitor);
            intent.putExtra(WakeWordService.EXTRA_WAKE_ON_SOUND, wakeOnSound);
            intent.putExtra(WakeWordService.EXTRA_KEEP_CPU_AWAKE, true);
            intent.putExtra(WakeWordService.EXTRA_SOUND_THRESHOLD, thresh);
            try {
                ContextCompat.startForegroundService(getContext(), intent);
                call.resolve();
            } catch (Exception e) {
                call.reject("Could not start wake-word service: " + e.getMessage(), "START_FAILED");
            }
            return;
        }

        // Default: pure foreground mode (no notification, automatically stops on standby/lock/background).
        stopBackgroundService();
        fgConfigured = true;
        fgWakeWord = wakeWord;
        fgSoundMonitor = soundMonitor;
        fgWakeOnSound = wakeOnSound;
        fgThreshold = thresh;
        fgTestSessionId = testSessionId;

        if (shouldRunForegroundNow()) {
            if (!foregroundEngine.configure(fgWakeWord, fgSoundMonitor, fgWakeOnSound, fgThreshold, fgTestSessionId)) {
                call.reject("Could not start foreground wake-word engine", "START_FAILED");
                return;
            }
        } else if (foregroundEngine != null) {
            foregroundEngine.stop();
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        requestedStart = null;
        clearForegroundConfig();
        stopBackgroundService();
        call.resolve();
    }

    private void clearForegroundConfig() {
        fgConfigured = false;
        fgWakeWord = false;
        fgSoundMonitor = false;
        fgWakeOnSound = false;
        fgTestSessionId = null;
        if (foregroundEngine != null) foregroundEngine.stop();
    }

    private void stopBackgroundService() {
        if (getContext() == null) return;
        try {
            getContext().stopService(new Intent(getContext(), WakeWordService.class));
        } catch (Exception ignored) {
        }
    }

    private boolean shouldRunForegroundNow() {
        if (!fgConfigured || !activityResumed || foregroundEngine == null) return false;
        PowerManager pm = getContext() != null ? getContext().getSystemService(PowerManager.class) : null;
        if (pm != null && !pm.isInteractive()) return false;
        KeyguardManager km = getContext() != null ? getContext().getSystemService(KeyguardManager.class) : null;
        return km == null || !km.isKeyguardLocked();
    }

    private void undimCurrentWindow() {
        if (getActivity() == null) return;
        getActivity().runOnUiThread(() -> {
            if (getActivity() == null) return;
            Window w = getActivity().getWindow();
            if (w != null) {
                WindowManager.LayoutParams lp = w.getAttributes();
                if (lp.screenBrightness >= 0f) {
                    lp.screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
                    w.setAttributes(lp);
                }
            }
        });
    }

    @PluginMethod
    public void setPaused(PluginCall call) {
        boolean paused = Boolean.TRUE.equals(call.getBoolean("paused", false));
        if (foregroundEngine != null) foregroundEngine.setPaused(paused);
        WakeWordService.setPaused(paused);
        call.resolve();
    }

    @PluginMethod
    public void setScreenDim(PluginCall call) {
        boolean dim = Boolean.TRUE.equals(call.getBoolean("dim", false));
        if (getActivity() == null) {
            call.resolve();
            return;
        }
        getActivity().runOnUiThread(() -> {
            Window w = getActivity() != null ? getActivity().getWindow() : null;
            if (w != null) {
                WindowManager.LayoutParams lp = w.getAttributes();
                lp.screenBrightness = dim ? 0.01f : WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
                w.setAttributes(lp);
            }
            call.resolve();
        });
    }

    @PluginMethod
    @SuppressWarnings("deprecation")
    public void wakeScreen(PluginCall call) {
        PowerManager pm = getContext().getSystemService(PowerManager.class);
        if (pm != null) {
            PowerManager.WakeLock wl = pm.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                            | PowerManager.ACQUIRE_CAUSES_WAKEUP
                            | PowerManager.ON_AFTER_RELEASE,
                    "HomeWally:ManualWake"
            );
            wl.acquire(3000);
        }
        if (getActivity() == null) {
            call.resolve();
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (getActivity() == null) {
                call.resolve();
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                getActivity().setTurnScreenOn(true);
                getActivity().setShowWhenLocked(true);
            }
            Window w = getActivity().getWindow();
            if (w != null) {
                WindowManager.LayoutParams lp = w.getAttributes();
                lp.screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
                w.setAttributes(lp);
            }
            call.resolve();
        });
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        activityResumed = true;
        if (shouldRunForegroundNow()) {
            foregroundEngine.configure(fgWakeWord, fgSoundMonitor, fgWakeOnSound, fgThreshold, fgTestSessionId);
        }
    }

    @Override
    protected void handleOnPause() {
        activityResumed = false;
        if (foregroundEngine != null) {
            foregroundEngine.stop();
        }
        super.handleOnPause();
    }

    @Override
    protected void handleOnDestroy() {
        clearForegroundConfig();
        WakeWordService.setListener(null);
        super.handleOnDestroy();
    }
}

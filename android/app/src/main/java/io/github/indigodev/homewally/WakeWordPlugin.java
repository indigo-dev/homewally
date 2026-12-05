package io.github.indigodev.homewally;

import android.Manifest;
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
 * Bridges offline "Hey Wally" wake-word detection, room sound activity, and display dim/wake
 * controls to the web app (src/native/wakeword.ts).
 */
@CapacitorPlugin(
        name = "WakeWord",
        permissions = {
                @Permission(alias = "microphone", strings = {Manifest.permission.RECORD_AUDIO})
        }
)
public class WakeWordPlugin extends Plugin {
    private volatile PluginCall requestedStart;

    @Override
    public void load() {
        WakeWordService.setListener(new WakeWordService.Listener() {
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
        });
    }

    @PluginMethod
    public void start(PluginCall call) {
        requestedStart = call;
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "onMicPermission");
            return;
        }
        startServiceWith(call);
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
        startServiceWith(call);
    }

    private void startServiceWith(PluginCall call) {
        requestedStart = null;
        boolean wakeWord = Boolean.TRUE.equals(call.getBoolean("wakeWord", false));
        boolean soundMonitor = Boolean.TRUE.equals(call.getBoolean("soundMonitor", false));
        boolean wakeOnSound = Boolean.TRUE.equals(call.getBoolean("wakeOnSound", false));
        boolean keepCpuAwake = Boolean.TRUE.equals(call.getBoolean("keepCpuAwake", false));
        Double threshold = call.getDouble("soundThreshold", 0.045);

        if (!wakeWord && !soundMonitor) {
            stopService();
            call.resolve();
            return;
        }

        Intent intent = new Intent(getContext(), WakeWordService.class);
        intent.setAction(WakeWordService.ACTION_START);
        intent.putExtra(WakeWordService.EXTRA_WAKE_WORD, wakeWord);
        intent.putExtra(WakeWordService.EXTRA_TEST_SESSION_ID, call.getString("testSessionId"));
        intent.putExtra(WakeWordService.EXTRA_SOUND_MONITOR, soundMonitor);
        intent.putExtra(WakeWordService.EXTRA_WAKE_ON_SOUND, wakeOnSound);
        intent.putExtra(WakeWordService.EXTRA_KEEP_CPU_AWAKE, keepCpuAwake);
        intent.putExtra(WakeWordService.EXTRA_SOUND_THRESHOLD, threshold != null ? threshold.floatValue() : 0.045f);
        try {
            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not start wake-word service: " + e.getMessage(), "START_FAILED");
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        requestedStart = null;
        stopService();
        call.resolve();
    }

    private void stopService() {
        if (getContext() == null) return;
        try {
            getContext().stopService(new Intent(getContext(), WakeWordService.class));
        } catch (Exception ignored) {
        }
    }

    @PluginMethod
    public void setPaused(PluginCall call) {
        boolean paused = Boolean.TRUE.equals(call.getBoolean("paused", false));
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
            // Acquire unconditionally (even while pm.isInteractive() is still true): Android dims
            // the screen ~10s before sleep, and ON_AFTER_RELEASE resets the system user-activity timer.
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
    protected void handleOnDestroy() {
        WakeWordService.setListener(null);
        super.handleOnDestroy();
    }
}

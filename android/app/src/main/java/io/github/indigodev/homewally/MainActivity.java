package io.github.indigodev.homewally;

import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final long HOME_PAUSE_WINDOW_MS = 400L;

    private boolean isResumed = false;
    private boolean inForeground = false;
    private long pausedAtMs = 0L;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppLauncherPlugin.class);
        registerPlugin(SpeechPlugin.class);
        registerPlugin(WakeWordPlugin.class);
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setNavigationBarContrastEnforced(false);
        }
        // Apply persisted status-bar visibility and dark splash bar icons BEFORE WebView paints frame 1
        // so the loading screen never jumps or flickers at the bottom when React mounts.
        SharedPreferences uiPrefs = getSharedPreferences("homewally_ui", MODE_PRIVATE);
        boolean hideStatusBar = uiPrefs.getBoolean("hide_status_bar", false);
        WindowInsetsControllerCompat insetsController = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(false);
            insetsController.setAppearanceLightNavigationBars(false);
            insetsController.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (hideStatusBar) {
                insetsController.hide(WindowInsetsCompat.Type.statusBars());
            }
        }
        applyWakeIntent(getIntent());

        // Prevent Android's floating text-selection toolbar from popping up on long-press of app tiles,
        // dashboard widgets, filter chips, or the voice button – while keeping copy/paste in text inputs.
        WebView initialWebView = getBridge() != null ? getBridge().getWebView() : null;
        if (initialWebView != null) {
            initialWebView.setBackgroundColor(ContextCompat.getColor(this, R.color.splash_background));
            initialWebView.setOnLongClickListener(v -> {
                WebView.HitTestResult hit = initialWebView.getHitTestResult();
                int type = hit != null ? hit.getType() : WebView.HitTestResult.UNKNOWN_TYPE;
                return type != WebView.HitTestResult.EDIT_TEXT_TYPE;
            });
        }

        // A launcher must never close on "back": the web app decides (close a dialog, back to the overview).
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else if (getBridge() != null) {
                    getBridge().triggerWindowJSEvent("homewallyback");
                }
            }
        });
    }

    /** Called right before launching another Android app so returning via Home never jumps to Dashboard. */
    public void onExternalAppLaunched() {
        isResumed = false;
        inForeground = false;
    }

    @Override
    public void onResume() {
        super.onResume();
        isResumed = true;
        inForeground = true;
    }

    @Override
    public void onPause() {
        isResumed = false;
        pausedAtMs = SystemClock.elapsedRealtime();
        super.onPause();
    }

    @Override
    public void onStop() {
        isResumed = false;
        inForeground = false;
        super.onStop();
    }

    @Override
    protected void onRestart() {
        // Android runs onRestart() -> onStart() -> onNewIntent() when returning from another app via Home.
        // Keeping inForeground false here ensures returning from another app restores the last open Wapp.
        isResumed = false;
        inForeground = false;
        super.onRestart();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        applyWakeIntent(intent);
        // Only jump to the Dashboard when Home is pressed while HomeWally is ALREADY the foreground activity.
        // Android either delivers onNewIntent while resumed or pauses immediately before it (< 400 ms);
        // returning from another app or Recents either went through onStop()/onRestart() or paused earlier.
        boolean homeIntent = intent != null && Intent.ACTION_MAIN.equals(intent.getAction()) && intent.hasCategory(Intent.CATEGORY_HOME);
        boolean alreadyInHomeWally =
                isResumed || (inForeground && (SystemClock.elapsedRealtime() - pausedAtMs) < HOME_PAUSE_WINDOW_MS);
        if (homeIntent && alreadyInHomeWally) {
            if (getBridge() != null) {
                getBridge().triggerWindowJSEvent("homewallyhome");
            }
        }
    }

    private void applyWakeIntent(Intent intent) {
        if (intent == null || !WakeWordService.ACTION_WAKE_SCREEN.equals(intent.getAction())) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setTurnScreenOn(true);
            setShowWhenLocked(true);
        }
    }
}

package io.github.indigodev.homewally;

import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private boolean isStarted = false;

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

    @Override
    public void onStart() {
        super.onStart();
        isStarted = true;
    }

    @Override
    public void onStop() {
        isStarted = false;
        super.onStop();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        applyWakeIntent(intent);
        // Only jump to the Dashboard when Home is pressed while HomeWally is ALREADY visible (started).
        // Android calls onPause() before onNewIntent() on singleTask activities, so onStart/onStop
        // reliably distinguishes "already in HomeWally" from "returning from another app".
        if (isStarted && intent != null && Intent.ACTION_MAIN.equals(intent.getAction()) && intent.hasCategory(Intent.CATEGORY_HOME)) {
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

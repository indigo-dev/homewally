package io.github.indigodev.homewally;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppLauncherPlugin.class);
        registerPlugin(SpeechPlugin.class);
        registerPlugin(WakeWordPlugin.class);
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setNavigationBarContrastEnforced(false);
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
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        applyWakeIntent(intent);
        // Like a real Android launcher: pressing Home while already in HomeWally returns to the Dashboard.
        if (intent != null && Intent.ACTION_MAIN.equals(intent.getAction()) && intent.hasCategory(Intent.CATEGORY_HOME)) {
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

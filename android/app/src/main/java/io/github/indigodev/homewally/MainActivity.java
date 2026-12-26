package io.github.indigodev.homewally;

import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "HomeWally";
    private static final long HOME_PAUSE_WINDOW_MS = 400L;
    private static final long RAPID_CRASH_WINDOW_MS = 15_000L;
    private static final int MAX_RAPID_RECOVERIES = 3;
    private static final int MAX_SHARED_TEXT_CHARS = 8192;

    static final String RECOVERY_PREFS = "homewally_recovery";
    static final String START_ON_DASHBOARD = "start_on_dashboard";

    private static long lastRenderRecoveryMs = 0L;
    private static int rapidRecoveryCount = 0;
    private static final AtomicBoolean pendingAssistLaunch = new AtomicBoolean(false);
    private static final AtomicReference<String> pendingSharedUrl = new AtomicReference<>(null);

    private boolean isResumed = false;
    private boolean inForeground = false;
    private long pausedAtMs = 0L;
    private boolean pendingHomeEvent = false;
    private boolean pendingAssistEvent = false;
    private boolean pendingShareEvent = false;
    private boolean renderRecoveryScheduled = false;

    static boolean consumePendingAssistLaunch() {
        return pendingAssistLaunch.getAndSet(false);
    }

    static String consumePendingSharedUrl() {
        return pendingSharedUrl.getAndSet(null);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppLauncherPlugin.class);
        registerPlugin(CalendarBridgePlugin.class);
        registerPlugin(ContactsPlugin.class);
        registerPlugin(HealthConnectPlugin.class);
        registerPlugin(NotificationsPlugin.class);
        registerPlugin(PhotoFolderPlugin.class);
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
        if (isAssistIntent(getIntent())) {
            pendingAssistLaunch.set(true);
        }
        String sharedUrl = extractSharedUrl(getIntent());
        if (sharedUrl != null) {
            pendingSharedUrl.set(sharedUrl);
        }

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

        // Recover cleanly when Android's sandboxed WebView renderer dies (e.g. 32-bit OOM / SIGTRAP)
        // instead of letting AwBrowserTerminator hard-crash the entire launcher process.
        if (getBridge() != null) {
            getBridge().addWebViewListener(new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                    if (renderRecoveryScheduled) return true;
                    renderRecoveryScheduled = true;
                    boolean didCrash = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && detail != null && detail.didCrash();
                    long now = SystemClock.elapsedRealtime();
                    if (now - lastRenderRecoveryMs < RAPID_CRASH_WINDOW_MS) {
                        rapidRecoveryCount++;
                    } else {
                        rapidRecoveryCount = 1;
                    }
                    lastRenderRecoveryMs = now;

                    getSharedPreferences(RECOVERY_PREFS, MODE_PRIVATE).edit().putBoolean(START_ON_DASHBOARD, true).commit();
                    Log.w(TAG, "WebView renderer lost (didCrash=" + didCrash + ", consecutive=" + rapidRecoveryCount + ")");
                    if (webView != null) {
                        ViewParent parent = webView.getParent();
                        if (parent instanceof ViewGroup) ((ViewGroup) parent).removeView(webView);
                        webView.destroy();
                    }
                    if (!isFinishing() && !isDestroyed()) {
                        if (rapidRecoveryCount > MAX_RAPID_RECOVERIES) {
                            android.widget.Button retry = new android.widget.Button(MainActivity.this);
                            retry.setText(R.string.recovery_retry);
                            retry.setOnClickListener(v -> {
                                rapidRecoveryCount = 0;
                                recreate();
                            });
                            setContentView(retry);
                        } else {
                            recreate();
                        }
                    }
                    return true;
                }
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
        pendingHomeEvent = false;
    }

    @Override
    public void onResume() {
        super.onResume();
        isResumed = true;
        inForeground = true;
        if (pendingHomeEvent) {
            pendingHomeEvent = false;
            dispatchHomeEvent();
        }
        if (pendingAssistEvent) {
            pendingAssistEvent = false;
            dispatchAssistEvent();
        }
        if (pendingShareEvent) {
            pendingShareEvent = false;
            dispatchShareEvent();
        }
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
        pendingHomeEvent = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setTurnScreenOn(false);
            setShowWhenLocked(false);
        }
        super.onStop();
    }

    @Override
    public void onRestart() {
        // Android runs onRestart() -> onStart() -> onNewIntent() when returning from another app via Home.
        // Keeping inForeground false here ensures returning from another app restores the last open Wapp.
        isResumed = false;
        inForeground = false;
        pendingHomeEvent = false;
        super.onRestart();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        applyWakeIntent(intent);
        if (isAssistIntent(intent)) {
            pendingAssistLaunch.set(false);
            if (isResumed) {
                dispatchAssistEvent();
            } else {
                pendingAssistEvent = true;
            }
            return;
        }
        String sharedUrl = extractSharedUrl(intent);
        if (sharedUrl != null) {
            pendingSharedUrl.set(sharedUrl);
            if (isResumed) {
                dispatchShareEvent();
            } else {
                pendingShareEvent = true;
            }
            return;
        }
        // Only jump to the Dashboard when Home is pressed while HomeWally is ALREADY the foreground activity.
        // Android either delivers onNewIntent while resumed or pauses immediately before it (< 400 ms);
        // returning from another app or Recents either went through onStop()/onRestart() or paused earlier.
        boolean homeIntent = intent != null && Intent.ACTION_MAIN.equals(intent.getAction()) && intent.hasCategory(Intent.CATEGORY_HOME);
        boolean alreadyInHomeWally =
                isResumed || (inForeground && (SystemClock.elapsedRealtime() - pausedAtMs) < HOME_PAUSE_WINDOW_MS);
        if (homeIntent && alreadyInHomeWally) {
            if (isResumed) {
                dispatchHomeEvent();
            } else {
                // Defer until onResume() so WebView is resumed and repaints the nav bar cleanly
                pendingHomeEvent = true;
            }
        }
    }

    private void dispatchHomeEvent() {
        if (getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        if (webView != null) {
            webView.post(() -> {
                if (getBridge() != null && !isFinishing() && !isDestroyed()) {
                    getBridge().triggerWindowJSEvent("homewallyhome");
                }
            });
        } else {
            getBridge().triggerWindowJSEvent("homewallyhome");
        }
    }

    private static boolean isAssistIntent(Intent intent) {
        return intent != null && Intent.ACTION_ASSIST.equals(intent.getAction());
    }

    private void dispatchAssistEvent() {
        if (getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        if (webView != null) {
            webView.post(() -> {
                if (getBridge() != null && !isFinishing() && !isDestroyed()) {
                    getBridge().triggerWindowJSEvent("homewallyassist");
                }
            });
        } else {
            getBridge().triggerWindowJSEvent("homewallyassist");
        }
    }

    private static String extractSharedUrl(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return null;
        CharSequence extra = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if (extra == null) return null;
        String text = extra.length() > MAX_SHARED_TEXT_CHARS ? extra.subSequence(0, MAX_SHARED_TEXT_CHARS).toString() : extra.toString();
        java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("https?://[^\\s<>\"'`]+", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(text);
        if (!matcher.find()) return null;
        String url = matcher.group().replaceAll("[),.;!?]+$", "");
        return url.isEmpty() ? null : url;
    }

    private void dispatchShareEvent() {
        if (getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        if (webView != null) {
            webView.post(() -> {
                if (getBridge() != null && !isFinishing() && !isDestroyed()) {
                    getBridge().triggerWindowJSEvent("homewallyshare");
                }
            });
        } else {
            getBridge().triggerWindowJSEvent("homewallyshare");
        }
    }

    private void applyWakeIntent(Intent intent) {
        if (intent == null || !WakeWordService.ACTION_WAKE_SCREEN.equals(intent.getAction())) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setTurnScreenOn(true);
        }
    }
}

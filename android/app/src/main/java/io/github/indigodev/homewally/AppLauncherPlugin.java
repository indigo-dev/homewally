package io.github.indigodev.homewally;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.role.RoleManager;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.ComponentName;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.content.res.Resources;
import android.graphics.drawable.AdaptiveIconDrawable;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Environment;
import android.os.StatFs;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.Display;
import android.view.Window;
import android.view.WindowManager;

import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * The launcher functions the web app needs: list the installed apps, start one, open the Android
 * settings, check whether HomeWally is the home app, and keep the screen on.
 * Counterpart in the web app: src/native/launcher.ts
 */
@CapacitorPlugin(name = "AppLauncher")
public class AppLauncherPlugin extends Plugin {

    private static final int ICON_PX = 128;
    private static final int MAX_ICON_PX = 512;
    private BroadcastReceiver packageReceiver;
    private BroadcastReceiver batteryReceiver;
    private int lastBatteryLevel = -1;
    private Boolean lastBatteryCharging = null;
    private boolean lastDark = false;
    private boolean lastHideStatusBar = false;
    private Boolean appliedHideStatusBar = null;
    private final AtomicBoolean saveInProgress = new AtomicBoolean();

    @PluginMethod
    public void consumeRecoveryStart(PluginCall call) {
        android.content.SharedPreferences prefs = getContext().getSharedPreferences(MainActivity.RECOVERY_PREFS, Context.MODE_PRIVATE);
        boolean pending = prefs.getBoolean(MainActivity.START_ON_DASHBOARD, false);
        if (pending) prefs.edit().remove(MainActivity.START_ON_DASHBOARD).apply();
        JSObject result = new JSObject();
        result.put("dashboard", pending);
        call.resolve(result);
    }

    @PluginMethod
    public void consumeSharedUrl(PluginCall call) {
        JSObject result = new JSObject();
        String url = MainActivity.consumePendingSharedUrl();
        if (url != null) result.put("url", url);
        call.resolve(result);
    }

    @Override
    public void load() {
        // tell the web app when apps are installed or removed, so its list stays current
        packageReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                notifyListeners("appsChanged", new JSObject());
            }
        };
        IntentFilter filter = new IntentFilter();
        filter.addAction(Intent.ACTION_PACKAGE_ADDED);
        filter.addAction(Intent.ACTION_PACKAGE_REMOVED);
        filter.addAction(Intent.ACTION_PACKAGE_FULLY_REMOVED);
        filter.addAction(Intent.ACTION_PACKAGE_CHANGED);
        filter.addDataScheme("package");
        ContextCompat.registerReceiver(getContext(), packageReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED);

        // live battery updates for the Android battery dashboard widget
        batteryReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                JSObject info = readBattery(intent);
                if (info == null) return;
                int level = info.optInt("level", -1);
                boolean charging = info.optBoolean("charging", false);
                if (level == lastBatteryLevel && lastBatteryCharging != null && lastBatteryCharging == charging) return;
                lastBatteryLevel = level;
                lastBatteryCharging = charging;
                notifyListeners("batteryChanged", info);
            }
        };
        ContextCompat.registerReceiver(
            getContext(),
            batteryReceiver,
            new IntentFilter(Intent.ACTION_BATTERY_CHANGED),
            ContextCompat.RECEIVER_NOT_EXPORTED
        );
    }

    @Override
    protected void handleOnDestroy() {
        if (packageReceiver != null) {
            try {
                getContext().unregisterReceiver(packageReceiver);
            } catch (IllegalArgumentException ignored) {
                // already unregistered
            }
            packageReceiver = null;
        }
        if (batteryReceiver != null) {
            try {
                getContext().unregisterReceiver(batteryReceiver);
            } catch (IllegalArgumentException ignored) {
                // already unregistered
            }
            batteryReceiver = null;
        }
    }

    /** All startable apps (except HomeWally itself) with name and icon as PNG data URL. */
    @PluginMethod
    public void getApps(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> infos = pm.queryIntentActivities(main, 0);
        String self = getContext().getPackageName();
        boolean withIcons = call.getBoolean("icons", true);
        JSArray apps = new JSArray();
        for (ResolveInfo ri : infos) {
            if (ri.activityInfo == null) continue;
            String pkg = ri.activityInfo.packageName;
            if (self.equals(pkg) || pkg.startsWith("io.github.indigodev.homewally")) continue;
            CharSequence labelSeq = ri.loadLabel(pm);
            String label = labelSeq != null ? labelSeq.toString() : pkg;
            if ("homewally".equalsIgnoreCase(label.trim())) continue;
            JSObject app = new JSObject();
            app.put("packageName", pkg);
            app.put("activity", ri.activityInfo.name);
            app.put("label", label);
            boolean isSystem = (ri.activityInfo.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
            app.put("system", isSystem);
            if (Build.VERSION.SDK_INT >= 26) {
                app.put("category", ri.activityInfo.applicationInfo.category);
            }
            if (withIcons) {
                try {
                    app.put("icon", toDataUrl(ri.loadIcon(pm)));
                } catch (Exception ignored) {
                    // no icon: the web app shows the first letter
                }
            }
            apps.put(app);
        }
        JSObject ret = new JSObject();
        ret.put("apps", apps);
        call.resolve(ret);
    }

    /** Starts an app; with `activity` exactly that entry, otherwise the app's default start screen. */
    @PluginMethod
    public void launch(PluginCall call) {
        String pkg = call.getString("packageName");
        if (pkg == null || pkg.isEmpty()) {
            call.reject("packageName fehlt");
            return;
        }
        if (pkg.equals(getContext().getPackageName())) {
            call.reject("Eigene App kann nicht gestartet werden");
            return;
        }
        Activity activityRef = getActivity();
        if (activityRef == null) {
            call.reject("Activity nicht verfügbar");
            return;
        }
        String activity = call.getString("activity");
        Intent intent;
        if (activity != null && !activity.isEmpty()) {
            intent = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClassName(pkg, activity);
        } else {
            intent = getContext().getPackageManager().getLaunchIntentForPackage(pkg);
        }
        if (intent == null) {
            call.reject("App ist nicht installiert");
            return;
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
        try {
            if (activityRef instanceof MainActivity) {
                ((MainActivity) activityRef).onExternalAppLaunched();
            }
            activityRef.startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("App lässt sich nicht starten", e);
        }
    }

    /** Opens Android's app info page for a specific package (including browser-installed PWAs / WebAPKs). */
    @PluginMethod
    public void openAppInfo(PluginCall call) {
        String pkg = call.getString("packageName");
        if (pkg == null || pkg.isEmpty()) {
            call.reject("packageName fehlt");
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity nicht verfügbar");
            return;
        }
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
            .setData(Uri.fromParts("package", pkg, null))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            if (activity instanceof MainActivity) {
                ((MainActivity) activity).onExternalAppLaunched();
            }
            activity.startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("App-Info lässt sich nicht öffnen", e);
        }
    }

    /** Opens Android's uninstall confirmation dialog for a package (including browser-installed PWAs / WebAPKs). */
    @PluginMethod
    public void uninstall(PluginCall call) {
        String pkg = call.getString("packageName");
        if (pkg == null || pkg.isEmpty()) {
            call.reject("packageName fehlt");
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity nicht verfügbar");
            return;
        }
        Uri pkgUri = Uri.fromParts("package", pkg, null);
        if (activity instanceof MainActivity) {
            ((MainActivity) activity).onExternalAppLaunched();
        }
        Intent deleteIntent = new Intent(Intent.ACTION_DELETE, pkgUri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            activity.startActivity(deleteIntent);
            call.resolve();
            return;
        } catch (ActivityNotFoundException ignored) {
            // fall through to ACTION_UNINSTALL_PACKAGE
        } catch (Exception e) {
            call.reject("Deinstallation lässt sich nicht starten", e);
            return;
        }
        try {
            @SuppressWarnings("deprecation")
            Intent uninstallIntent = new Intent(Intent.ACTION_UNINSTALL_PACKAGE, pkgUri)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(uninstallIntent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Deinstallation lässt sich nicht starten", e);
        }
    }

    /** Is HomeWally the current home app? */
    @PluginMethod
    public void isDefaultLauncher(PluginCall call) {
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        ResolveInfo ri = getContext().getPackageManager().resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY);
        boolean isDefault = ri != null && ri.activityInfo != null && getContext().getPackageName().equals(ri.activityInfo.packageName);
        JSObject ret = new JSObject();
        ret.put("value", isDefault);
        call.resolve(ret);
    }

    /** Is HomeWally the current Android digital assistant? */
    @PluginMethod
    public void isDefaultAssistant(PluginCall call) {
        boolean isDefault = false;
        String pkg = getContext().getPackageName();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                RoleManager rm = getContext().getSystemService(RoleManager.class);
                if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_ASSISTANT)) {
                    isDefault = rm.isRoleHeld(RoleManager.ROLE_ASSISTANT);
                }
            } catch (Exception ignored) {
                // fall back to secure setting / intent resolution below
            }
        }
        if (!isDefault) {
            try {
                String assist = Settings.Secure.getString(getContext().getContentResolver(), "assistant");
                if (assist != null && (assist.equals(pkg) || assist.startsWith(pkg + "/"))) {
                    isDefault = true;
                }
            } catch (Exception ignored) {
                // ignore restricted secure settings access
            }
        }
        if (!isDefault) {
            try {
                Intent assistIntent = new Intent(Intent.ACTION_ASSIST);
                ResolveInfo ri = getContext().getPackageManager().resolveActivity(assistIntent, PackageManager.MATCH_DEFAULT_ONLY);
                if (ri != null && ri.activityInfo != null && pkg.equals(ri.activityInfo.packageName)) {
                    isDefault = true;
                }
            } catch (Exception ignored) {
            }
        }
        JSObject ret = new JSObject();
        ret.put("value", isDefault);
        call.resolve(ret);
    }

    /** Opens the Android settings: `page` = "home", "app", "assistant" or the main page. */
    @PluginMethod
    public void openSettings(PluginCall call) {
        String page = call.getString("page", "");
        Intent intent;
        if ("home".equals(page)) {
            intent = new Intent(Settings.ACTION_HOME_SETTINGS);
        } else if ("app".equals(page)) {
            intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                .setData(android.net.Uri.fromParts("package", getContext().getPackageName(), null));
        } else if ("assistant".equals(page)) {
            intent = new Intent(Settings.ACTION_VOICE_INPUT_SETTINGS);
        } else {
            intent = new Intent(Settings.ACTION_SETTINGS);
        }
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity nicht verfügbar");
            return;
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (activity instanceof MainActivity) {
            ((MainActivity) activity).onExternalAppLaunched();
        }
        try {
            activity.startActivity(intent);
        } catch (Exception e) {
            if ("assistant".equals(page) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                try {
                    activity.startActivity(
                        new Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    );
                    call.resolve();
                    return;
                } catch (Exception ignored) {
                    // fall through to main settings
                }
            }
            // some devices have no specialized settings page: fall back to the main settings
            activity.startActivity(new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }
        call.resolve();
    }

    /** Keeps the screen on while HomeWally is in front (replaces the browser's Wake Lock). */
    @PluginMethod
    public void setKeepAwake(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        boolean enabled = call.getBoolean("enabled", false);
        activity.runOnUiThread(() -> {
            if (activity.isFinishing() || activity.isDestroyed()) {
                call.resolve();
                return;
            }
            if (enabled) activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    /** Current battery level, charging state, optional remaining charge time and temperature. */
    @PluginMethod
    public void getBattery(PluginCall call) {
        Intent intent = getContext().registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        JSObject info = readBattery(intent);
        if (info == null) {
            call.reject("Akkustatus nicht verfügbar");
            return;
        }
        call.resolve(info);
    }

    private JSObject readBattery(Intent intent) {
        if (intent == null) return null;
        int rawLevel = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
        int scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
        if (rawLevel < 0 || scale <= 0) return null;
        int pct = Math.max(0, Math.min(100, Math.round((rawLevel * 100f) / scale)));
        int status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
        int plugged = intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
        boolean full = status == BatteryManager.BATTERY_STATUS_FULL || pct >= 100;
        boolean charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL || plugged != 0;

        JSObject ret = new JSObject();
        ret.put("level", pct);
        ret.put("charging", charging);
        ret.put("full", full);

        int tempTenths = intent.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1);
        if (tempTenths > 0) ret.put("tempC", Math.round(tempTenths) / 10.0);

        if (charging && !full && Build.VERSION.SDK_INT >= 28) {
            try {
                BatteryManager bm = (BatteryManager) getContext().getSystemService(Context.BATTERY_SERVICE);
                if (bm != null) {
                    long ms = bm.computeChargeTimeRemaining();
                    if (ms > 0) ret.put("chargeTimeMin", Math.max(1, Math.round(ms / 60000.0)));
                }
            } catch (Exception ignored) {
                // optional on some devices
            }
        }
        return ret;
    }

    /** Hardware, OS, memory, storage, display & uptime details for the Android Device Info dialog. */
    @PluginMethod
    public void getDeviceInfo(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "");
        ret.put("model", Build.MODEL != null ? Build.MODEL : "");
        ret.put("device", Build.DEVICE != null ? Build.DEVICE : "");
        ret.put("androidVersion", Build.VERSION.RELEASE != null ? Build.VERSION.RELEASE : "");
        ret.put("sdkInt", Build.VERSION.SDK_INT);
        if (Build.VERSION.SDK_INT >= 23 && Build.VERSION.SECURITY_PATCH != null) {
            ret.put("securityPatch", Build.VERSION.SECURITY_PATCH);
        }
        ret.put("hardware", Build.HARDWARE != null ? Build.HARDWARE : "");
        if (Build.VERSION.SDK_INT >= 31 && Build.SOC_MODEL != null && !Build.SOC_MODEL.isEmpty()) {
            ret.put("socModel", Build.SOC_MODEL);
        }
        ret.put("cpuCores", Runtime.getRuntime().availableProcessors());
        if (Build.SUPPORTED_ABIS != null && Build.SUPPORTED_ABIS.length > 0) {
            ret.put("abi", Build.SUPPORTED_ABIS[0]);
        }
        ret.put("uptimeMs", SystemClock.elapsedRealtime());

        try {
            ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
            if (am != null) {
                ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                am.getMemoryInfo(mi);
                ret.put("ramTotalMb", Math.round(mi.totalMem / (1024.0 * 1024.0)));
                ret.put("ramAvailMb", Math.round(mi.availMem / (1024.0 * 1024.0)));
            }
        } catch (Exception ignored) {
            // optional
        }

        try {
            StatFs stat = new StatFs(Environment.getDataDirectory().getPath());
            double totalGb = (stat.getBlockCountLong() * (double) stat.getBlockSizeLong()) / (1024.0 * 1024.0 * 1024.0);
            double availGb = (stat.getAvailableBlocksLong() * (double) stat.getBlockSizeLong()) / (1024.0 * 1024.0 * 1024.0);
            ret.put("storageTotalGb", Math.round(totalGb * 10.0) / 10.0);
            ret.put("storageAvailGb", Math.round(availGb * 10.0) / 10.0);
        } catch (Exception ignored) {
            // optional
        }

        try {
            DisplayMetrics dm = getContext().getResources().getDisplayMetrics();
            ret.put("screenWidthPx", dm.widthPixels);
            ret.put("screenHeightPx", dm.heightPixels);
            ret.put("densityDpi", dm.densityDpi);
            if (getActivity() != null && getActivity().getWindowManager() != null) {
                Display disp = getActivity().getWindowManager().getDefaultDisplay();
                if (disp != null) {
                    ret.put("refreshRateHz", Math.round(disp.getRefreshRate()));
                }
            }
        } catch (Exception ignored) {
            // optional
        }

        call.resolve(ret);
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (lastHideStatusBar && getActivity() != null) {
            getActivity().runOnUiThread(() -> applySystemBars(lastDark, true, true));
        }
    }

    /** Matches Android's status & navigation bar icon contrast and optional status bar visibility. */
    @PluginMethod
    public void setSystemBars(PluginCall call) {
        boolean dark = call.getBoolean("dark", false);
        boolean hideStatusBar = call.getBoolean("hideStatusBar", false);
        lastDark = dark;
        lastHideStatusBar = hideStatusBar;
        if (getContext() != null) {
            android.content.SharedPreferences prefs = getContext().getSharedPreferences("homewally_ui", Context.MODE_PRIVATE);
            if (appliedHideStatusBar == null) {
                appliedHideStatusBar = prefs.getBoolean("hide_status_bar", false);
            }
            prefs.edit().putBoolean("hide_status_bar", hideStatusBar).apply();
        }
        getActivity().runOnUiThread(() -> {
            applySystemBars(dark, hideStatusBar, false);
            call.resolve();
        });
    }

    private void applySystemBars(boolean dark, boolean hideStatusBar, boolean forceVisibility) {
        if (getActivity() == null) return;
        Window window = getActivity().getWindow();
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(!dark);
            controller.setAppearanceLightNavigationBars(!dark);
            controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            // MainActivity.onCreate already applied the persisted state before frame 1; avoid redundant
            // show()/hide() calls during boot that trigger an unnecessary WindowInsets relayout jump.
            if (forceVisibility || appliedHideStatusBar == null || appliedHideStatusBar != hideStatusBar) {
                appliedHideStatusBar = hideStatusBar;
                if (hideStatusBar) {
                    controller.hide(WindowInsetsCompat.Type.statusBars());
                } else {
                    controller.show(WindowInsetsCompat.Type.statusBars());
                }
            }
        }
    }

    /**
     * One app's icon in the best resolution the app ships: the drawable for the highest screen density
     * (xxxhdpi), drawn at its full size â€“ 432 px for adaptive icons (108 dp Ã— 4), at most 512 px.
     * For the 1Ã—1 app tiles on the dashboard.
     */
    @PluginMethod
    public void getAppIcon(PluginCall call) {
        String pkg = call.getString("packageName");
        if (pkg == null || pkg.isEmpty()) {
            call.reject("packageName fehlt");
            return;
        }
        String activity = call.getString("activity");
        PackageManager pm = getContext().getPackageManager();
        Drawable icon = null;
        try {
            ActivityInfo ai = null;
            if (activity != null && !activity.isEmpty()) {
                ai = pm.getActivityInfo(new ComponentName(pkg, activity), 0);
            }
            ApplicationInfo app = pm.getApplicationInfo(pkg, 0);
            int res = ai != null && ai.getIconResource() != 0 ? ai.getIconResource() : app.icon;
            if (res != 0) {
                Resources r = pm.getResourcesForApplication(app);
                icon = r.getDrawableForDensity(res, DisplayMetrics.DENSITY_XXXHIGH, null);
            }
            if (icon == null) icon = ai != null ? ai.loadIcon(pm) : app.loadIcon(pm);
        } catch (Exception e) {
            call.reject("App ist nicht installiert", e);
            return;
        }
        int px = icon.getIntrinsicWidth();
        if (Build.VERSION.SDK_INT >= 26 && icon instanceof AdaptiveIconDrawable) px = 432;
        px = Math.max(ICON_PX, Math.min(MAX_ICON_PX, px > 0 ? px : MAX_ICON_PX));
        JSObject ret = new JSObject();
        ret.put("icon", toDataUrl(icon, px));
        ret.put("size", px);
        call.resolve(ret);
    }



    /** Saves UTF-8 text to a local or cloud document selected in Android's system picker. */
    @PluginMethod
    public void saveTextFile(PluginCall call) {
        if (!saveInProgress.compareAndSet(false, true)) {
            call.reject("A document save is already in progress");
            return;
        }
        String filename = call.getString("filename", "homewally-backup.json");
        String mimeType = call.getString("mimeType", "application/json");

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType);
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        intent.putExtra(Intent.EXTRA_LOCAL_ONLY, false);
        try {
            startActivityForResult(call, intent, "onSaveTextFileResult");
        } catch (ActivityNotFoundException | SecurityException e) {
            saveInProgress.set(false);
            call.reject("Could not open the document picker", e);
        }
    }

    @ActivityCallback
    private void onSaveTextFileResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            saveInProgress.set(false);
            return;
        }
        if (result.getResultCode() != Activity.RESULT_OK) {
            saveInProgress.set(false);
            JSObject ret = new JSObject();
            ret.put("saved", false);
            call.resolve(ret);
            return;
        }
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (uri == null) {
            saveInProgress.set(false);
            call.reject("No document was selected");
            return;
        }
        getBridge().execute(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri)) {
                if (out == null) throw new IOException("Document provider did not open a stream");
                out.write(call.getString("content", "").getBytes(StandardCharsets.UTF_8));
            } catch (IOException | SecurityException e) {
                call.reject("Could not write the selected document", e);
                return;
            } finally {
                saveInProgress.set(false);
            }
            JSObject ret = new JSObject();
            ret.put("saved", true);
            call.resolve(ret);
        });
    }


    private static String toDataUrl(Drawable icon) {
        return toDataUrl(icon, ICON_PX);
    }

    private static String toDataUrl(Drawable icon, int px) {
        Bitmap bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888);
        try {
            Canvas canvas = new Canvas(bmp);
            icon.setBounds(0, 0, px, px);
            icon.draw(canvas);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            if (Build.VERSION.SDK_INT >= 30) {
                bmp.compress(Bitmap.CompressFormat.WEBP_LOSSY, 85, out);
            } else {
                bmp.compress(Bitmap.CompressFormat.PNG, 100, out);
            }
            String mime = Build.VERSION.SDK_INT >= 30 ? "image/webp" : "image/png";
            return "data:" + mime + ";base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } finally {
            bmp.recycle();
        }
    }
}

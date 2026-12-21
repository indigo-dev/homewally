package io.github.indigodev.homewally;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/**
 * Schedules and cancels OS-local Android notifications via AlarmManager without third-party push services.
 * Counterpart in web app: src/native/notifications.ts
 */
@CapacitorPlugin(
    name = "LocalNotificationsBridge",
    permissions = {
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications")
    }
)
public class NotificationsPlugin extends Plugin {

    private static final String PREFS = "homewally_local_alarms";
    private static final String KEY_IDS = "scheduled_ids";

    @PluginMethod
    public void syncSchedule(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsPermissionCallback");
            return;
        }
        applySchedule(call);
    }

    @PermissionCallback
    private void notificationsPermissionCallback(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getPermissionState("notifications") != PermissionState.GRANTED) {
            call.reject("permission_denied");
            return;
        }
        applySchedule(call);
    }

    @PluginMethod
    public void clearAll(PluginCall call) {
        cancelExisting();
        JSObject res = new JSObject();
        res.put("cleared", true);
        call.resolve(res);
    }

    private void cancelExisting() {
        Context ctx = getContext();
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Set<String> prev = prefs.getStringSet(KEY_IDS, null);
        if (am != null && prev != null) {
            for (String s : prev) {
                try {
                    int id = Integer.parseInt(s);
                    Intent i = new Intent(ctx, ReminderAlarmReceiver.class);
                    PendingIntent pi = PendingIntent.getBroadcast(
                        ctx,
                        id,
                        i,
                        PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
                    );
                    if (pi != null) {
                        am.cancel(pi);
                        pi.cancel();
                    }
                } catch (Exception ignored) {
                    // ignore malformed stored id
                }
            }
        }
        prefs.edit().remove(KEY_IDS).apply();
    }

    private void applySchedule(PluginCall call) {
        cancelExisting();
        Context ctx = getContext();
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        if (am == null) {
            call.reject("alarm_manager_unavailable");
            return;
        }

        JSArray items = call.getArray("items");
        Set<String> activeIds = new HashSet<>();
        long now = System.currentTimeMillis();
        int scheduled = 0;

        if (items != null) {
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) continue;
                int id = item.optInt("id", 0);
                long triggerAtMs = item.optLong("triggerAtMs", 0L);
                String title = item.optString("title", "").trim();
                String body = item.optString("body", "").trim();
                if (id <= 0 || triggerAtMs <= now || title.isEmpty()) continue;

                Intent intent = new Intent(ctx, ReminderAlarmReceiver.class);
                intent.putExtra(ReminderAlarmReceiver.EXTRA_ID, id);
                intent.putExtra(ReminderAlarmReceiver.EXTRA_TITLE, title);
                intent.putExtra(ReminderAlarmReceiver.EXTRA_BODY, body);

                PendingIntent pi = PendingIntent.getBroadcast(
                    ctx,
                    id,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                }
                activeIds.add(String.valueOf(id));
                scheduled++;
            }
        }

        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putStringSet(KEY_IDS, activeIds).apply();
        JSObject res = new JSObject();
        res.put("scheduled", scheduled);
        call.resolve(res);
    }
}

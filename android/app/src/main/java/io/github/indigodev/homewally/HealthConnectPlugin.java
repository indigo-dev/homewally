package io.github.indigodev.homewally;

import android.os.Build;

import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Reads workouts (ExerciseSessionRecord), weight (WeightRecord), and body fat (BodyFatRecord)
 * from Android 14+ platform Health Connect (covering Garmin, Samsung Health, Polar, Strava,
 * Google Fit, Withings, Renpho, etc. through one OS API).
 * Counterpart in web app: src/native/healthConnect.ts
 */
@CapacitorPlugin(
    name = "HealthConnectBridge",
    permissions = {
        @Permission(
            strings = {
                "android.permission.health.READ_EXERCISE",
                "android.permission.health.READ_WEIGHT",
                "android.permission.health.READ_BODY_FAT"
            },
            alias = "health"
        )
    }
)
public class HealthConnectPlugin extends Plugin {

    @PluginMethod
    public void syncTraining(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            call.reject("requires_android_14");
            return;
        }
        if (getPermissionState("health") != PermissionState.GRANTED) {
            requestPermissionForAlias("health", call, "healthPermissionCallback");
            return;
        }
        readAll(call);
    }

    @PermissionCallback
    private void healthPermissionCallback(PluginCall call) {
        if (getPermissionState("health") != PermissionState.GRANTED) {
            call.reject("permission_denied");
            return;
        }
        readAll(call);
    }

    private void readAll(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            call.reject("requires_android_14");
            return;
        }
        Integer rawDays = call.getInt("days", 30);
        int days = Math.max(1, Math.min(90, rawDays != null ? rawDays : 30));
        HealthConnectApi34.readAll(getContext(), call, days);
    }
}

package io.github.indigodev.homewally;

import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.ReadRecordsRequestUsingTimeRangeFilter;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.BodyFatRecord;
import android.health.connect.datatypes.ExerciseSessionRecord;
import android.health.connect.datatypes.ExerciseSessionType;
import android.health.connect.datatypes.WeightRecord;
import android.os.Build;
import android.os.OutcomeReceiver;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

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

    private final Executor executor = Executors.newSingleThreadExecutor();
    private static final DateTimeFormatter YMD = DateTimeFormatter.ofPattern("yyyy-MM-dd");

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
        int days = Math.max(1, Math.min(90, call.getInt("days", 30)));
        HealthConnectManager mgr = getContext().getSystemService(HealthConnectManager.class);
        if (mgr == null) {
            call.reject("health_connect_unavailable");
            return;
        }

        executor.execute(() -> {
            try {
                Instant end = Instant.now();
                Instant start = end.minus(Duration.ofDays(days));
                TimeInstantRangeFilter range = new TimeInstantRangeFilter.Builder()
                    .setStartTime(start)
                    .setEndTime(end)
                    .build();

                ZoneId zone = ZoneId.systemDefault();
                JSArray workouts = new JSArray();
                ReadRecordsResponse<ExerciseSessionRecord> exRes = readSync(mgr, ExerciseSessionRecord.class, range);
                if (exRes != null) {
                    for (ExerciseSessionRecord rec : exRes.getRecords()) {
                        long mins = Math.max(1, Duration.between(rec.getStartTime(), rec.getEndTime()).toMinutes());
                        CharSequence rawTitle = rec.getTitle();
                        String title = rawTitle != null && rawTitle.length() > 0 ? rawTitle.toString().trim() : defaultTitleForType(rec.getExerciseType());
                        JSObject obj = new JSObject();
                        obj.put("externalId", rec.getMetadata().getId());
                        obj.put("date", YMD.format(rec.getStartTime().atZone(zone)));
                        obj.put("title", title);
                        obj.put("category", mapCategory(rec.getExerciseType()));
                        obj.put("durationMin", Math.min(360, mins));
                        obj.put("loggedAt", rec.getEndTime().toEpochMilli());
                        workouts.put(obj);
                    }
                }

                Map<String, Double> weightByDay = new HashMap<>();
                ReadRecordsResponse<WeightRecord> wRes = readSync(mgr, WeightRecord.class, range);
                if (wRes != null) {
                    for (WeightRecord rec : wRes.getRecords()) {
                        String day = YMD.format(rec.getTime().atZone(zone));
                        weightByDay.put(day, Math.round(rec.getWeight().getInGrams() / 100.0) / 10.0);
                    }
                }

                Map<String, Double> bfByDay = new HashMap<>();
                ReadRecordsResponse<BodyFatRecord> bfRes = readSync(mgr, BodyFatRecord.class, range);
                if (bfRes != null) {
                    for (BodyFatRecord rec : bfRes.getRecords()) {
                        String day = YMD.format(rec.getTime().atZone(zone));
                        bfByDay.put(day, Math.round(rec.getPercentage().getValue() * 10.0) / 10.0);
                    }
                }

                JSArray weights = new JSArray();
                for (Map.Entry<String, Double> entry : weightByDay.entrySet()) {
                    JSObject w = new JSObject();
                    w.put("date", entry.getKey());
                    w.put("kg", entry.getValue());
                    Double bf = bfByDay.get(entry.getKey());
                    if (bf != null) w.put("bodyFatPct", bf);
                    weights.put(w);
                }

                JSObject result = new JSObject();
                result.put("workouts", workouts);
                result.put("weights", weights);
                call.resolve(result);
            } catch (Exception e) {
                call.reject("health_connect_read_failed", e);
            }
        });
    }

    private <T extends android.health.connect.datatypes.Record> ReadRecordsResponse<T> readSync(
        HealthConnectManager mgr,
        Class<T> clazz,
        TimeInstantRangeFilter range
    ) throws InterruptedException {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return null;
        ReadRecordsRequestUsingTimeRangeFilter<T> req = new ReadRecordsRequestUsingTimeRangeFilter.Builder<>(clazz, range).build();
        CountDownLatch latch = new CountDownLatch(1);
        AtomicReference<ReadRecordsResponse<T>> ref = new AtomicReference<>();
        mgr.readRecords(req, executor, new OutcomeReceiver<ReadRecordsResponse<T>, HealthConnectException>() {
            @Override
            public void onResult(ReadRecordsResponse<T> result) {
                ref.set(result);
                latch.countDown();
            }

            @Override
            public void onError(HealthConnectException error) {
                latch.countDown();
            }
        });
        latch.await(12, TimeUnit.SECONDS);
        return ref.get();
    }

    private static String mapCategory(int type) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return "sport";
        switch (type) {
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_STRENGTH_TRAINING:
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_WEIGHTLIFTING:
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_CALISTHENICS:
                return "strength";
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_RUNNING:
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_RUNNING_TREADMILL:
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_BIKING:
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_BIKING_STATIONARY:
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_SWIMMING_POOL:
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_SWIMMING_OPEN_WATER:
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_WALKING:
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_HIKING:
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_ROWING_MACHINE:
                return "cardio";
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_YOGA:
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_PILATES:
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_STRETCHING:
                return "mobility";
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING:
            case ExerciseSessionType.EXERCISE_SESSION_TYPE_BOOT_CAMP:
                return "hiit";
            default:
                return "sport";
        }
    }

    private static String defaultTitleForType(int type) {
        String cat = mapCategory(type);
        switch (cat) {
            case "strength": return "Strength";
            case "cardio": return "Cardio";
            case "mobility": return "Mobility";
            case "hiit": return "HIIT";
            default: return "Workout";
        }
    }
}

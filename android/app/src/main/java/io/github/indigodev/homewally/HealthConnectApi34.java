package io.github.indigodev.homewally;

import android.content.Context;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.BodyFatRecord;
import android.health.connect.datatypes.ExerciseSessionRecord;
import android.health.connect.datatypes.ExerciseSessionType;
import android.health.connect.datatypes.Record;
import android.health.connect.datatypes.WeightRecord;
import android.os.Build;
import android.os.OutcomeReceiver;

import androidx.annotation.RequiresApi;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;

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
 * Isolated Android 14+ (API 34) Health Connect reader so HealthConnectPlugin can be registered
 * safely via reflection on Android 7–13 without NoClassDefFoundError.
 */
@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
final class HealthConnectApi34 {

    private static final Executor WORKER_EXECUTOR = Executors.newSingleThreadExecutor();
    private static final Executor CALLBACK_EXECUTOR = Executors.newSingleThreadExecutor();

    private HealthConnectApi34() {}

    static void readAll(Context context, PluginCall call, int days) {
        HealthConnectManager mgr = context.getSystemService(HealthConnectManager.class);
        if (mgr == null) {
            call.reject("health_connect_unavailable");
            return;
        }

        WORKER_EXECUTOR.execute(() -> {
            try {
                DateTimeFormatter ymd = DateTimeFormatter.ofPattern("yyyy-MM-dd");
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
                        String title =
                            rawTitle != null && rawTitle.length() > 0
                                ? rawTitle.toString().trim()
                                : defaultTitleForType(rec.getExerciseType());
                        JSObject obj = new JSObject();
                        obj.put("externalId", rec.getMetadata().getId());
                        obj.put("date", ymd.format(rec.getStartTime().atZone(zone)));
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
                        String day = ymd.format(rec.getTime().atZone(zone));
                        weightByDay.put(day, Math.round(rec.getWeight().getInGrams() / 100.0) / 10.0);
                    }
                }

                Map<String, Double> bfByDay = new HashMap<>();
                ReadRecordsResponse<BodyFatRecord> bfRes = readSync(mgr, BodyFatRecord.class, range);
                if (bfRes != null) {
                    for (BodyFatRecord rec : bfRes.getRecords()) {
                        String day = ymd.format(rec.getTime().atZone(zone));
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

    private static <T extends Record> ReadRecordsResponse<T> readSync(
        HealthConnectManager mgr,
        Class<T> clazz,
        TimeInstantRangeFilter range
    ) throws InterruptedException {
        ReadRecordsRequestUsingFilters<T> req = new ReadRecordsRequestUsingFilters.Builder<>(clazz)
            .setTimeRangeFilter(range)
            .build();
        CountDownLatch latch = new CountDownLatch(1);
        AtomicReference<ReadRecordsResponse<T>> ref = new AtomicReference<>();
        AtomicReference<HealthConnectException> errRef = new AtomicReference<>();
        mgr.readRecords(
            req,
            CALLBACK_EXECUTOR,
            new OutcomeReceiver<ReadRecordsResponse<T>, HealthConnectException>() {
                @Override
                public void onResult(ReadRecordsResponse<T> result) {
                    ref.set(result);
                    latch.countDown();
                }

                @Override
                public void onError(HealthConnectException error) {
                    errRef.set(error);
                    latch.countDown();
                }
            }
        );
        if (!latch.await(12, TimeUnit.SECONDS)) {
            throw new IllegalStateException("Health Connect read timed out");
        }
        if (errRef.get() != null) {
            throw errRef.get();
        }
        return ref.get();
    }

    private static String mapCategory(int type) {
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
            case "strength":
                return "Strength";
            case "cardio":
                return "Cardio";
            case "mobility":
                return "Mobility";
            case "hiit":
                return "HIIT";
            default:
                return "Workout";
        }
    }
}

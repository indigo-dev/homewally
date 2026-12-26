package io.github.indigodev.homewally;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.core.app.NotificationCompat;

/**
 * Receives scheduled HomeWally local reminder alarms and displays native Android notifications
 * completely offline without any third-party push service.
 */
public class ReminderAlarmReceiver extends BroadcastReceiver {

    static final String CHANNEL_ID = "homewally_reminders";
    static final String EXTRA_ID = "hw_notif_id";
    static final String EXTRA_TITLE = "hw_notif_title";
    static final String EXTRA_BODY = "hw_notif_body";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        int id = intent.getIntExtra(EXTRA_ID, 1000);
        String title = intent.getStringExtra(EXTRA_TITLE);
        String body = intent.getStringExtra(EXTRA_BODY);
        if (title == null || title.trim().isEmpty()) return;

        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "HomeWally Erinnerungen",
                NotificationManager.IMPORTANCE_DEFAULT
            );
            nm.createNotificationChannel(ch);
        }

        Intent launch = new Intent(context, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tapIntent = PendingIntent.getActivity(
            context,
            id,
            launch,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder publicBuilder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("HomeWally")
            .setAutoCancel(true);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setAutoCancel(true)
            .setContentIntent(tapIntent)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicBuilder.build())
            .setPriority(NotificationCompat.PRIORITY_DEFAULT);

        if (body != null && !body.trim().isEmpty()) {
            builder.setContentText(body);
        }

        try {
            nm.notify(id, builder.build());
        } catch (SecurityException ignored) {
            // POST_NOTIFICATIONS not granted on Android 13+
        }
    }
}

package io.github.indigodev.homewally;

import android.Manifest;
import android.content.ContentUris;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.HashSet;
import java.util.Set;
import java.util.TimeZone;

/**
 * Two-way bridge to Android's native CalendarContract (Google, Outlook, DAVx5, local device calendars)
 * without OAuth or cloud tokens. Counterpart in web app: src/native/calendarBridge.ts
 */
@CapacitorPlugin(
    name = "CalendarBridge",
    permissions = {
        @Permission(strings = { Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR }, alias = "calendar")
    }
)
public class CalendarBridgePlugin extends Plugin {

    @PluginMethod
    public void listCalendars(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            requestPermissionForAlias("calendar", call, "listCalendarsCallback");
            return;
        }
        resolveCalendars(call);
    }

    @PermissionCallback
    private void listCalendarsCallback(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            call.reject("permission_denied");
            return;
        }
        resolveCalendars(call);
    }

    @PluginMethod
    public void listEvents(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            call.reject("permission_denied");
            return;
        }
        Long startMs = readLong(call, "startMs");
        Long endMs = readLong(call, "endMs");
        if (startMs == null || endMs == null) {
            call.reject("missing_range");
            return;
        }
        Set<String> allowed = new HashSet<>();
        JSArray ids = call.getArray("calendarIds");
        if (ids != null) {
            for (int i = 0; i < ids.length(); i++) {
                String id = ids.optString(i, "");
                if (!id.isEmpty()) allowed.add(id);
            }
        }
        if (allowed.isEmpty()) {
            JSObject empty = new JSObject();
            empty.put("events", new JSArray());
            call.resolve(empty);
            return;
        }

        Uri.Builder builder = CalendarContract.Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(builder, startMs);
        ContentUris.appendId(builder, endMs);

        String[] projection = new String[] {
            CalendarContract.Instances.EVENT_ID,
            CalendarContract.Instances.CALENDAR_ID,
            CalendarContract.Instances.TITLE,
            CalendarContract.Instances.BEGIN,
            CalendarContract.Instances.END,
            CalendarContract.Instances.ALL_DAY,
            CalendarContract.Instances.EVENT_LOCATION,
            CalendarContract.Instances.DESCRIPTION
        };

        JSArray out = new JSArray();
        try (Cursor cursor = getContext().getContentResolver().query(
            builder.build(),
            projection,
            null,
            null,
            CalendarContract.Instances.BEGIN + " ASC"
        )) {
            if (cursor != null) {
                while (cursor.moveToNext()) {
                    String calId = String.valueOf(cursor.getLong(1));
                    if (!allowed.contains(calId)) continue;
                    String title = cursor.getString(2);
                    if (title == null || title.trim().isEmpty()) continue;
                    JSObject ev = new JSObject();
                    ev.put("id", String.valueOf(cursor.getLong(0)));
                    ev.put("calendarId", calId);
                    ev.put("title", title.trim());
                    ev.put("startMs", cursor.getLong(3));
                    ev.put("endMs", cursor.getLong(4));
                    ev.put("allDay", cursor.getInt(5) == 1);
                    String loc = cursor.getString(6);
                    if (loc != null && !loc.trim().isEmpty()) ev.put("location", loc.trim());
                    String desc = cursor.getString(7);
                    if (desc != null && !desc.trim().isEmpty()) ev.put("notes", desc.trim());
                    out.put(ev);
                }
            }
            JSObject result = new JSObject();
            result.put("events", out);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("events_read_failed", e);
        }
    }

    @PluginMethod
    public void createEvent(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            requestPermissionForAlias("calendar", call, "createEventCallback");
            return;
        }
        insertEvent(call);
    }

    @PermissionCallback
    private void createEventCallback(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            call.reject("permission_denied");
            return;
        }
        insertEvent(call);
    }

    @PluginMethod
    public void deleteEvent(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            call.reject("permission_denied");
            return;
        }
        String eventId = call.getString("eventId", "");
        if (eventId.isEmpty()) {
            call.reject("missing_id");
            return;
        }
        try {
            Uri deleteUri = ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, Long.parseLong(eventId));
            int rows = getContext().getContentResolver().delete(deleteUri, null, null);
            JSObject res = new JSObject();
            res.put("deleted", rows > 0);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("event_delete_failed", e);
        }
    }

    private void resolveCalendars(PluginCall call) {
        String[] projection = new String[] {
            CalendarContract.Calendars._ID,
            CalendarContract.Calendars.CALENDAR_DISPLAY_NAME,
            CalendarContract.Calendars.ACCOUNT_NAME,
            CalendarContract.Calendars.CALENDAR_COLOR,
            CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL
        };
        JSArray out = new JSArray();
        try (Cursor cursor = getContext().getContentResolver().query(
            CalendarContract.Calendars.CONTENT_URI,
            projection,
            CalendarContract.Calendars.VISIBLE + " = 1",
            null,
            CalendarContract.Calendars.CALENDAR_DISPLAY_NAME + " ASC"
        )) {
            if (cursor != null) {
                while (cursor.moveToNext()) {
                    long id = cursor.getLong(0);
                    String name = cursor.getString(1);
                    String account = cursor.getString(2);
                    int color = cursor.getInt(3);
                    int access = cursor.getInt(4);
                    JSObject obj = new JSObject();
                    obj.put("id", String.valueOf(id));
                    obj.put("name", name != null && !name.trim().isEmpty() ? name.trim() : String.valueOf(id));
                    obj.put("accountName", account != null ? account : "");
                    obj.put("color", String.format("#%06X", (0xFFFFFF & color)));
                    obj.put("writable", access >= CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR);
                    out.put(obj);
                }
            }
            JSObject result = new JSObject();
            result.put("calendars", out);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("calendars_read_failed", e);
        }
    }

    private void insertEvent(PluginCall call) {
        String calendarId = call.getString("calendarId", "");
        String title = call.getString("title", "").trim();
        Long startMs = readLong(call, "startMs");
        Long endMs = readLong(call, "endMs");
        boolean allDay = Boolean.TRUE.equals(call.getBoolean("allDay", false));
        if (calendarId.isEmpty() || title.isEmpty() || startMs == null || endMs == null) {
            call.reject("invalid_event");
            return;
        }
        try {
            ContentValues values = new ContentValues();
            values.put(CalendarContract.Events.CALENDAR_ID, Long.parseLong(calendarId));
            values.put(CalendarContract.Events.TITLE, title);
            values.put(CalendarContract.Events.DTSTART, startMs);
            values.put(CalendarContract.Events.DTEND, Math.max(endMs, startMs + 60_000L));
            values.put(CalendarContract.Events.ALL_DAY, allDay ? 1 : 0);
            values.put(CalendarContract.Events.EVENT_TIMEZONE, TimeZone.getDefault().getID());
            String location = call.getString("location");
            if (location != null && !location.trim().isEmpty()) {
                values.put(CalendarContract.Events.EVENT_LOCATION, location.trim());
            }
            String notes = call.getString("notes");
            if (notes != null && !notes.trim().isEmpty()) {
                values.put(CalendarContract.Events.DESCRIPTION, notes.trim());
            }
            Uri inserted = getContext().getContentResolver().insert(CalendarContract.Events.CONTENT_URI, values);
            JSObject res = new JSObject();
            res.put("id", inserted != null ? inserted.getLastPathSegment() : "");
            call.resolve(res);
        } catch (Exception e) {
            call.reject("event_create_failed", e);
        }
    }

    private static Long readLong(PluginCall call, String key) {
        Object val = call.getData().opt(key);
        if (val instanceof Number) return ((Number) val).longValue();
        return null;
    }
}

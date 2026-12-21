package io.github.indigodev.homewally;

import android.Manifest;
import android.database.Cursor;
import android.provider.ContactsContract;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Reads contacts with birthday events from Android's ContactsContract on explicit user request.
 * Counterpart in the web app: src/native/contacts.ts
 */
@CapacitorPlugin(
    name = "ContactsBridge",
    permissions = {
        @Permission(strings = { Manifest.permission.READ_CONTACTS }, alias = "contacts")
    }
)
public class ContactsPlugin extends Plugin {

    @PluginMethod
    public void getBirthdayContacts(PluginCall call) {
        if (getPermissionState("contacts") != PermissionState.GRANTED) {
            requestPermissionForAlias("contacts", call, "contactsPermissionCallback");
            return;
        }
        resolveBirthdays(call);
    }

    @PermissionCallback
    private void contactsPermissionCallback(PluginCall call) {
        if (getPermissionState("contacts") != PermissionState.GRANTED) {
            call.reject("permission_denied");
            return;
        }
        resolveBirthdays(call);
    }

    private void resolveBirthdays(PluginCall call) {
        JSArray contacts = new JSArray();
        String[] projection = new String[] {
            ContactsContract.Contacts.DISPLAY_NAME_PRIMARY,
            ContactsContract.CommonDataKinds.Event.START_DATE
        };
        String selection =
            ContactsContract.Data.MIMETYPE + " = ? AND " +
            ContactsContract.CommonDataKinds.Event.TYPE + " = ?";
        String[] selectionArgs = new String[] {
            ContactsContract.CommonDataKinds.Event.CONTENT_ITEM_TYPE,
            String.valueOf(ContactsContract.CommonDataKinds.Event.TYPE_BIRTHDAY)
        };

        try (Cursor cursor = getContext().getContentResolver().query(
            ContactsContract.Data.CONTENT_URI,
            projection,
            selection,
            selectionArgs,
            ContactsContract.Contacts.DISPLAY_NAME_PRIMARY + " ASC"
        )) {
            if (cursor != null) {
                int nameIdx = cursor.getColumnIndex(ContactsContract.Contacts.DISPLAY_NAME_PRIMARY);
                int dateIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Event.START_DATE);
                while (cursor.moveToNext()) {
                    String name = nameIdx >= 0 ? cursor.getString(nameIdx) : null;
                    String date = dateIdx >= 0 ? cursor.getString(dateIdx) : null;
                    if (name != null && !name.trim().isEmpty() && date != null && !date.trim().isEmpty()) {
                        JSObject obj = new JSObject();
                        obj.put("name", name.trim());
                        obj.put("date", date.trim());
                        contacts.put(obj);
                    }
                }
            }
            JSObject result = new JSObject();
            result.put("contacts", contacts);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("contacts_read_failed", e);
        }
    }
}

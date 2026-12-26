package io.github.indigodev.homewally;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Base64;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Lets the user pick individual photos (via full DocumentsUI with back/cancel navigation,
 * avoiding Android 13+'s partial bottom-sheet Photo Picker) or a persistent Android folder (SAF)
 * and import images into HomeWally's photo frame.
 * Counterpart in web app: src/native/photoFolder.ts
 */
@CapacitorPlugin(name = "PhotoFolderBridge")
public class PhotoFolderPlugin extends Plugin {

    private static final int MAX_DIM = 1600;
    private static final int MAX_BATCH = 40;

    @PluginMethod
    public void pickImages(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("image/*");
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        startActivityForResult(call, intent, "pickImagesResult");
    }

    @ActivityCallback
    private void pickImagesResult(PluginCall call, ActivityResult result) {
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null) {
            JSObject canceled = new JSObject();
            canceled.put("picked", false);
            canceled.put("images", new JSArray());
            call.resolve(canceled);
            return;
        }
        List<Uri> uris = new ArrayList<>();
        ClipData clip = data.getClipData();
        if (clip != null) {
            for (int i = 0; i < clip.getItemCount() && uris.size() < MAX_BATCH; i++) {
                Uri u = clip.getItemAt(i).getUri();
                if (u != null) uris.add(u);
            }
        } else if (data.getData() != null) {
            uris.add(data.getData());
        }
        if (uris.isEmpty()) {
            JSObject empty = new JSObject();
            empty.put("picked", false);
            empty.put("images", new JSArray());
            call.resolve(empty);
            return;
        }
        getBridge().execute(() -> {
            try {
                JSArray images = new JSArray();
                int idx = 0;
                for (Uri uri : uris) {
                    idx++;
                    String base64 = readDownscaledJpeg(uri);
                    if (base64 == null) continue;
                    String name = queryDisplayName(uri, "photo-" + idx + ".jpg");
                    JSObject img = new JSObject();
                    img.put("id", uri.toString());
                    img.put("name", name);
                    img.put("base64", base64);
                    images.put(img);
                }
                JSObject res = new JSObject();
                res.put("picked", true);
                res.put("images", images);
                call.resolve(res);
            } catch (Throwable t) {
                call.reject("pick_images_failed", t.getMessage());
            }
        });
    }

    private String queryDisplayName(Uri uri, String fallback) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null && !n.trim().isEmpty()) return n.trim();
            }
        } catch (Exception ignored) {
            // fall through to default filename
        }
        return fallback;
    }

    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "pickFolderResult");
    }

    @ActivityCallback
    private void pickFolderResult(PluginCall call, ActivityResult result) {
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject canceled = new JSObject();
            canceled.put("picked", false);
            call.resolve(canceled);
            return;
        }
        Uri treeUri = result.getData().getData();
        try {
            getContext().getContentResolver().takePersistableUriPermission(treeUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (Exception ignored) {
            // Some providers do not support persistable grants; continue with session grant
        }
        String docId = DocumentsContract.getTreeDocumentId(treeUri);
        String name = docId != null && docId.contains(":") ? docId.substring(docId.indexOf(':') + 1) : treeUri.getLastPathSegment();
        JSObject out = new JSObject();
        out.put("picked", true);
        out.put("uri", treeUri.toString());
        out.put("name", name != null && !name.isEmpty() ? name : "Ordner");
        call.resolve(out);
    }

    @PluginMethod
    public void syncFolderImages(PluginCall call) {
        String uriStr = call.getString("uri", "");
        if (uriStr.isEmpty()) {
            call.reject("missing_uri");
            return;
        }
        Set<String> known = new HashSet<>();
        JSArray knownArr = call.getArray("knownIds");
        if (knownArr != null) {
            for (int i = 0; i < knownArr.length(); i++) {
                String k = knownArr.optString(i, "");
                if (!k.isEmpty()) known.add(k);
            }
        }

        getBridge().execute(() -> {
            try {
                Uri treeUri = Uri.parse(uriStr);
                if (!"content".equals(treeUri.getScheme()) || !DocumentsContract.isTreeUri(treeUri)) {
                    call.reject("invalid_tree_uri");
                    return;
                }
                String treeDocId = DocumentsContract.getTreeDocumentId(treeUri);
                Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, treeDocId);

                String[] projection = new String[] {
                    DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                    DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_MIME_TYPE
                };

                JSArray images = new JSArray();
                try (Cursor cursor = getContext().getContentResolver().query(childrenUri, projection, null, null, null)) {
                    if (cursor != null) {
                        while (cursor.moveToNext() && images.length() < MAX_BATCH) {
                            String docId = cursor.getString(0);
                            String name = cursor.getString(1);
                            String mime = cursor.getString(2);
                            if (docId == null || mime == null || !mime.startsWith("image/")) continue;
                            if (known.contains(docId)) continue;

                            Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                            String base64 = readDownscaledJpeg(docUri);
                            if (base64 == null) continue;

                            JSObject img = new JSObject();
                            img.put("id", docId);
                            img.put("name", name != null ? name : "photo.jpg");
                            img.put("base64", base64);
                            images.put(img);
                        }
                    }
                }
                JSObject res = new JSObject();
                res.put("images", images);
                call.resolve(res);
            } catch (Throwable t) {
                call.reject("folder_sync_failed", t.getMessage());
            }
        });
    }

    private String readDownscaledJpeg(Uri uri) {
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            try (InputStream is = getContext().getContentResolver().openInputStream(uri)) {
                if (is == null) return null;
                BitmapFactory.decodeStream(is, null, bounds);
            }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null;
            int sample = 1;
            int maxSide = Math.max(bounds.outWidth, bounds.outHeight);
            while (maxSide / sample > MAX_DIM) sample *= 2;

            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sample;
            Bitmap bmp;
            try (InputStream is = getContext().getContentResolver().openInputStream(uri)) {
                if (is == null) return null;
                bmp = BitmapFactory.decodeStream(is, null, opts);
            }
            if (bmp == null) return null;
            try {
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                bmp.compress(Bitmap.CompressFormat.JPEG, 86, baos);
                return Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
            } finally {
                bmp.recycle();
            }
        } catch (Exception e) {
            return null;
        }
    }
}

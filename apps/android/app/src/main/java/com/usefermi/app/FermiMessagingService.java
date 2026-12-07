package com.usefermi.app;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Log;

import androidx.annotation.NonNull;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Map;

/**
 * Receives the alerts sent by supabase/functions/send-app-alert. They are
 * data-only messages, so this service draws every notification itself, on
 * Fermi's channels, whether the app is open, in the background or closed:
 * order cards and the test ring ({@link Alerts}), the courier bar
 * ({@link CourierBar}), the night summary and Prime payments.
 */
public final class FermiMessagingService extends FirebaseMessagingService {
    private static final String TAG = "FermiMessaging";
    private static final int PICTURE_TIMEOUT_MS = 4_000;
    private static final int PICTURE_MAX_BYTES = 2 * 1024 * 1024;
    private static final int PICTURE_SIZE_PX = 256;

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        Map<String, String> data = message.getData();
        // Courier counts ride along with the order message that moved a parcel.
        CourierBar.Bar bar = CourierBar.Bar.from(data);
        if (bar != null) CourierBar.update(this, bar);

        Alerts.Alert alert = Alerts.Alert.from(data);
        if (alert == null) return;
        if (Alerts.KIND_DAY_SUMMARY.equals(alert.kind) || Alerts.KIND_COURIER_PAID.equals(alert.kind)
                || Alerts.KIND_NEEDS_YOU.equals(alert.kind) || Alerts.KIND_TEAM_NOTE.equals(alert.kind)) {
            Alerts.showNote(this, alert);
            return;
        }
        // Anything else without an order is the test ring, or a kind a newer server added.
        if (!alert.isOrder() && !Alerts.KIND_TEST.equals(alert.kind)) return;
        // A quiet change to a card that is gone: nothing to draw, nothing to download.
        if (Alerts.nothingToShow(this, alert)) return;
        Alerts.show(this, alert, picture(alert.image));
    }

    @Override
    public void onNewToken(@NonNull String token) {
        Device.tokenChanged(this, token);
    }

    /** The first product's picture, small, or null: the alert never waits long for it. */
    private static Bitmap picture(String url) {
        if (url == null || !url.startsWith("https://")) return null;
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(PICTURE_TIMEOUT_MS);
            connection.setReadTimeout(PICTURE_TIMEOUT_MS);
            if (connection.getResponseCode() != 200) return null;
            long length = connection.getContentLengthLong();
            if (length > PICTURE_MAX_BYTES) return null;
            try (InputStream in = connection.getInputStream()) {
                byte[] bytes = readAtMost(in, PICTURE_MAX_BYTES);
                if (bytes == null) return null;
                BitmapFactory.Options bounds = new BitmapFactory.Options();
                bounds.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
                BitmapFactory.Options scaled = new BitmapFactory.Options();
                scaled.inSampleSize = 1;
                while (bounds.outWidth / (scaled.inSampleSize * 2) >= PICTURE_SIZE_PX
                        && bounds.outHeight / (scaled.inSampleSize * 2) >= PICTURE_SIZE_PX) {
                    scaled.inSampleSize *= 2;
                }
                return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, scaled);
            }
        } catch (IOException e) {
            Log.i(TAG, "order picture skipped", e);
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static byte[] readAtMost(InputStream in, int max) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[16 * 1024];
        int read;
        while ((read = in.read(buffer)) != -1) {
            if (out.size() + read > max) return null;
            out.write(buffer, 0, read);
        }
        return out.toByteArray();
    }
}

package com.usefermi.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * This install's identity and its push token.
 *
 * The phone makes an install id and a 256-bit secret once. Every launch hands
 * both, with the current push token, to the merchant app in the address
 * fragment (which never reaches a server); the merchant app links them to
 * whoever signs in. Later token changes go straight to the server, proven by
 * the secret. See docs/superpowers/specs/2026-12-04-android-order-alerts-design.md
 * and apps/platform/lib/android-app.ts for the other side.
 */
final class Device {
    private static final String TAG = "FermiDevice";
    private static final String PREFS = "fermi_device";
    private static final String KEY_ID = "install_id";
    private static final String KEY_SECRET = "install_secret";
    private static final String KEY_TOKEN = "fcm_token";
    private static final String KEY_SETUP_DONE = "setup_done";

    private static final ExecutorService NETWORK = Executors.newSingleThreadExecutor();

    private Device() {}

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** The install id and secret, made on first use and kept for the life of the install. */
    private static synchronized String[] identity(Context context) {
        SharedPreferences prefs = prefs(context);
        String id = prefs.getString(KEY_ID, null);
        String secret = prefs.getString(KEY_SECRET, null);
        if (id == null || secret == null) {
            byte[] bytes = new byte[32];
            new SecureRandom().nextBytes(bytes);
            StringBuilder hex = new StringBuilder(64);
            for (byte b : bytes) hex.append(String.format("%02x", b));
            id = UUID.randomUUID().toString();
            secret = hex.toString();
            prefs.edit().putString(KEY_ID, id).putString(KEY_SECRET, secret).apply();
        }
        return new String[] {id, secret};
    }

    static boolean setupDone(Context context) {
        return prefs(context).getBoolean(KEY_SETUP_DONE, false);
    }

    static void markSetupDone(Context context) {
        prefs(context).edit().putBoolean(KEY_SETUP_DONE, true).apply();
    }

    /** "Samsung SM-A546E": lets the person tell their phones apart later. */
    private static String label() {
        String maker = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER;
        if (!maker.isEmpty()) maker = Character.toUpperCase(maker.charAt(0)) + maker.substring(1);
        String model = Build.MODEL == null ? "" : Build.MODEL;
        String label = model.toLowerCase().startsWith(maker.toLowerCase()) ? model : (maker + " " + model).trim();
        return label.length() > 80 ? label.substring(0, 80) : label;
    }

    /**
     * The address to open, carrying this install's link in the fragment:
     * {@code #fermi-app=<id>.<secret>&fcm=<token>&v=<version>&label=<label>}.
     */
    static Uri withLink(Context context, Uri url) {
        String[] identity = identity(context);
        String token = prefs(context).getString(KEY_TOKEN, "");
        String fragment = "fermi-app=" + identity[0] + "." + identity[1]
                + "&fcm=" + Uri.encode(token == null ? "" : token)
                + "&v=" + BuildConfig.VERSION_CODE
                + "&label=" + Uri.encode(label());
        return url.buildUpon().encodedFragment(fragment).build();
    }

    /**
     * Firebase gave this install a (new) push token. Kept for the next launch,
     * and sent to the server now so the phone keeps ringing even if the app is
     * not opened. A 404 means the install is not linked yet: the next launch
     * links it with this token.
     */
    static void tokenChanged(Context context, String token) {
        if (token == null || token.isEmpty()) return;
        SharedPreferences prefs = prefs(context);
        if (token.equals(prefs.getString(KEY_TOKEN, null))) return;
        prefs.edit().putString(KEY_TOKEN, token).apply();

        String[] identity = identity(context);
        String endpoint = context.getString(R.string.origin) + "/api/app/devices/token";
        NETWORK.execute(() -> {
            try {
                JSONObject body = new JSONObject()
                        .put("deviceId", identity[0])
                        .put("secret", identity[1])
                        .put("fcmToken", token);
                int status = postJson(endpoint, body);
                if (status != 200 && status != 404) Log.w(TAG, "token update returned " + status);
            } catch (IOException | JSONException e) {
                Log.w(TAG, "token update failed; the next launch sends it", e);
            }
        });
    }

    private static int postJson(String endpoint, JSONObject body) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(endpoint).openConnection();
        try {
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(10_000);
            connection.setReadTimeout(10_000);
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json");
            try (OutputStream out = connection.getOutputStream()) {
                out.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
            return connection.getResponseCode();
        } finally {
            connection.disconnect();
        }
    }
}

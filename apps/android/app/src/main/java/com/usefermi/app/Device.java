package com.usefermi.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import androidx.core.app.NotificationManagerCompat;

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
import java.util.function.IntConsumer;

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
    private static final String PLAY_STORE = "com.android.vending";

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
            // commit, not apply: the id goes into the launch link right away,
            // and a crash before an async write lands would give the next
            // launch a different id from the one the server just linked.
            if (!prefs.edit().putString(KEY_ID, id).putString(KEY_SECRET, secret).commit()) {
                Log.w(TAG, "install id not saved; the next launch makes a new one");
            }
        }
        return new String[] {id, secret};
    }

    static boolean setupDone(Context context) {
        return prefs(context).getBoolean(KEY_SETUP_DONE, false);
    }

    static void markSetupDone(Context context) {
        prefs(context).edit().putBoolean(KEY_SETUP_DONE, true).apply();
    }

    /** "Samsung SM-A546E": lets the person tell their phones apart, and names the phone in crash reports. */
    static String label() {
        String maker = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER;
        if (!maker.isEmpty()) maker = Character.toUpperCase(maker.charAt(0)) + maker.substring(1);
        String model = Build.MODEL == null ? "" : Build.MODEL;
        String label = model.toLowerCase().startsWith(maker.toLowerCase()) ? model : (maker + " " + model).trim();
        return label.length() > 80 ? label.substring(0, 80) : label;
    }

    /**
     * True when Google Play installed this copy. The site then shows plan and
     * wallet as status only, with no way to pay (Google Play's payments
     * policy); the copy from our own site keeps paying as before.
     */
    static boolean fromPlay(Context context) {
        PackageManager pm = context.getPackageManager();
        String installer;
        try {
            installer = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? pm.getInstallSourceInfo(context.getPackageName()).getInstallingPackageName()
                    : installerBeforeAndroid11(pm, context.getPackageName());
        } catch (PackageManager.NameNotFoundException e) {
            // Our own package is always installed; without an answer, keep the site as it is.
            Log.w(TAG, "installer unknown", e);
            return false;
        }
        return PLAY_STORE.equals(installer);
    }

    // The only call that says who installed the app before Android 11 (API 30),
    // where its replacement, getInstallSourceInfo, does not exist.
    @SuppressWarnings("deprecation")
    private static String installerBeforeAndroid11(PackageManager pm, String packageName) {
        return pm.getInstallerPackageName(packageName);
    }

    /**
     * The address to open, carrying this install's link in the fragment:
     * {@code #fermi-app=<id>.<secret>&fcm=<token>&v=<version>&label=<label>},
     * plus {@code &store=play} when Google Play installed it and
     * {@code &notify=off} when Android will not show this app's notifications.
     */
    static Uri withLink(Context context, Uri url) {
        String[] identity = identity(context);
        String token = prefs(context).getString(KEY_TOKEN, "");
        String fragment = "fermi-app=" + identity[0] + "." + identity[1]
                + "&fcm=" + Uri.encode(token == null ? "" : token)
                + "&v=" + BuildConfig.VERSION_CODE
                + "&label=" + Uri.encode(label())
                + (fromPlay(context) ? "&store=play" : "")
                + (NotificationManagerCompat.from(context).areNotificationsEnabled() ? "" : "&notify=off");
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
        JSONObject body;
        try {
            body = new JSONObject()
                    .put("deviceId", identity[0])
                    .put("secret", identity[1])
                    .put("fcmToken", token);
        } catch (JSONException e) {
            Log.w(TAG, "token update not built; the next launch sends it", e);
            return;
        }
        send(context, "/api/app/devices/token", body, status -> {
            if (status != 200 && status != 404) Log.w(TAG, "token update returned " + status);
        });
    }

    /** This install's id, for requests that name the phone without proving it. */
    static String installId(Context context) {
        return identity(context)[0];
    }

    /**
     * POSTs JSON to the merchant app off the main thread. {@code onStatus} gets
     * the HTTP status, or -1 when the phone could not reach the server.
     */
    static void send(Context context, String path, JSONObject body, IntConsumer onStatus) {
        String endpoint = context.getString(R.string.origin) + path;
        NETWORK.execute(() -> {
            int status;
            try {
                status = postJson(endpoint, body);
            } catch (IOException e) {
                Log.w(TAG, "POST " + path + " failed", e);
                status = -1;
            }
            onStatus.accept(status);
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

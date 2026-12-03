package com.usefermi.app;

import android.content.Context;
import android.os.Build;
import android.util.Log;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;

/**
 * Crashes on merchants' phones, sent back to us. When the app is about to
 * crash, the stack is written to a file before Android shows "Fermi keeps
 * stopping"; the next start sends it to /api/app/crash and deletes it.
 * Without this, a crash on someone's phone leaves nothing to fix it from.
 */
final class CrashReports {
    private static final String TAG = "FermiCrash";
    private static final String FILE = "pending_crash.json";
    private static final int MAX_STACK_CHARS = 16_000;

    private CrashReports() {}

    /** Runs first in {@link FermiApp#onCreate}; Android's own crash handling still follows. */
    static void install(Context context) {
        Context app = context.getApplicationContext();
        Thread.UncaughtExceptionHandler android = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            StringWriter stack = new StringWriter();
            error.printStackTrace(new PrintWriter(stack));
            save(app, thread.getName(), stack.toString());
            if (android != null) android.uncaughtException(thread, error);
        });
    }

    /**
     * A problem that is not a crash but should reach us the same way, such as
     * Chrome reporting a broken page ({@link ChromeQualityReports}). Sent now,
     * or on the next start when the phone is offline.
     */
    static void report(Context context, String source, String text) {
        Context app = context.getApplicationContext();
        save(app, source, text);
        sendPending(app);
    }

    private static File file(Context context) {
        return new File(context.getFilesDir(), FILE);
    }

    private static void save(Context context, String thread, String stack) {
        String text = stack.length() > MAX_STACK_CHARS ? stack.substring(0, MAX_STACK_CHARS) : stack;
        try (FileOutputStream out = new FileOutputStream(file(context))) {
            JSONObject report = new JSONObject()
                    .put("thread", thread)
                    .put("stack", text)
                    .put("happenedAt", System.currentTimeMillis());
            out.write(report.toString().getBytes(StandardCharsets.UTF_8));
        } catch (IOException | JSONException e) {
            Log.e(TAG, "crash report not saved", e);
        }
    }

    /** Sends the crash saved by the last run, if any. Kept for the next start when the phone is offline. */
    static void sendPending(Context context) {
        File saved = file(context);
        if (!saved.exists()) return;
        JSONObject body;
        try (FileInputStream in = new FileInputStream(saved)) {
            byte[] bytes = new byte[(int) Math.min(saved.length(), 64 * 1024)];
            int read = in.read(bytes);
            JSONObject report = new JSONObject(new String(bytes, 0, Math.max(read, 0), StandardCharsets.UTF_8));
            body = new JSONObject()
                    .put("deviceId", Device.installId(context))
                    .put("appVersion", BuildConfig.VERSION_CODE)
                    .put("sdk", Build.VERSION.SDK_INT)
                    .put("label", Device.label())
                    .put("thread", report.getString("thread"))
                    .put("stack", report.getString("stack"))
                    .put("happenedAt", report.getLong("happenedAt"));
        } catch (IOException | JSONException e) {
            // A half-written file from a crash during the save: nothing to send.
            Log.w(TAG, "saved crash unreadable; dropped", e);
            if (!saved.delete()) Log.w(TAG, "could not delete " + saved);
            return;
        }
        Device.send(context, "/api/app/crash", body, status -> {
            // -1 (offline) and 5xx: try again next start. Anything else was
            // stored or refused for good.
            if (status == -1 || status >= 500) return;
            if (!saved.delete()) Log.w(TAG, "could not delete " + saved);
        });
    }
}

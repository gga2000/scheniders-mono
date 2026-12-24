package com.usefermi.app;

import android.app.Application;
import android.content.Context;
import android.net.http.HttpResponseCache;
import android.util.Log;

import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.FirebaseMessaging;

import java.io.File;
import java.io.IOException;

/**
 * Catches crashes, makes the alert channels and starts push before any screen
 * or message is handled.
 */
public final class FermiApp extends Application {
    private static final String TAG = "FermiApp";
    private static final long PICTURE_CACHE_BYTES = 4 * 1024 * 1024;

    @Override
    public void onCreate() {
        super.onCreate();
        CrashReports.install(this);
        CrashReports.sendPending(this);
        Alerts.createChannels(this);
        keepPictures(this);
        startPush(this);
    }

    /** Product pictures repeat from order to order: each is downloaded once, then only checked. */
    private static void keepPictures(Context context) {
        try {
            HttpResponseCache.install(new File(context.getCacheDir(), "pictures"), PICTURE_CACHE_BYTES);
        } catch (IOException e) {
            Log.w(TAG, "no picture cache; each alert downloads its picture", e);
        }
    }

    /** True once the Firebase identifiers are in gradle.properties. */
    static boolean pushConfigured() {
        return !BuildConfig.FIREBASE_APP_ID.isEmpty()
                && !BuildConfig.FIREBASE_API_KEY.isEmpty()
                && !BuildConfig.FIREBASE_PROJECT_ID.isEmpty()
                && !BuildConfig.FIREBASE_SENDER_ID.isEmpty();
    }

    /**
     * Firebase is set up from build config rather than google-services.json, so
     * the app builds and runs before the Firebase project exists.
     */
    private static void startPush(Context context) {
        if (!pushConfigured()) {
            Log.w(TAG, "Firebase identifiers missing: this build cannot ring");
            return;
        }
        if (FirebaseApp.getApps(context).isEmpty()) {
            FirebaseApp.initializeApp(context, new FirebaseOptions.Builder()
                    .setApplicationId(BuildConfig.FIREBASE_APP_ID)
                    .setApiKey(BuildConfig.FIREBASE_API_KEY)
                    .setProjectId(BuildConfig.FIREBASE_PROJECT_ID)
                    .setGcmSenderId(BuildConfig.FIREBASE_SENDER_ID)
                    .build());
        }
        FirebaseMessaging.getInstance().getToken()
                .addOnSuccessListener(token -> Device.tokenChanged(context, token))
                .addOnFailureListener(e -> Log.w(TAG, "no push token yet; Firebase retries on its own", e));
    }
}

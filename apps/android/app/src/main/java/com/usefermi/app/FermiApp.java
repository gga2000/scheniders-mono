package com.usefermi.app;

import android.app.Application;
import android.content.Context;
import android.util.Log;

import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.FirebaseMessaging;

/**
 * Catches crashes, makes the alert channels and starts push before any screen
 * or message is handled.
 */
public final class FermiApp extends Application {
    private static final String TAG = "FermiApp";

    @Override
    public void onCreate() {
        super.onCreate();
        CrashReports.install(this);
        CrashReports.sendPending(this);
        Alerts.createChannels(this);
        startPush(this);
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

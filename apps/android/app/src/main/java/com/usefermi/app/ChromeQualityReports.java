package com.usefermi.app;

import android.content.Context;
import android.os.Bundle;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.browser.customtabs.CustomTabsCallback;

/**
 * Chrome tells a Trusted Web Activity when one of its pages falls below
 * Google's quality bar: an HTTP 404 or 5xx, a page that fails offline, or a
 * failed app link check. androidbrowserhelper's default answer
 * (QualityEnforcer) is to crash the app on purpose, so the error shows in
 * Play's crash stats. For a merchant mid-sign-in that is the worst outcome:
 * the app shuts and the page is lost. Here the report reaches us instead
 * (app_crash_reports, thread "chrome-quality") and the page stays open.
 */
final class ChromeQualityReports extends CustomTabsCallback {
    private static final String TAG = "FermiQuality";
    // The names androidbrowserhelper's QualityEnforcer answers to.
    private static final String CRASH = "quality_enforcement.crash";
    private static final String KEY_CRASH_REASON = "crash_reason";

    private final Context context;

    ChromeQualityReports(Context context) {
        this.context = context.getApplicationContext();
    }

    @Nullable
    @Override
    public Bundle extraCallbackWithResult(@NonNull String callbackName, @Nullable Bundle args) {
        if (!CRASH.equals(callbackName)) return super.extraCallbackWithResult(callbackName, args);
        String reason = args == null ? null : args.getString(KEY_CRASH_REASON);
        Log.w(TAG, "Chrome quality report: " + reason);
        if (reason != null) CrashReports.report(context, "chrome-quality", reason);
        // Not marked handled: Chrome keeps the page open and shows its own
        // short notice, as it does for apps that never asked to be crashed.
        return null;
    }
}

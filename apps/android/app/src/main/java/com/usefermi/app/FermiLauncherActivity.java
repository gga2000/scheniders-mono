package com.usefermi.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

import androidx.browser.customtabs.CustomTabsCallback;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Opens the merchant app (app.usefermi.com) in Chrome's engine as a Trusted Web
 * Activity, so Google sign-in, passkeys, label printing and WhatsApp links work
 * exactly as in Chrome. Every launch carries this install's link
 * ({@link Device#withLink}). The very first launch shows {@link SetupActivity}.
 */
public final class FermiLauncherActivity extends LauncherActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (!isFinishing() && !Device.setupDone(this)) {
            startActivity(new Intent(this, SetupActivity.class));
            finish();
        }
    }

    @Override
    protected boolean shouldLaunchImmediately() {
        return Device.setupDone(this);
    }

    /** Chrome's page-quality reports reach us instead of crashing the app. */
    @Override
    protected CustomTabsCallback getCustomTabsCallback() {
        return new ChromeQualityReports(this);
    }

    @Override
    protected Uri getLaunchingUrl() {
        return Device.withLink(this, super.getLaunchingUrl());
    }
}

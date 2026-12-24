package com.usefermi.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;

import androidx.core.app.NotificationManagerCompat;

/**
 * First launch: let the app post notifications, hear the ring once with the
 * real sound and channel, then go on to sign in.
 */
public final class SetupActivity extends Activity {
    private static final int REQUEST_NOTIFICATIONS = 1;
    private static final int REQUEST_THEN_CONTINUE = 2;

    private TextView status;
    private Button openSettings;
    private boolean showingBlocked;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_setup);
        status = findViewById(R.id.status);
        openSettings = findViewById(R.id.open_settings);

        findViewById(R.id.test_ring).setOnClickListener(v -> testRing());
        openSettings.setOnClickListener(v -> openNotificationSettings());
        findViewById(R.id.continue_button).setOnClickListener(v -> {
            // Someone who skips the test ring is still asked: this is the only
            // screen that asks, and without a yes the phone never rings.
            if (needsPermissionPrompt()) {
                requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, REQUEST_THEN_CONTINUE);
                return;
            }
            continueToApp();
        });
    }

    private void continueToApp() {
        Device.markSetupDone(this);
        // Opened exactly as the home screen icon opens it: in a new task.
        // Without NEW_TASK the TWA launcher restarts itself in one, and the
        // restarted copy, seeing the first copy not yet gone, takes the TWA
        // for already open and closes, so the app vanishes instead of
        // showing the sign-in page.
        startActivity(new Intent(this, FermiLauncherActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
        finish();
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Back from Settings with notifications now on: clear the warning.
        if (showingBlocked && notificationsAllowed()) {
            showingBlocked = false;
            status.setVisibility(View.GONE);
            openSettings.setVisibility(View.GONE);
        }
    }

    private boolean needsPermissionPrompt() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED;
    }

    private boolean notificationsAllowed() {
        return NotificationManagerCompat.from(this).areNotificationsEnabled();
    }

    private void testRing() {
        if (needsPermissionPrompt()) {
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, REQUEST_NOTIFICATIONS);
            return;
        }
        ringOrExplain();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == REQUEST_NOTIFICATIONS) ringOrExplain();
        // Yes or no, the person asked to go on; the site reminds them when it is off.
        if (requestCode == REQUEST_THEN_CONTINUE) continueToApp();
    }

    private void ringOrExplain() {
        status.setVisibility(View.VISIBLE);
        showingBlocked = !notificationsAllowed();
        if (showingBlocked) {
            status.setText(R.string.setup_blocked);
            openSettings.setVisibility(View.VISIBLE);
            return;
        }
        Alerts.showTest(this);
        status.setText(R.string.setup_heard);
        openSettings.setVisibility(View.VISIBLE);
    }

    private void openNotificationSettings() {
        Intent intent = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())
                : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                        .setData(Uri.fromParts("package", getPackageName(), null));
        startActivity(intent);
    }
}

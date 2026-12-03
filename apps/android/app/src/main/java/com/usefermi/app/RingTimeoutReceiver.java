package com.usefermi.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.service.notification.StatusBarNotification;

/**
 * Stops a new order ringing after {@link Alerts#RING_FOR_MS} when nobody has
 * opened it. The order stays in the shade, moved to the silent "not opened yet"
 * channel. Cancelling first is what stops the looping sound; posting the same
 * notification again without FLAG_INSISTENT would leave it playing.
 */
public final class RingTimeoutReceiver extends BroadcastReceiver {
    static final String EXTRA_TAG = "tag";
    static final String EXTRA_ID = "id";

    @Override
    public void onReceive(Context context, Intent intent) {
        String tag = intent.getStringExtra(EXTRA_TAG);
        int id = intent.getIntExtra(EXTRA_ID, 0);
        if (tag == null || id == 0) return;

        NotificationManager manager = context.getSystemService(NotificationManager.class);
        Notification ringing = null;
        for (StatusBarNotification active : manager.getActiveNotifications()) {
            if (id == active.getId() && tag.equals(active.getTag())) {
                ringing = active.getNotification();
                break;
            }
        }
        // Opened or swiped away already: nothing is ringing.
        if (ringing == null || (ringing.flags & Notification.FLAG_INSISTENT) == 0) return;

        Notification.Builder quiet = Notification.Builder.recoverBuilder(context, ringing)
                .setOnlyAlertOnce(true)
                .setSound(null)
                .setVibrate(null);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            quiet.setChannelId(Alerts.CHANNEL_WAITING);
        } else {
            quiet.setPriority(Notification.PRIORITY_LOW);
        }
        Notification silent = quiet.build();
        silent.flags &= ~Notification.FLAG_INSISTENT;

        manager.cancel(tag, id);
        manager.notify(tag, id, silent);
    }
}

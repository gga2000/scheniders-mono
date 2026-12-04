package com.usefermi.app;

import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.service.notification.StatusBarNotification;

import java.util.Map;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

/**
 * The bar at the top of the phone with today's deliveries: with the courier,
 * delivered today, back today. It comes with the order messages that move a
 * parcel, so it is as fresh as the last parcel that moved.
 *
 * On Android 16 and newer it asks to be a Live Update (a chip in the status
 * bar; Samsung shows it in the Now Bar). Android's rule for those, which this
 * follows on every version: a bar the person swiped away is not posted again
 * that day. It leaves by itself at 23:00 Baghdad.
 */
final class CourierBar {
    private static final String TAG = "courier_bar";
    private static final int ID = 1;
    private static final String PREFS = "courier_bar";

    private CourierBar() {}

    /** The bar's part of a message, as the server sends it. */
    static final class Bar {
        final String title;
        final String text;
        final String chip;
        /** Baghdad date the counts are for, yyyy-mm-dd. */
        final String day;
        /** When the server read the counts, ms. */
        final long at;
        /** When the bar leaves, ms. */
        final long until;

        private Bar(String title, String text, String chip, String day, long at, long until) {
            this.title = title;
            this.text = text;
            this.chip = chip;
            this.day = day;
            this.at = at;
            this.until = until;
        }

        /** Null when the message carries no bar. */
        @Nullable
        static Bar from(Map<String, String> data) {
            String title = data.get("bar_title");
            String day = data.get("bar_day");
            if (title == null || title.isEmpty() || day == null || day.isEmpty()) return null;
            try {
                return new Bar(title, orEmpty(data.get("bar_text")), orEmpty(data.get("bar_chip")), day,
                        Long.parseLong(orEmpty(data.get("bar_at"))), Long.parseLong(orEmpty(data.get("bar_until"))));
            } catch (NumberFormatException e) {
                return null;
            }
        }

        private static String orEmpty(@Nullable String s) {
            return s == null ? "" : s;
        }
    }

    private static boolean showing(Context context) {
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        for (StatusBarNotification shown : manager.getActiveNotifications()) {
            if (shown.getId() == ID && TAG.equals(shown.getTag())) return true;
        }
        return false;
    }

    static synchronized void update(Context context, Bar bar) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        boolean sameDay = bar.day.equals(prefs.getString("day", ""));
        // Messages can arrive out of order: older counts never replace newer ones.
        if (sameDay && bar.at <= prefs.getLong("at", 0)) return;
        boolean postedToday = sameDay && prefs.getBoolean("posted", false);
        boolean swipedAway = postedToday && !showing(context);
        prefs.edit().putString("day", bar.day).putLong("at", bar.at).putBoolean("posted", postedToday).apply();

        long left = bar.until - System.currentTimeMillis();
        if (swipedAway || left <= 0) return;

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, Alerts.CHANNEL_COURIER_BAR)
                .setSmallIcon(R.drawable.ic_stat_fermi)
                .setColor(ContextCompat.getColor(context, R.color.fermi_red))
                .setContentTitle(bar.title)
                .setContentText(bar.text)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                // Counts only, no customer names: fine on a locked screen.
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setShowWhen(false)
                .setTimeoutAfter(left)
                .setRequestPromotedOngoing(true)
                .setShortCriticalText(bar.chip)
                .setContentIntent(Alerts.open(context, "/orders", (TAG + ":open").hashCode()));
        try {
            NotificationManagerCompat.from(context).notify(TAG, ID, builder.build());
            prefs.edit().putBoolean("posted", true).apply();
        } catch (SecurityException e) {
            // Notification permission withdrawn between the check and the post.
        }
    }
}

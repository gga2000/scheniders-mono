package com.usefermi.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;

import java.util.Arrays;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

/**
 * The phone's order alerts: three channels with Fermi's own sounds, and the
 * notification each alert becomes.
 *
 * A new order rings with FLAG_INSISTENT: the sound repeats until the person
 * opens the notification shade or the order. After {@link #RING_FOR_MS} it stops
 * by itself and the order stays in the shade without sound
 * ({@link RingTimeoutReceiver}), so a phone left on a desk does not ring all night.
 */
final class Alerts {
    static final String KIND_NEW_ORDER = "new_order";
    static final String KIND_CONFIRMED = "customer_confirmed";
    static final String KIND_CANCELLED = "customer_cancelled";
    static final String KIND_TEST = "test";

    // Channel ids carry a version: Android freezes a channel's sound once it is
    // made, so a new sound needs a new id.
    static final String CHANNEL_NEW = "new_orders_v1";
    static final String CHANNEL_CONFIRMED = "order_confirmed_v1";
    static final String CHANNEL_CANCELLED = "order_cancelled_v1";
    static final String CHANNEL_WAITING = "orders_waiting_v1";

    static final long RING_FOR_MS = 3 * 60 * 1000L;
    /** The setup screen's test: long enough to hear the sound repeat, then gone. */
    static final long TEST_RING_FOR_MS = 8 * 1000L;

    private static final long[] RING_VIBRATION = {0, 600, 400, 600, 400, 600};

    private Alerts() {}

    /** One alert, as the server sends it (supabase/functions/send-app-alert). */
    static final class Alert {
        final String kind;
        final String orderId;
        final String title;
        final String body;
        final String publicTitle;
        final String image;

        Alert(String kind, String orderId, String title, String body, String publicTitle, String image) {
            this.kind = kind;
            this.orderId = orderId == null ? "" : orderId;
            this.title = title;
            this.body = body == null ? "" : body;
            this.publicTitle = publicTitle == null || publicTitle.isEmpty() ? title : publicTitle;
            this.image = image == null ? "" : image;
        }

        boolean rings() {
            return KIND_NEW_ORDER.equals(kind) || KIND_TEST.equals(kind);
        }
    }

    private static Uri sound(Context context, int rawId) {
        return Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + context.getPackageName() + "/" + rawId);
    }

    private static AudioAttributes notificationAudio() {
        return new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
    }

    static void createChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);

        NotificationChannel newOrders = new NotificationChannel(
                CHANNEL_NEW, context.getString(R.string.channel_new), NotificationManager.IMPORTANCE_HIGH);
        newOrders.setDescription(context.getString(R.string.channel_new_desc));
        newOrders.setSound(sound(context, R.raw.order_new), notificationAudio());
        newOrders.enableVibration(true);
        newOrders.setVibrationPattern(RING_VIBRATION);
        newOrders.enableLights(true);
        newOrders.setLightColor(ContextCompat.getColor(context, R.color.fermi_red));
        newOrders.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);

        NotificationChannel confirmed = new NotificationChannel(
                CHANNEL_CONFIRMED, context.getString(R.string.channel_confirmed), NotificationManager.IMPORTANCE_HIGH);
        confirmed.setSound(sound(context, R.raw.order_confirmed), notificationAudio());
        confirmed.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);

        NotificationChannel cancelled = new NotificationChannel(
                CHANNEL_CANCELLED, context.getString(R.string.channel_cancelled), NotificationManager.IMPORTANCE_HIGH);
        cancelled.setSound(sound(context, R.raw.order_cancelled), notificationAudio());
        cancelled.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);

        NotificationChannel waiting = new NotificationChannel(
                CHANNEL_WAITING, context.getString(R.string.channel_waiting), NotificationManager.IMPORTANCE_LOW);
        waiting.setDescription(context.getString(R.string.channel_waiting_desc));
        waiting.setSound(null, null);
        waiting.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);

        manager.createNotificationChannels(Arrays.asList(newOrders, confirmed, cancelled, waiting));
    }

    /** Notification id within an order's tag: one slot per kind of alert. */
    private static int slot(String kind) {
        switch (kind) {
            case KIND_CONFIRMED: return 2;
            case KIND_CANCELLED: return 3;
            default: return 1;
        }
    }

    private static String channel(String kind) {
        switch (kind) {
            case KIND_CONFIRMED: return CHANNEL_CONFIRMED;
            case KIND_CANCELLED: return CHANNEL_CANCELLED;
            default: return CHANNEL_NEW;
        }
    }

    private static int rawSound(String kind) {
        switch (kind) {
            case KIND_CONFIRMED: return R.raw.order_confirmed;
            case KIND_CANCELLED: return R.raw.order_cancelled;
            default: return R.raw.order_new;
        }
    }

    /** Opens the order in the merchant app, or the orders list for a test. */
    private static PendingIntent openOrder(Context context, Alert alert, int requestCode) {
        String path = alert.orderId.isEmpty() ? "/orders" : "/orders?order=" + Uri.encode(alert.orderId);
        Intent intent = new Intent(context, FermiLauncherActivity.class)
                .setAction(Intent.ACTION_VIEW)
                .setData(Uri.parse(context.getString(R.string.origin) + path))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, requestCode, intent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void show(Context context, Alert alert, Bitmap picture) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return;

        String tag = alert.orderId.isEmpty() ? KIND_TEST : alert.orderId;
        int id = slot(alert.kind);
        int requestCode = (tag + ":" + id).hashCode();
        String firstLine = alert.body.contains("\n") ? alert.body.substring(0, alert.body.indexOf('\n')) : alert.body;
        int color = ContextCompat.getColor(context, R.color.fermi_red);

        // What a locked screen shows: no customer name, no products.
        Notification locked = new NotificationCompat.Builder(context, channel(alert.kind))
                .setSmallIcon(R.drawable.ic_stat_fermi)
                .setColor(color)
                .setContentTitle(alert.publicTitle)
                .build();

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channel(alert.kind))
                .setSmallIcon(R.drawable.ic_stat_fermi)
                .setColor(color)
                .setContentTitle(alert.title)
                .setContentText(firstLine)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(alert.body))
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setPublicVersion(locked)
                .setWhen(System.currentTimeMillis())
                .setShowWhen(true)
                .setAutoCancel(true)
                .setContentIntent(openOrder(context, alert, requestCode))
                // Before Android 8 there are no channels: sound and vibration go here.
                .setSound(sound(context, rawSound(alert.kind)))
                .setVibrate(alert.rings() ? RING_VIBRATION : null);
        if (picture != null) builder.setLargeIcon(picture);
        boolean test = KIND_TEST.equals(alert.kind);
        // Android 8+ removes the test by itself, which stops its sound on time;
        // the alarm below is inexact and covers older phones.
        if (test) builder.setTimeoutAfter(TEST_RING_FOR_MS);

        Notification notification = builder.build();
        if (alert.rings()) notification.flags |= Notification.FLAG_INSISTENT;

        try {
            NotificationManagerCompat.from(context).notify(tag, id, notification);
        } catch (SecurityException e) {
            // Notification permission withdrawn between the check and the post.
            return;
        }
        if (alert.rings()) scheduleRingTimeout(context, tag, id, requestCode, test ? TEST_RING_FOR_MS : RING_FOR_MS);
    }

    private static void scheduleRingTimeout(Context context, String tag, int id, int requestCode, long ringForMs) {
        Intent intent = new Intent(context, RingTimeoutReceiver.class)
                .putExtra(RingTimeoutReceiver.EXTRA_TAG, tag)
                .putExtra(RingTimeoutReceiver.EXTRA_ID, id);
        PendingIntent pending = PendingIntent.getBroadcast(context, requestCode, intent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        // Inexact but allowed in Doze: a few seconds late is fine for a stop.
        alarms.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                SystemClock.elapsedRealtime() + ringForMs, pending);
    }

    /** The ring the setup screen plays: the same channel and sound as a real order. */
    static void showTest(Context context) {
        show(context, new Alert(KIND_TEST, "", context.getString(R.string.test_title),
                context.getString(R.string.test_body), context.getString(R.string.test_title), ""), null);
    }
}

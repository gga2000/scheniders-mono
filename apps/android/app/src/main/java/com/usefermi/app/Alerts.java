package com.usefermi.app;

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
import android.service.notification.StatusBarNotification;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

/**
 * The phone's order alerts: one card per order that follows the order from
 * new to delivered, the night summary and Prime payments. The courier bar is
 * in {@link CourierBar}.
 *
 * Sounds are Ali's own (4 Dec 2026): his order sound once for a new order, his
 * confirm sound when a customer confirms on WhatsApp, his cancel sound for a
 * cancel, a door rejection or a parcel coming back. Every other change updates
 * the card silently, and only while the card is still on screen.
 */
final class Alerts {
    static final String KIND_NEW_ORDER = "new_order";
    static final String KIND_CONFIRMED = "customer_confirmed";
    static final String KIND_CANCELLED = "customer_cancelled";
    static final String KIND_TEST = "test";
    static final String KIND_DAY_SUMMARY = "day_summary";
    static final String KIND_COURIER_PAID = "courier_paid";
    /** «يحتاجك»: out of stock, wallet, a Prime problem, orders waiting. Rings with the cancel sound (1.7). */
    static final String KIND_NEEDS_YOU = "needs_you";
    /** A mention or a support reply: a silent note (1.7). */
    static final String KIND_TEAM_NOTE = "team_note";

    static final String SOUND_ORDER = "order";
    static final String SOUND_CONFIRM = "confirm";
    static final String SOUND_CANCEL = "cancel";

    // Channel ids carry a version: Android freezes a channel's sound once it is
    // made, so a new sound needs a new id.
    static final String CHANNEL_NEW = "new_orders_v3";
    static final String CHANNEL_CONFIRMED = "order_confirmed_v1";
    static final String CHANNEL_CANCELLED = "order_cancelled_v1";
    static final String CHANNEL_COURIER_BAR = "courier_bar_v1";
    static final String CHANNEL_DAY = "day_summary_v1";
    static final String CHANNEL_NEEDS_YOU = "needs_you_v1";

    /**
     * Channels of earlier versions, removed on start. new_orders_v2 had the coin
     * sound of 1.3 (Ali went back to his own sound in 1.4); new_orders_v1 had his
     * sound looping; orders_waiting_v1 held orders that rang 3 minutes unopened
     * back when a new order looped.
     */
    private static final String[] RETIRED_CHANNELS = {"new_orders_v1", "new_orders_v2", "orders_waiting_v1"};

    /** The test order leaves the shade by itself, so it is never mistaken for a real one. */
    static final long TEST_SHOWN_FOR_MS = 15 * 1000L;

    /** Each order has one card: its tag is the order id, its id is always this. */
    private static final int CARD_ID = 1;

    /**
     * Android drops an app's notifications past about 50, without a sound or an
     * error. The oldest cards leave first, so a new order always rings.
     */
    private static final int MAX_CARDS = 40;

    /** The card's four steps: New, Confirmed, Courier, Delivered. */
    private static final int STEPS = 4;

    private static final long[] RING_VIBRATION = {0, 600, 400, 600, 400, 600};

    private Alerts() {}

    /** One message, as the server sends it (supabase/functions/send-app-alert). */
    static final class Alert {
        final String kind;
        final String notificationId;
        final String orderId;
        final String title;
        final String body;
        final String publicTitle;
        final String image;
        /** order, confirm, cancel, or "" for a silent change. */
        final String sound;
        /** Change the order's card only if it is still on screen. */
        final boolean updateOnly;
        /** 0 New, 1 Confirmed, 2 Courier, 3 Delivered; -1 when the message has no steps. */
        final int stage;
        /** ok, wait, stop or done: the colour of the card. */
        final String tone;
        /** Customer's number in international digits, for Call and WhatsApp. */
        final String phone;
        final String actions;
        /** Where a tap goes inside the merchant app. */
        final String openPath;

        Alert(String kind, String notificationId, String orderId, String title, String body, String publicTitle,
              String image, String sound, boolean updateOnly, int stage, String tone, String phone,
              String actions, String openPath) {
            this.kind = kind;
            this.notificationId = orEmpty(notificationId);
            this.orderId = orEmpty(orderId);
            this.title = title;
            this.body = orEmpty(body);
            this.publicTitle = publicTitle == null || publicTitle.isEmpty() ? title : publicTitle;
            this.image = orEmpty(image);
            this.sound = orEmpty(sound);
            this.updateOnly = updateOnly;
            this.stage = stage;
            this.tone = orEmpty(tone);
            this.phone = orEmpty(phone);
            this.actions = orEmpty(actions);
            this.openPath = openPath != null && openPath.startsWith("/") ? openPath : "/orders";
        }

        /** Null when the message has no title, so there is nothing to show. */
        @Nullable
        static Alert from(Map<String, String> data) {
            String kind = data.get("kind");
            String title = data.get("title");
            if (kind == null || title == null || title.isEmpty()) return null;
            String sound = data.containsKey("sound") ? data.get("sound") : soundOfRoundOne(kind);
            int stage;
            try {
                stage = Integer.parseInt(orEmpty(data.get("stage")));
            } catch (NumberFormatException e) {
                stage = -1;
            }
            return new Alert(kind, data.get("notification_id"), data.get("order_id"), title, data.get("body"),
                    data.get("public_title"), data.get("image"), sound, "1".equals(data.get("update_only")),
                    stage, data.get("tone"), data.get("phone"), data.get("actions"), data.get("open_path"));
        }

        boolean isOrder() {
            return !orderId.isEmpty();
        }

        boolean rings() {
            return SOUND_ORDER.equals(sound);
        }

        boolean has(String action) {
            return Arrays.asList(actions.split(",")).contains(action);
        }
    }

    private static String orEmpty(@Nullable String s) {
        return s == null ? "" : s;
    }

    /** The sound of a message from a server older than 1.5, which sent no sound field. */
    private static String soundOfRoundOne(String kind) {
        switch (kind) {
            case KIND_NEW_ORDER:
            case KIND_TEST: return SOUND_ORDER;
            case KIND_CONFIRMED: return SOUND_CONFIRM;
            case KIND_CANCELLED: return SOUND_CANCEL;
            default: return "";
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
        cancelled.setDescription(context.getString(R.string.channel_cancelled_desc));
        cancelled.setSound(sound(context, R.raw.order_cancelled), notificationAudio());
        cancelled.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);

        // Silent, but in the status bar: default importance with no sound.
        NotificationChannel courierBar = new NotificationChannel(
                CHANNEL_COURIER_BAR, context.getString(R.string.channel_courier_bar), NotificationManager.IMPORTANCE_DEFAULT);
        courierBar.setDescription(context.getString(R.string.channel_courier_bar_desc));
        courierBar.setSound(null, null);
        courierBar.enableVibration(false);
        courierBar.setShowBadge(false);

        NotificationChannel day = new NotificationChannel(
                CHANNEL_DAY, context.getString(R.string.channel_day), NotificationManager.IMPORTANCE_DEFAULT);
        day.setDescription(context.getString(R.string.channel_day_desc));
        day.setSound(null, null);
        day.enableVibration(false);
        day.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);

        // Ali's cancel sound: something went wrong and someone should look.
        NotificationChannel needsYou = new NotificationChannel(
                CHANNEL_NEEDS_YOU, context.getString(R.string.channel_needs_you), NotificationManager.IMPORTANCE_HIGH);
        needsYou.setDescription(context.getString(R.string.channel_needs_you_desc));
        needsYou.setSound(sound(context, R.raw.order_cancelled), notificationAudio());
        needsYou.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);

        for (String retired : RETIRED_CHANNELS) manager.deleteNotificationChannel(retired);
        manager.createNotificationChannels(Arrays.asList(newOrders, confirmed, cancelled, courierBar, day, needsYou));
    }

    @Nullable
    private static String channelOf(String sound) {
        switch (sound) {
            case SOUND_ORDER: return CHANNEL_NEW;
            case SOUND_CONFIRM: return CHANNEL_CONFIRMED;
            case SOUND_CANCEL: return CHANNEL_CANCELLED;
            default: return null;
        }
    }

    private static int rawSound(String channel) {
        switch (channel) {
            case CHANNEL_CONFIRMED: return R.raw.order_confirmed;
            case CHANNEL_CANCELLED: return R.raw.order_cancelled;
            default: return R.raw.order_new;
        }
    }

    private static int toneColor(Context context, String tone) {
        switch (tone) {
            case "done": return ContextCompat.getColor(context, R.color.fermi_green);
            case "wait": return ContextCompat.getColor(context, R.color.fermi_amber);
            default: return ContextCompat.getColor(context, R.color.fermi_red);
        }
    }

    /** The order's card while it is in the shade, or null once it was opened or swiped away. */
    @Nullable
    static StatusBarNotification activeCard(Context context, String orderId) {
        if (orderId.isEmpty()) return null;
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        for (StatusBarNotification shown : manager.getActiveNotifications()) {
            if (shown.getId() == CARD_ID && orderId.equals(shown.getTag())) return shown;
        }
        return null;
    }

    /** True when the message would change nothing on this phone, so nothing needs fetching. */
    static boolean nothingToShow(Context context, Alert alert) {
        if (!alert.isOrder()) return false;
        boolean silent = alert.updateOnly || channelOf(alert.sound) == null;
        return silent && activeCard(context, alert.orderId) == null;
    }

    static PendingIntent open(Context context, String path, int requestCode) {
        Intent intent = new Intent(context, FermiLauncherActivity.class)
                .setAction(Intent.ACTION_VIEW)
                .setData(Uri.parse(context.getString(R.string.origin) + path))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, requestCode, intent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static PendingIntent outside(Context context, Intent intent, int requestCode) {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, requestCode, intent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Takes the oldest cards out of the shade until one more fits; a «يحتاجك» note stays. */
    private static void makeRoom(Context context, String tag) {
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        List<StatusBarNotification> cards = new ArrayList<>();
        for (StatusBarNotification shown : manager.getActiveNotifications()) {
            // No tag: the courier bar, or a group header Android made itself.
            if (shown.getId() != CARD_ID || shown.getTag() == null) continue;
            // The same card again takes no new place.
            if (shown.getTag().equals(tag)) return;
            if (!shown.getTag().startsWith(KIND_NEEDS_YOU)) cards.add(shown);
        }
        cards.sort(Comparator.comparingLong(StatusBarNotification::getPostTime));
        for (int i = 0; i <= cards.size() - MAX_CARDS; i++) {
            manager.cancel(cards.get(i).getTag(), CARD_ID);
        }
    }

    private static void post(Context context, String tag, int id, Notification notification) {
        makeRoom(context, tag);
        try {
            NotificationManagerCompat.from(context).notify(tag, id, notification);
        } catch (SecurityException e) {
            // Notification permission withdrawn between the check and the post.
        }
    }

    /** An order's card, or the test ring. */
    static void show(Context context, Alert alert, @Nullable Bitmap picture) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return;

        String tag = alert.isOrder() ? alert.orderId : KIND_TEST;
        StatusBarNotification shown = activeCard(context, alert.orderId);
        String channel = alert.updateOnly ? null : channelOf(alert.sound);
        boolean silent = channel == null;
        if (silent) {
            // A quiet change: only a card still on screen follows the order. It
            // keeps its channel, so it stays where it is in the shade.
            if (shown == null) return;
            channel = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? shown.getNotification().getChannelId() : CHANNEL_NEW;
        }

        int requestCode = (tag + ":open").hashCode();
        int color = toneColor(context, alert.tone);
        String firstLine = alert.body.contains("\n") ? alert.body.substring(0, alert.body.indexOf('\n')) : alert.body;

        // What a locked screen shows: no customer name, no products, no buttons.
        Notification locked = new NotificationCompat.Builder(context, channel)
                .setSmallIcon(R.drawable.ic_stat_fermi)
                .setColor(color)
                .setContentTitle(alert.publicTitle)
                .build();

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channel)
                .setSmallIcon(R.drawable.ic_stat_fermi)
                .setColor(color)
                .setContentTitle(alert.title)
                .setContentText(firstLine)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setPublicVersion(locked)
                .setWhen(System.currentTimeMillis())
                .setShowWhen(true)
                .setAutoCancel(true)
                .setSilent(silent)
                .setContentIntent(open(context, alert.openPath, requestCode));
        if (!silent) {
            // Before Android 8 there are no channels: sound and vibration go here.
            builder.setSound(sound(context, rawSound(channel)))
                    .setVibrate(alert.rings() ? RING_VIBRATION : null);
        }
        steps(context, builder, alert);
        actions(context, builder, alert, tag);
        if (picture != null) builder.setLargeIcon(picture);
        if (KIND_TEST.equals(alert.kind)) builder.setTimeoutAfter(TEST_SHOWN_FOR_MS);

        post(context, tag, CARD_ID, builder.build());
    }

    /** The four-step track (Android 16: segmented bar; older: a plain bar above the step log). */
    private static void steps(Context context, NotificationCompat.Builder builder, Alert alert) {
        if (alert.stage < 0) {
            builder.setStyle(new NotificationCompat.BigTextStyle().bigText(alert.body));
            return;
        }
        int filled = Math.min(alert.stage + 1, STEPS);
        if (Build.VERSION.SDK_INT >= 36) {
            int color = "done".equals(alert.tone) || "ok".equals(alert.tone)
                    ? ContextCompat.getColor(context, R.color.fermi_green)
                    : toneColor(context, alert.tone);
            NotificationCompat.ProgressStyle style = new NotificationCompat.ProgressStyle()
                    .setStyledByProgress(true)
                    .setProgress(filled);
            for (int i = 0; i < STEPS; i++) {
                style.addProgressSegment(new NotificationCompat.ProgressStyle.Segment(1).setColor(color));
            }
            // Title (latest step), one line (amount, place, products) and the track:
            // the progress template has no room for the step log.
            builder.setStyle(style);
        } else {
            builder.setStyle(new NotificationCompat.BigTextStyle().bigText(alert.body))
                    .setProgress(STEPS, filled, false);
        }
    }

    /** Call, WhatsApp and Open, as the server lists them for this step. */
    private static void actions(Context context, NotificationCompat.Builder builder, Alert alert, String tag) {
        if (!alert.phone.isEmpty() && alert.has("call")) {
            Intent dial = new Intent(Intent.ACTION_DIAL, Uri.parse("tel:+" + alert.phone));
            builder.addAction(0, context.getString(R.string.action_call), outside(context, dial, (tag + ":call").hashCode()));
        }
        if (!alert.phone.isEmpty() && alert.has("whatsapp")) {
            Intent chat = new Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/" + alert.phone));
            builder.addAction(0, context.getString(R.string.action_whatsapp), outside(context, chat, (tag + ":whatsapp").hashCode()));
        }
        if (alert.has("open")) {
            builder.addAction(0, context.getString(R.string.action_open), open(context, alert.openPath, (tag + ":button").hashCode()));
        }
    }

    /** The night summary and Prime payments: silent, one card each. */
    static void showNote(Context context, Alert alert) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return;
        // One summary at a time; each payment and each note its own card.
        String tag = KIND_DAY_SUMMARY.equals(alert.kind) ? alert.kind : alert.kind + ":" + alert.notificationId;
        // A «يحتاجك» note rings with Ali's cancel sound; every other note is silent.
        boolean rings = KIND_NEEDS_YOU.equals(alert.kind) && SOUND_CANCEL.equals(alert.sound);
        String channel = rings ? CHANNEL_NEEDS_YOU : CHANNEL_DAY;
        int color = ContextCompat.getColor(context, R.color.fermi_red);
        String firstLine = alert.body.contains("\n") ? alert.body.substring(0, alert.body.indexOf('\n')) : alert.body;

        Notification locked = new NotificationCompat.Builder(context, channel)
                .setSmallIcon(R.drawable.ic_stat_fermi)
                .setColor(color)
                .setContentTitle(alert.publicTitle)
                .build();

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channel)
                .setSmallIcon(R.drawable.ic_stat_fermi)
                .setColor(color)
                .setContentTitle(alert.title)
                .setContentText(firstLine)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(alert.body))
                .setCategory(rings ? NotificationCompat.CATEGORY_REMINDER : NotificationCompat.CATEGORY_STATUS)
                .setPriority(rings ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setPublicVersion(locked)
                .setWhen(System.currentTimeMillis())
                .setShowWhen(true)
                .setAutoCancel(true)
                .setSilent(!rings)
                .setContentIntent(open(context, alert.openPath, (tag + ":open").hashCode()));
        post(context, tag, CARD_ID, builder.build());
    }

    /** The ring the setup screen plays: the same channel and sound as a real order. */
    static void showTest(Context context) {
        show(context, new Alert(KIND_TEST, "", "", context.getString(R.string.test_title),
                context.getString(R.string.test_body), context.getString(R.string.test_title), "",
                SOUND_ORDER, false, -1, "", "", "", "/orders"), null);
    }
}

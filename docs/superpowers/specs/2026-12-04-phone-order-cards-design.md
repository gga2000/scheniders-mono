> **Design as written, kept for history.** Written 2026-12-04. It explains why something was built this way; the code is what is true now. For what is current see [docs/README.md](../../README.md).

# Fermi Android app 1.5: one card per order and a live courier bar

Owner decision (Ali, 2026-12-04, option C on the concept page): every order gets one card on the
phone that updates as the order moves, plus a bar at the top of the phone with today's deliveries.
Sounds and buttons as drawn: new order rings with his order sound once, a customer confirming on
WhatsApp plays his confirm sound, a cancel, a door rejection or a parcel coming back plays his cancel
sound, and everything else updates silently. Nobody gets a sound for a change they made themselves.

Round 1 (one ring per new order): `2026-12-04-android-order-alerts-design.md`.

## Why

Shop #100012, daily average over the 30 days to 2026-12-04: 4.1 new orders, 3.0 handed to courier,
2.3 confirmed, 2.2 delivered, 1.2 no answer, 0.8 cancelled, 1.0 rejected or coming back. About
17 events a day. One alert per event (option B) would pile up 17 notifications; one card per order
keeps it to about 4, and the bar answers "how is today going" without opening the app.

## Events

| Kind | Notification row | Sound | Card stage | Buttons |
|---|---|---|---|---|
| `new_order` | `order.created`, status `new` or `confirmed` | order (rings) | New | Call · WhatsApp · Open |
| `customer_confirmed` | `order.status_changed`, actor `Automation`, `→ confirmed` from `new`/`contacted`/`no_response` | confirm | Confirmed | Open |
| `confirmed` | `→ confirmed` by a person | none | Confirmed | Open |
| `no_answer` | `→ no_response` | none | New, waiting | Call · WhatsApp |
| `customer_cancelled` | actor `Automation`, `→ cancelled` from `new`/`contacted`/`no_response` | cancel | New, stopped | Call · Open |
| `cancelled` | `→ cancelled` otherwise | none | stopped | Call · Open |
| `with_courier` | `→ in_transit` | none | Courier | Open |
| `delivered` | `→ delivered` | none | Delivered, green | Open |
| `rejected` | `→ rejected` | cancel | Courier, stopped | Call · Open |
| `returning` | `→ return_pending` | cancel | Courier, stopped | Call · Open |
| `courier_paid` | `prime.payment` (audience user) | none | own notification | tap opens /prime |
| `day_summary` | cron, 23:00 Baghdad | none | own notification | tap opens /orders |

`contacted`, `completed`, `suspended`, refunds and bulk changes send nothing.

The person who made a change still gets the card update and the bar, but silently: their phone
receives it as an update-only message. `courier_paid` goes only to the notification's recipient.

## Shape

```
notifications row ─► dispatch_app_alert (SQL trigger)
                       classifies the kind (table above), picks the phones:
                       devices      = active members' phones, alerts on, not the actor
                       self_devices = the actor's own phones (silent, update only)
                       ▼
                     send-app-alert (edge fn): reads the order, its last 3 status changes,
                       the customer's phone, and for courier kinds the shop's counts for today
                       ▼  one FCM data message per phone (HIGH when it sounds, NORMAL when silent)
                     FermiMessagingService ─► Alerts: order card, courier bar, summary

pg_cron 0 20 * * * (23:00 Baghdad) ─► send_app_day_summaries() ─► send-app-alert kind day_summary
```

## Message fields (server → phone)

Existing: `kind, notification_id, order_id, order_number, title, body, public_title, image`.

New, all optional strings (a 1.4 phone ignores them, and ignores kinds it does not know):

| Field | Meaning |
|---|---|
| `sound` | `order`, `confirm`, `cancel` or `none`: picks the channel |
| `update_only` | `1`: change the order's card only if it is still on screen; never bring back a card the person swiped away or opened |
| `stage` | 0 New, 1 Confirmed, 2 Courier, 3 Delivered |
| `tone` | `ok`, `wait` (amber), `stop` (red), `done` (green) |
| `phone` | customer's number in international digits (`9647…`), for Call and WhatsApp |
| `actions` | comma list of `call`, `whatsapp`, `open` |
| `open_path` | path inside app.usefermi.com that a tap opens |
| `bar_title`, `bar_text`, `bar_chip` | the courier bar's words; chip is the short status-bar text |
| `bar_day`, `bar_at`, `bar_until` | Baghdad date, when the counts were read (ms), when the bar leaves (ms, 23:00) |

The server writes every word, in the person's language (`notification_settings.locale`, Arabic by
default, Iraqi dialect). The phone keeps no order data of its own.

## The phone

- One card per order: tag = order id, id = 1. A sounding event posts on its sound's channel; a silent
  event looks the card up in the active notifications and, only if it is there, reposts it on the same
  channel with `setSilent(true)`, so it stays in the alerting part of the shade.
- Android 16 and newer: `NotificationCompat.ProgressStyle` with four equal segments (New, Confirmed,
  Courier, Delivered) filled to the stage, coloured by tone. Older: the standard progress bar plus the
  full text (amount, place, products, last status changes).
- Buttons: Call opens the dialer (`ACTION_DIAL`, no permission), WhatsApp opens `https://wa.me/<digits>`,
  Open opens the order. Locked screen: title without the customer's name, no buttons.
- Courier bar: tag `courier_bar`, ongoing, silent, `setRequestPromotedOngoing(true)` with a short chip
  (Live Update on Android 16+, Samsung's Now Bar on One UI 8), `POST_PROMOTED_NOTIFICATIONS` in the
  manifest. It leaves at 23:00 Baghdad. Counts older than the last shown ones are dropped. If the
  person swiped it away today, it stays away until tomorrow (Live Update rule: never repost a dismissed
  update).
- Channels: `new_orders_v3`, `order_confirmed_v1`, `order_cancelled_v1` (renamed "Cancelled or coming
  back"), new `courier_bar_v1` and `day_summary_v1` (both silent, default importance).

## Night summary

At 23:00 Baghdad, for every shop (not the demo store) with at least one phone and at least one new or
delivered order today: new orders, delivered, with courier now, rejected or coming back, cancelled.
Admins also see the value delivered today; employees see counts only.

## Not in this round

Confirming an order from the notification, first-to-open clears the card on other phones, an app badge,
and a courier-bar setting in the web app.

## Verification

- SQL: replay a sample of last week's notification rows through the classifier and check each kind.
- Edge function: a dry run per kind against a real order, read back from `notification_deliveries`.
- Phone: signed APK checked with apksigner and aapt2; Ali's phone gets a test card per kind.

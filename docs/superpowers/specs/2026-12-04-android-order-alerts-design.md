> **Design as written, kept for history.** Written 2026-12-04. It explains why something was built this way; the code is what is true now. For what is current see [docs/README.md](../../README.md).

# Fermi Android app: new orders ring on the phone (round 1)

Owner decision (Ali, 2026-12-04): a Fermi Android app, shipped as an APK first and on Play later.
Every teammate with the app rings for a new order and can mute their own phone. A customer
confirming or cancelling on WhatsApp plays one short sound. Everything else stays silent on the phone.

## Why

Measured on production, 2026-12-03:

- One browser on the whole platform had web push on. None of shop #100012's six teammates had it.
- 18% of the pushes that browser got in 30 days were new orders; status changes and carts buried them.
- 36 of 201 "new order" notifications in 30 days were `pending_checkout` rows (abandoned checkouts).
- Web push cannot play our own sound or keep ringing.

## Shape

```
order row ─► notifications row ─► trg_dispatch_app_alert (new, SQL)
                                      │ classifies: new_order | customer_confirmed | customer_cancelled
                                      │ picks phones: app_devices of active members, alerts_on, not the actor
                                      ▼
                         edge fn send-app-alert ─► FCM HTTP v1 (data message, priority HIGH)
                                      │                     ▼
                                      ▼            Android app: FermiMessagingService
                         notification_deliveries   builds the notification on its own channel:
                         (channel 'app')           new_orders  = order_new.mp3, plays once
                                                   order_confirmed / order_cancelled = one short sound
```

The web push path (`dispatch_notification` → `send-order-push`) is untouched.

### Which events ring

| Kind | Notification | Rule |
|---|---|---|
| `new_order` | `order.created` | `payload.new_status` in (`new`, `confirmed`) — never `pending_checkout` |
| `customer_confirmed` | `order.status_changed` | actor `Automation`, `new → confirmed` from `new`, `contacted`, `no_response` |
| `customer_cancelled` | `order.status_changed` | actor `Automation`, `→ cancelled` from the same three |

### The app

- Trusted Web Activity (androidbrowserhelper): the merchant app runs in Chrome's engine, so Google
  sign-in, passkeys, label printing and `wa.me` links behave exactly as in Chrome. A WebView would break
  Google sign-in and passkeys.
- Native Java part: Firebase Messaging service, three notification channels with our sounds, a first-run
  screen (notification permission + test ring), and token refresh.
- Every alert plays its sound once (Ali, 4 Dec 2026, after his phone test; 1.0 to 1.2 looped a new
  order until opened, for up to 3 minutes). The order stays in the shade until opened or swiped. A test
  ring (setup screen or Settings) plays once and leaves the shade after 15 seconds.
- Android freezes a channel's sound when the channel is made, so a new sound means a new channel id
  (`new_orders_v3` in 1.4); the app deletes the retired channels on start.
- New-order sound: Ali's own `order_new.mp3` (the same file as the web dashboard's order sound). 1.3 tried a
  Mixkit coin sound; after hearing it on his phone Ali went back to his own sound in 1.4, played once.
- Package `com.usefermi.app`. Firebase is initialised from build config, so the app builds and runs
  before the Firebase project exists; alerts start once it does.
- Crashes reach us: the app saves a crash's stack before Android closes it and posts it to
  `/api/app/crash` on the next start (`app_crash_reports`, staff read it with SQL). Chrome's TWA
  quality reports (a 404 or 5xx page, a page failing offline, a failed app link check) go the same
  way as thread `chrome-quality`; androidbrowserhelper's default is to crash the app on purpose.
- The manifest must declare androidbrowserhelper's `ManageDataLauncherActivity`: version 2.8.0
  enables it on every TWA launch (the "Site settings" shortcut) and throws when it is missing. That
  crashed 1.0 and 1.1 on every open on the first phone test (4 Dec, Android 17, found through the
  crash reports above). It is also the app's "Manage storage" screen.
- The setup screen opens the merchant app in a new task, as the home screen icon does; otherwise the
  TWA launcher restarts itself and the restarted copy can close as "already open".

### Linking a phone to a person

The phone makes an install id and a 256-bit secret once. Every launch opens
`https://app.usefermi.com/orders#fermi-app=<id>.<secret>&fcm=<token>&v=<version>`. The fragment never
reaches a server. The web app reads it, removes it from the address, and posts it with the signed-in
user's bearer token to `POST /api/app/devices`. The server stores the secret's SHA-256, never the secret.
The tenant is the caller's resolved active store, never a client value.

Token refresh while the app is closed: `POST /api/app/devices/token` with the install id and secret.

### Google Play's copy (1.6)

Ali, 2026-12-04: Google Play's copy of the app sells nothing; the web version keeps every payment. When
Google Play installed the app (installer `com.android.vending`), the fragment ends `&store=play`. The
web app keeps that flag in sessionStorage (this app tab only: Chrome on the same phone shares the app's
cookies and localStorage, and must keep paying) and `usePlayApp()` reads it. There, plan and wallet show
as status only: no top-up, plan change, add-on, paid WhatsApp wording, pay-from-wallet, or buy-a-branch,
and no words that ask for payment or say where to pay. The computer, browsers and the APK from our own
site are unchanged.

### Data

`app_devices` (RLS on): id, user_id, tenant_id, secret_hash, fcm_token, app_version, device_label,
alerts_on, created_at, last_seen_at. Members can read their own phones' safe columns only; every write
goes through the server routes. A token belongs to one install (unique). `notification_deliveries.channel`
gains `app`.

### Muting and testing

Settings → notifications shows, inside the app, a switch "رنّ الطلبات الجديدة على هذا الموبايل" that flips
`alerts_on` for this phone. Android's own per-channel settings also work.

Next to it, "جرّب الرنة" calls `send_app_test_ring(device)` (SQL, the caller's own phone only), which
posts `{kind: "test"}` to `send-app-alert`: the ring comes through the server and Firebase exactly like a
real order. The app's first-run test ring is local and only proves the speaker.

### Install

`/android` (public): download button, three-step picture guide for "allow installs from Chrome", and a
test-ring promise. Settings shows a QR to `/android` for scanning from the computer. The APK is served
from `app.usefermi.com/downloads/fermi.apk`.

## Not in round 1

- Confirm from the lock screen. Confirming must run as the person, through the same checks as the Orders
  page; round 1 opens the order (`/orders?order=<id>`) and the person confirms there.
- First-to-open clears the others, battery-saver check, icon badge, update prompt,
  phone list (round 2). Play Store listing (round 3, Play build hides payment pages).

## Verification

- SQL: classification and recipient rules checked against the last 30 days of notifications.
- Unit tests for the fragment parser and the server routes' validation.
- APK builds locally; installed check of channels and test ring is Ali's Samsung test.
- `pnpm type-check`, `pnpm lint`, relevant vitest.

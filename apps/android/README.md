# Fermi Android app

A Trusted Web Activity around `https://app.usefermi.com` (Chrome's engine, so
Google sign-in, passkeys, label printing and WhatsApp links work as in Chrome),
plus a native part that rings for new orders. Design:
`docs/superpowers/specs/2026-12-04-android-order-alerts-design.md`.

- Package `com.usefermi.app`, min Android 7 (API 24).
- Push: Firebase Cloud Messaging. The app's public Firebase identifiers live in
  `gradle.properties`; the server's sending key is the `FCM_SERVICE_ACCOUNT`
  edge-function secret used by `supabase/functions/send-app-alert`.
- Linking a phone to a person: `Device.java` here, `lib/android-app.ts` on the web.

## Build

Needs JDK 17+ and the Android SDK (platform 36).

```sh
cd apps/android
./gradlew assembleRelease            # unsigned, what CI builds
```

Signed build (the APK people install): set `FERMI_KEYSTORE_FILE` (path to the
upload key `.jks`, alias `fermi`) and `FERMI_KEYSTORE_PASSWORD`, then run the
same command. Copy `app/build/outputs/apk/release/app-release.apk` to
`apps/platform/public/downloads/fermi.apk` and raise `versionCode` in
`app/build.gradle` for every release, and raise `ANDROID_LATEST_VERSION`
(`apps/platform/lib/android-app.ts`) for each copy that is really out: older
phones then show a line to update.

The upload key's SHA-256 must stay in `ANDROID_SIGNING_SHA256`
(`apps/platform/lib/android-app.ts`), which serves
`/.well-known/assetlinks.json`. A different key means phones must uninstall
the app to update it, so never replace the key.

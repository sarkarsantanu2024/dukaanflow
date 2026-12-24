# Halkhata for Android (TWA)

The Android app is the website opened full screen by Chrome: a Trusted Web
Activity. It opens `https://halkhata.nexvoratechnologies.co.in/start`, which
shows signup to a new owner and goes straight into the shop for one already
signed in on that phone.

**Most changes need no new upload.** Anything deployed to the website is in
the app immediately. Rebuild and upload only when something in this folder
changes: the name, icon, colours, start address or version.

| What | Value |
|---|---|
| Package name | `in.co.nexvoratechnologies.halkhata` |
| Opens | `https://halkhata.nexvoratechnologies.co.in/start` |
| Upload key | `G:/1.AI-project/APP-Signing-Details/halkhata-android-signing/` (keystore + passwords), **never in git** |
| Upload key SHA-256 | `7F:75:44:80:BA:0B:44:E1:DE:4E:84:22:6C:08:89:85:EF:82:DA:04:E6:54:A9:C0:56:BE:18:5A:B4:0A:E0:7B` |

## Build

Needs JDK 17 and the Android SDK (both already on the development PC).

```
cd android
gradlew.bat bundleRelease assembleRelease
```

- `app/build/outputs/bundle/release/app-release.aab`: upload this to Play.
- `app/build/outputs/apk/release/app-release.apk`: install directly on a phone to test.

Before every Play upload, raise `versionCode` by one in `app/build.gradle`.

## The address bar problem, and assetlinks.json

Chrome hides its address bar only when the website lists the app's signing
key in `public/.well-known/assetlinks.json`. If the bar shows, that file is
wrong or not deployed.

**After the first Play upload, add Google's key too.** With Play App Signing,
Google re-signs the app with its own key before it reaches phones. Copy the
"App signing key certificate" SHA-256 from Play Console → Test and release →
Setup → App signing, add it to `sha256_cert_fingerprints` in
`public/.well-known/assetlinks.json` (keep the upload key's too), and deploy
the website. Check at
<https://developers.google.com/digital-asset-links/tools/generator>.

## Back up the upload key

Copy `G:/1.AI-project/APP-Signing-Details/halkhata-android-signing/` somewhere safe (a USB stick,
a password manager). If it is lost, Play can reset the upload key, but that
takes a support request and some days.

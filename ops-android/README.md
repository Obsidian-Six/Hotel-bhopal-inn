# Daily Ops Android app

A small Android app (Trusted Web Activity) that opens https://ops.hotelbhopalinn.com full screen, for staff phones where the browser cannot add an icon. Website changes show in it with no new app file.

Build (needs the Android SDK and the signing key, which is **not** in this repository):

    gradle :app:assembleRelease -PkeyDir=/path/to/key-folder
    cp app/build/outputs/apk/release/app-release.apk ../ops-demo/app/daily-ops.apk

- Raise `versionCode` for every new file, and sign with the same key, or phones refuse the update.
- The key's fingerprint is in `ops-demo/app/.well-known/assetlinks.json`. That file must be live on the site, or the app shows an address bar.

# Aegis Academy iOS setup

This repo includes a Capacitor iOS shell around the existing React/Vite app. The native app name is **Aegis Academy** and the bundle ID is `com.aegisacademy.app`.

The iPhone build talks to the production Worker at `https://aegis-academy.yordan-borges.workers.dev`. Web deployments keep same-origin `/api` requests.

## What you need

- A Mac with Xcode 16 or newer
- Node.js 22
- An Apple ID (a free Apple ID is enough to install on your own iPhone)
- An iPhone with Developer Mode enabled

Sign-in on device needs the Worker CORS and native session changes from this branch to be deployed. This setup does not deploy Cloudflare. Until that Worker deploy happens, the app can still open and guest study can use on-device storage, but account sign-in against production will fail.

## Open the project in Xcode

From the repository root:

```bash
npm ci
npm run build:ios
npx cap open ios
```

`npm run build:ios` typechecks, builds `dist`, and copies the web assets into the iOS project.

In Xcode, open `ios/App/App.xcodeproj` if Capacitor does not launch it.

## Install on your iPhone with a free Apple ID

1. Connect the iPhone with a cable and unlock it. Trust the Mac if asked.
2. On the iPhone, open **Settings → Privacy & Security → Developer Mode**, turn it on, and restart if iOS asks.
3. In Xcode, select the **App** target → **Signing & Capabilities**.
4. Check **Automatically manage signing**.
5. Choose your Personal Team (your Apple ID). If it is missing, add the Apple ID in **Xcode → Settings → Accounts**.
6. Keep the bundle identifier `com.aegisacademy.app`. If Xcode says the ID is unavailable, append a unique suffix for local testing only, then change it back before any App Store upload.
7. Select your iPhone as the run destination and press Run.
8. On the iPhone, open **Settings → General → VPN & Device Management** and trust the developer certificate.

Free Apple ID installs expire after 7 days. Run the app from Xcode again to refresh it.

## After web changes

```bash
npm run build:ios
```

Then run again from Xcode. Native plugin or `capacitor.config.ts` changes also need `npx cap sync ios`.

## TestFlight notes

TestFlight needs a paid Apple Developer Program membership.

1. Create an App Store Connect app with bundle ID `com.aegisacademy.app`.
2. In Xcode, set a unique version/build, select **Any iOS Device**, then **Product → Archive**.
3. Distribute the archive to App Store Connect.
4. In App Store Connect, add the build to TestFlight and invite testers.

App Store / TestFlight review notes:

- The iOS app does not offer Stripe checkout or in-app upgrades. Pro billing stays on the website.
- The app uses HTTPS only (`ITSAppUsesNonExemptEncryption` is false).
- Account sessions on iOS use a bearer token because the WebView origin is `capacitor://localhost`, which cannot rely on the website’s `SameSite=Lax` cookie.

## Native API behavior

- Native: `/api/*` goes to `VITE_API_BASE_URL`, default `https://aegis-academy.yordan-borges.workers.dev`.
- Web: `/api/*` stays relative, so Cloudflare Workers web deploys are unchanged.
- Allowed native origins: `capacitor://localhost`, `ionic://localhost`, and `https://localhost`.
- Web sign-in still uses the HttpOnly `aegis-academy_session` cookie.

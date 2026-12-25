# Mobile app conversion guide (Capacitor)

The web app is already a PWA and every feature uses `/api/v1`, so native apps reuse the same backend.

1. `npm i @capacitor/core @capacitor/cli && npx cap init` in a new `apps/mobile` (or point Capacitor at the deployed URL for a thin shell).
2. Auth: call `/auth/otp/verify` with header `X-Client: native` to receive a session token; send `Authorization: Bearer <token>` (no cookies/CSRF needed). Store the token in Keychain/Keystore (`@capacitor/preferences` + secure storage plugin).
3. Plugins: Camera (prescription capture), Geolocation, Push Notifications (FCM/APNs), App/Network status, Haptics.
4. **Delivery partner background location**: browsers pause tracking in the background. Use a background-geolocation plugin with a foreground service (Android) / "Always" permission with clear disclosure (iOS); only track while the partner is online; post to `/delivery/ping` (server already ignores offline pings).
5. Realtime: same Socket.IO token flow; fall back to push when the app is backgrounded.
6. Add `ALLOWED_ORIGINS=capacitor://localhost,http://localhost` if the shell calls the API cross-origin with cookies.
7. Store listings require privacy disclosures for health data, location and camera usage.

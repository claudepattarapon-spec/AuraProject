# Aura – working notes

## v1.9.0 – Supabase Auth + RLS (2026-12-18) — ใช้ระบบนี้แทนส่วน aura_* ด้านล่าง
- Schema: `supabase/schema.sql` (tables `devices`, `user_rooms`; RLS; RPC `claim_device`, `board_poll`, `board_codes`, `board_update`).
- Web: `src/lib/supabase.ts` uses `@supabase/supabase-js` (PKCE session). Login/signup/reset/Google in `src/lib/auth.ts`; `user_rooms` in `src/lib/userRooms.ts`; device row via `devices` (owner-only by RLS).
- Board: `firmware/src/main.cpp` calls RPC with `DEVICE_ID` + `DEVICE_SECRET` (never commit the real values).
- Pairing: a signed-in user enters the device `claim_code` on Home → `claim_device`.
- Bluetooth (Web Bluetooth) works without login/Wi-Fi; Wi-Fi credentials are sent to the board over BLE.
- Old `aura_*` tables are obsolete: enable RLS on them (or drop) once everyone has moved.
- Deploy: GitHub Pages via `.github/workflows/deploy.yml` (base `/AuraProject/`). Add the Pages URL to Supabase Auth → URL Configuration.

## Supabase (correct project)
- URL: https://twzcenaphivnxqxivmvl.supabase.co
- Publishable key: sb_publishable_E5Ayu68ulGKy_-slGRIX5w_dGQ280oi
- Device table `aura_device`, row `id = 1`
  - Columns: id, fan_on, fan_trigger, learn_mode ('none'|'on'|'off'), online, last_command, presence_detected, absence_timer_min, timer_enabled, neopixel_color, neopixel_brightness, updated_at, captured_ir_on, captured_ir_off, sync_ir_trigger
  - Writes: PATCH `/rest/v1/aura_device?id=eq.1` with apikey + Bearer publishable key.
  - Board sends `{"online": true, updated_at: now()}` about every 3 s; `isBoardOnline` requires `online === true` and heartbeat age <= 8000 ms.
  - After a successful learn the board writes the code to `captured_ir_on` / `captured_ir_off`; the web app pushes saved codes back with `sync_ir_trigger: true`.
- Users table `aura_users`
  - Columns: id (uuid, default), email, phone (not null), password, auth_provider (default 'email'), created_at.
  - Select/insert/update work with the publishable key.
  - DELETE is filtered by RLS: response 200 with `content-range: */0`, so public-key deletes remove nothing.
  - Three test rows were anonymized to `deleted-probe-1@aura.invalid`, `deleted-probe-2@aura.invalid`, `deleted-e2e-1@aura.invalid`; delete them from the Supabase SQL editor:
    ```sql
    delete from public.aura_users where email like 'deleted-%@aura.invalid';
    ```
- User rooms table `aura_user_rooms`
  - Columns: id (uuid), user_email, room_key, room_name, device_name (default 'พัดลม / แอร์'), ir_on_code (default ''), ir_off_code (default ''), updated_at.
  - `room_key` is the local room id (`room-1` for the default room, generated ids for added rooms).
  - Select/insert/patch/delete work with the publishable key. DELETE was re-verified on 2026-12-05; if a future RLS policy blocks it, `deleteUserRoom` falls back to a tombstone row (`room_key` starts `deleted:`, `room_name` = `__deleted__`) that the app filters out.
  - `__device__` is a hidden row used only for the board's learned IR codes; it is never rendered as a room card.
  - Test rows have been cleaned.

## Accounts and stats gate (2026-12-05)
- `src/lib/auth.ts`: `aura_users` REST service, phone/email normalization, SHA-256 password hashing (`sha256$<hex>`), legacy plain-text comparison, login/register/reset, Google OAuth start and callback.
- `src/state/profileStore.tsx`: storage key `aura.profile.v2`, stores email/provider/signedInAt/settings. Old `aura.profile.v1` fake login is intentionally ignored; only notification settings are migrated.
- `src/pages/ProfilePage.tsx`: tabs ล็อคอิน / สมัครสมาชิก, Google button, forgot-password flow, logged-in email + provider + ออกจากระบบ, existing theme/LINE Notify cards.
- `src/pages/StatsPage.tsx`: `StatsPage` gates on `email`; locked screen shows "กรุณาล็อคอิน" and a button to `/profile`; `StatsContent` contains the original stats UI.
- `src/App.tsx`: `OAuthGate` consumes `oauthEvent` from profileStore, shows a toast and navigates to `/profile` after Google returns.
- Validation: email format, phone 9–15 digits (normalizes +66 to 0), password >= 6, confirm password match, duplicate email check.
- Google uses Supabase Auth implicit OAuth (`/auth/v1/authorize?provider=google&flow_type=implicit&redirect_to=<origin>`), then `/auth/v1/user` and upserts the email into `aura_users`.

## Room names and IR codes per account (2026-12-05)
- `src/lib/userRooms.ts`: `aura_user_rooms` REST service; normalizes email, finds by `user_email + room_key`, PATCHes or INSERTs, filters tombstones, and `pickPrimaryRoomCodes` prefers `__device__` codes then legacy `room-1` codes.
- `src/components/RenameRoomModal.tsx`: pencil dialog on each home room card; saves `room_name` to `aura_user_rooms` when logged in, otherwise renames locally and asks the user to log in for permanent storage.
- `src/components/UserRoomSync.tsx`: mounted once inside `RoomProvider`; after login and the first device row, loads saved rooms and applies names (`applyRemoteRooms`), then pushes saved IR codes to `aura_device` with `sync_ir_trigger: true`.
- `src/state/roomStore.tsx`: `setRoomName`, `applyRemoteRooms` (match by id, append missing, ensure states), still persisted in `aura.rooms.v3`.
- Learn capture: when `useAuraDevice` sees `learn_mode` go from on/off to none with `last_command` LEARNED_ON/OFF, `UserRoomSync` reads `captured_ir_on/off` and saves them to the logged-in account's hidden `__device__` row.
- If the account has no saved codes, the current device codes are only recorded as a baseline; codes captured after that login are saved, so one user's codes are not copied into another account.
- Restore: on every login the app PATCHes `{captured_ir_on, captured_ir_off, sync_ir_trigger: true}` so the ESP32-C6 can reuse the old codes without re-learning. The board is responsible for clearing `sync_ir_trigger` after handling it.

## Room deletion (2026-12-05)
- `src/components/DeleteRoomModal.tsx`: trash button confirmation, exact prompt "ต้องการลบห้อง [ชื่อห้อง] ใช่หรือไม่?", buttons ยกเลิก / ยืนยันการลบ.
- `src/state/roomStore.tsx`: `deleteRoom` removes the card and its room state; an empty saved room list is now valid, so deleting the last room and reloading does not bring back the default Room 1.
- Logged-in deletes call `deleteUserRoom(email, room.key)`; it tries a real DELETE, then checks the row still exists. If DELETE was blocked, it PATCHes a tombstone and filters it on future logins.
- If the deleted room held IR codes, they are copied to the hidden `__device__` row first so the board keeps its codes without resurrecting a room card.

## PWA (2026-12-05)
- `public/manifest.json`: `id`/`start_url`/`scope` = `/`, name "Aura - Smart Control", short_name "Aura", display "standalone", theme `#1E5631`, background `#F5F7F5`, lang `th`, shortcuts to `/`, `/stats`, `/profile`.
- Icons live in `public/icons/`: `icon-192.png` and `icon-512.png` (`purpose: any`), `icon-maskable-512.png` (`purpose: maskable`, logo scaled to ~70% inside a dark #0D0A0C canvas so Android's circular mask does not cut the ring), and `apple-touch-icon.png` (180 px, opaque). They were generated with Pillow from `public/aura-logo.png`.
- `public/sw.js`: cache prefix `aura-static-` + `CACHE_VERSION` (`aura-2026-12-05-1`). Install precaches `/`, `/index.html`, `/manifest.json`, `/aura-logo.png`, the icons, and every hashed `/assets/*` referenced by index.html; activate deletes old `aura-static-*` caches and claims clients. Fetch is same-origin GET only, skips `/sw.js`; navigations are network-first with cached `/index.html` fallback; static files are cache-first with a background refresh.
- **Bump `CACHE_VERSION` in `public/sw.js` on every release** that changes built assets; otherwise returning users can keep the old cached bundle. Publishing a new `sw.js` triggers install/activate and cleanup automatically.
- `src/main.tsx` registers `/sw.js` with scope `/` on window `load`, only when `import.meta.env.PROD`. Vite dev on :3000 therefore has no service worker and no stale cache; test PWA behavior with `pnpm build && pnpm preview` (port 4173) or the published HTTPS site.
- Offline behavior: the app shell and last bundle load, but Supabase calls still need network. With no network the app falls back to the "ยังไม่พบ Aura ของคุณ" connect screen; stats/profile still enforce their login gates. Room/timer/NeoPixel local state persists in localStorage.
- `index.html`: manifest + 192 icon links, `apple-touch-icon`, Apple web-app metas (capable, status bar `default`, title `Aura`), `mobile-web-app-capable`, `application-name`, `format-detection`, viewport `width=device-width, initial-scale=1.0, maximum-scale=1, user-scalable=no, viewport-fit=cover`.
- `src/styles.css`: `html { -webkit-text-size-adjust: 100%; touch-action: manipulation; }`, `touch-action: manipulation` on controls, header top padding includes `env(safe-area-inset-top)`; `src/state/themeStore.tsx` keeps `theme-color` fixed at `#1E5631`.
- Verification: `/tmp/e2e/pwa-test.js` against `vite preview` passes 18/18 (manifest fields/icons, meta tags, active SW, cache contents, offline reload, online console clean). Real-device Add to Home Screen on iOS/Android is still untested.

## Versioning (2026-12-05)
- App version is **1.7.0**, representing the 7 main development rounds (initial build, rooms/design, Supabase/IR, heartbeat, accounts, room names/IR sync, PWA). `package.json` is the source of truth; `vite.config.ts` injects it as `__APP_VERSION__`, and `src/lib/version.ts` exports `APP_VERSION` plus `APP_RELEASE_ROUNDS = 7`.
- The version is shown as `v1.7.0` under the Aura wordmark in `Header.tsx` and in the profile footer as "Aura · เวอร์ชัน 1.7.0 · 7 รอบการพัฒนา".
- Convention: bump the **minor** number for each feature round (`1.8.0`, `1.9.0`, ...), bump **patch** for fixes/metadata (`1.7.1`). When bumping, update `package.json`, `APP_RELEASE_ROUNDS`, `manifest.json` `version`, and the `app-version` meta in `index.html`; also bump `CACHE_VERSION` in `public/sw.js`.
- Current PWA cache is `aura-2026-12-05-2`.

## Google OAuth status
- Supabase auth settings now report `external.google = true` (verified 2026-12-05); the existing Google button can start the OAuth flow.
- To enable:
  1. Google Cloud Console → APIs & Services → Credentials → OAuth client ID (Web application); Authorized redirect URI: `https://twzcenaphivnxqxivmvl.supabase.co/auth/v1/callback`.
  2. Supabase Dashboard → Authentication → Providers → Google: enable and paste Client ID/Secret.
  3. Supabase Dashboard → Authentication → URL Configuration: Site URL `https://aura-2t5hthb5.manus.space`; add the same URL (and `http://localhost:3000` for local dev) to Redirect URLs.
- After that the existing button works without code changes; first Google login inserts `{email, phone: "", password: "", auth_provider: "google"}` if the email is not in `aura_users`.

## Security caveat
- The publishable key can select `aura_users` rows (including password hashes), insert, and update. The stats gate and client-side login are UX gates, not server-side authorization.
- Before production, move authentication to Supabase Auth or an Edge Function, enable RLS, and avoid exposing password/hash columns to the anon role. Current SHA-256 hashing is better than plain text but is not a substitute for server-side password hashing.

## Code map
- `src/lib/supabase.ts`: device REST client, heartbeat check, exported URL/key/headers.
- `src/lib/userRooms.ts`: `aura_user_rooms` service (fetch, save name, save codes, primary-room picker).
- `src/components/UserRoomSync.tsx`: login hydration + learn capture + IR restore bridge.
- `src/components/RenameRoomModal.tsx`: pencil rename dialog.
- `src/components/DeleteRoomModal.tsx`: trash button confirmation dialog.
- `src/hooks/useAuraDevice.ts`: 1.5 s polling, `isOnline`, auto `{online:false}` reset, learn/fan setters.
- `src/state/connectionStore.tsx`: `isConnected`, `connect` (heartbeat check), `disconnect`, `OFFLINE_MESSAGE`.
- `src/pages/HomePage.tsx`: connect screen and room list; shows only the start screen while the board is offline/disconnected.
- `src/pages/RoomPage.tsx`: room detail, timer/NeoPixel visual-only, fan ON/OFF writes, add-device modal.
- `src/components/AddDeviceModal.tsx`: device name, IR learn on/off, 1.5 s sync, cancel/save.
- `src/components/BottomNav.tsx`: 3 tabs หน้าแรก / สถิติ / โปรไฟล์.
- `src/styles.css`: single stylesheet, light/dark variables, auth tabs/Google button/stats lock styles, responsive >= 900 px.
- `public/manifest.json`, `public/sw.js`, `public/icons/*`: PWA install metadata, offline shell cache, app icons.

## Checkpoint/publish
- `git add -A && git commit -m "..." && git fetch origin main && git pull --rebase origin main && git push origin main`
- `webdev.config` POST publish `{}`; publish runs as a background job, then `job wait`.

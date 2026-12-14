## LATEST BUILD — v1.1.33 (2026-12-13) — detail banner scroll glitch fix
- File: `CINEMORA-1.1.33.apk`, versionCode 35, SHA-256 `8c12d21658946b1f4712e0fabad6a4d2cb6c800f7b4471e6859834f4d01e86b1`, same keystore. Build script `build-v1133.sh`.
- Nishat: detail banner should stay fixed/stable; scrolling up glitched. Cause: detail banner parallax scroll listener translated hero img (scrollTop*0.32) + scale(1.09)/will-change. Fix: parallax listener removed, hero img transform:none!important, banner static, content scrolls normally.
- Forced update 1.1.33 published with poster; site/app/sw.js/APK 200, live hashes match, sw.js untouched. JS syntax checked; phone test pending.

## LATEST BUILD — v1.1.32 (2026-12-13) — player controls blinking fix
- File: `CINEMORA-1.1.32.apk`, versionCode 34, SHA-256 `a4326da8c9757fe21f7f522805f45f3c0286237f838e9b5cc65441a619557717`, same keystore. Build script `build-v1132.sh`.
- Nishat: controls blink while video plays (720p Auto working). Cause: updatePlayerUI rebuilt play/pause SVG innerHTML on every timeupdate (~4x/sec) + duplicate 1s timer update + backdrop-filter blur over moving video in WebView.
- Fix: icons/text only change when state/second changes (_puiState cache), timer skips UI when real video, pokePlayerUI doesn't restart fade transition, blur removed (solid translucent), smooth .25s fade + will-change.
- Forced update 1.1.32 published with poster; site/app/sw.js/APK 200, live hashes match, sw.js untouched. JS syntax checked; phone test pending.

## LATEST BUILD — v1.1.31 (2026-12-13) — detail page glitch fix
- File: `CINEMORA-1.1.31.apk`, versionCode 33, SHA-256 `d138d20cdef0120f53db549aab8fb17c5753d1fed3c3de0212e2439952c12aeb`, same keystore. Build script `build-v1131.sh`. (v1.1.29 quality-auto/episodes + v1.1.30 fast-open same-day, superseded.)
- Nishat screenshot: detail poster alone, title/meta/language/episodes invisible, huge black gap, empty ad box. Fix: detail entrance stagger animations disabled (content always opacity 1), hero 16/10 max 320px, title explicit white, detail ad slot hidden until real creative loads (.ad-loaded from showAdFrame + poll; detail slot loads while overlay open). Order: banner, poster+title+meta, language chips, Play/Watchlist, description, genres, download row, season+episodes, ad (only if filled), More Like This.
- Forced update 1.1.31 published with poster; site/app/sw.js/APK 200, live hashes match, sw.js untouched. JS syntax checked; no headless browser — phone test pending.

## LATEST BUILD — v1.1.28 (2026-12-13) — Fill screen, real quality versions, double-tap seek, real Play ad
- File: `CINEMORA-1.1.28.apk`, versionCode 30, SHA-256 `5895004c0032cf1c56a308f3d4d5671538e1a5eba4f673571d698c2bb069fb59`, same keystore. Build script `build-v1128.sh`. (v1.1.26 Fill + v1.1.27 quality were same-day intermediates, superseded.)
- Fullscreen button icon-only again (Nishat rejected text pill). New Fill/Fit toggle beside it: Fill=object-fit cover (no side black bars, slight crop), Fit=contain; choice persisted, toast confirms.
- Real quality versions: backend versions.quality (1080/720/480/360, existing default 1080p, migration 0006); admin panels (browser+PC source) add quality version per language/episode; player menu shows ONLY available qualities (+Auto if >1), selecting switches source at same timestamp. Single-file title honestly shows only 1080p.
- Double tap left/right = -10s/+10s with ripple label; single tap toggles controls (300ms delay). Portrait controls wrap to two rows, nothing cut off; speed/quality second row right.
- Play ad: fake Vignette "Ad loading" screen removed. Real Monetag Direct Link in-app ad view, 10s countdown (native openDirectAdSecs), then Continue; load failure still lets video play with clear message; 3-min cap kept. Earn Credit 30s unchanged.
- Forced update 1.1.28 published with poster; site/app/sw.js/APK 200, live hashes match, sw.js untouched. Backend quality test title created/verified/deleted. Phone test pending.

## LATEST BUILD — v1.1.26 (2026-12-13) — Fill screen toggle + icon-only fullscreen
- File: `CINEMORA-1.1.26.apk`, versionCode 28, SHA-256 `b38669250b589ee924886e120c65c4b7a4db840d48f77519868b0d4599359bd0`, same keystore. Build script `build-v1126.sh`.
- Nishat rejected labelled "Full screen/Exit full screen" pill — reverted to icon-only round button (icon swaps full/full-exit, aria/title keep text).
- New Fill/Fit toggle button beside fullscreen: Fill = object-fit cover (video fills whole screen, no side black bars, slight crop), Fit = contain. Choice persisted in cinemora-player-prefs, toast confirms, active state highlighted. Works in/out of fullscreen; tap hide/show controls + quality/speed menus unchanged.
- Forced update 1.1.26 published with poster; site/app/sw.js/APK 200, live hashes match, sw.js untouched. Phone test pending: fill removes black bars, toggle back, choice remembered.

## LATEST BUILD — v1.1.25 (2026-12-13) — player tap-hide controls + clear Full screen + fullscreen quality/speed menus
- File: `CINEMORA-1.1.25.apk`, versionCode 27, SHA-256 `e30d5d473d0664495f31e16c26c802d76f7e5b87a5d72a168c4be6dd5f6886e5`, same keystore. Build script `build-v1125.sh`. (v1.1.24/code26 was same-day intermediate, superseded.)
- Tap empty video area toggles ALL controls (title/centre/progress/bottom) hide/show instantly; auto-hide 3s while playing; buttons/seek/menus excluded from toggle; menu open -> tap closes menu first.
- Fullscreen button now clear labelled pill "Full screen" / "Exit full screen" with icon swap (syncFsBtn).
- Quality (Auto/1080/720/480/360) + speed menus moved INSIDE #playerStage — were siblings outside fullscreen element so invisible/unclickable in fullscreen; re-anchor on fullscreenchange. Selection label+persist applies (single-file stream, no renditions to switch).
- Forced update 1.1.25 published with poster; site/app/sw.js/APK 200, live hashes match, sw.js untouched. Phone test pending: fullscreen quality/speed select, tap hide/show.

## LATEST BUILD — v1.1.21 (2026-12-13) — multi-language versions
- File: `CINEMORA-1.1.21.apk`, versionCode 23, SHA-256 `2da73048d1eeddf1f404d168252ad7ce85ff0dbc51035ee0216aee6d2fc40adf`, same keystore. Build script `build-v1121.sh`.
- Same movie/anime/drama, many language versions (backend `versions` table). Detail page big "🌐 Select Language" chips (only available languages), choice remembered per title, player plays chosen version + shows language; episode rows + poster cards show language badges when multiple.
- Admin PC panel v1.5.0: language selector per video (Bangla Dub / Hindi Dub / English only, per Nishat), "+ Add language version" on movie + each episode, version rows edit/delete, library language badges.
- Forced update 1.1.21 published with poster; site/app/sw.js/APK 200, live hash matches. Artifact admin panel still needs same UI (parent) — backend preserves versions on old-panel saves.
- Phone test pending: upload same movie Bangla+Hindi, detail chips, play each.

## LATEST BUILD — v1.1.19 (2026-12-13) — opening animation clean + wordmark + first/update-only splash
- File: `CINEMORA-1.1.19.apk`, versionCode 21, SHA-256 `28cba496fe129662d69c856336941f01d0bd53ad87f69641be528125ce1e240a`, same keystore. Build script `build-v1119.sh`.
- Splash cleaned: ripple/shine/skip stray elements hidden, gentler exit scale, hide timing 2080->2350ms so letters finish, sound sync unchanged.
- CINEMORA wordmark never wraps: splash s-word nowrap + clamp font + reduced letter-spacing (final A was dropping alone); header brand word clamp + nowrap.
- Final Nishat rule: opening animation ONLY on fresh-install first open AND first open after each update (version change via native getAppVersion, localStorage cinemora-splash-version); normal opens direct Home, Earn Credit gate still applies. Early head check adds html.no-splash before paint (no flicker).
- Client edited directly in hosted app/index.html = your_files/cinemora/cinemora.html = APK assets (artifact source diverges; artifact edit cancelled to avoid ad regressions).
- Forced update 1.1.19 published with poster; /, /app/, /sw.js, /cinemora.apk 200; live APK hash matches; live client has splash-version flag. Phone test pending: update install -> animation once, reopen -> direct Home, wordmark one line.

## LATEST BUILD — v1.1.18 (2026-12-13) — Adsterra sections + 30s Earn Credit
- File: `CINEMORA-1.1.18.apk`, versionCode 20, SHA-256 `cba5804f481ebf9168b88097ea0f3c391d18166b33ddd88404b2123e924b193a`, same keystore. Build script `build-v1118.sh`.
- Adsterra (website cinemora-app.pages.dev approved ID 6276365): Banner 300x250 unit 32834338 + Native Banner 32834337 alternate every 15s in Home/Search/detail slots, fresh srcdoc iframe per cycle, one active slot, always visible, ✕ loads next immediately (cannot dismiss), clean framed slot. Impression earning. Monetag In-Page Push floating tag/watchdog removed completely (no nap5k) — no top glitch.
- Monetag Earn Credit Direct Link timeout 15s -> 30s (client DIRECT_AD_MIN_MS=30000 + copy, native AD_COUNTDOWN_MS=30000, close/back locked, 60s failsafe). Play Vignette 3-min cap unchanged. Native: multiple-windows capture so Adsterra banner clicks open system browser.
- Forced update 1.1.18 published with poster; /, /app/, /sw.js, /cinemora.apk 200; live APK hash matches; live client Adsterra present, nap5k=0, 30s present (brief CDN propagation lag).
- Creative quality is network-chosen; category filtering (block adult/shocking) is an Adsterra dashboard setting (website/ad unit settings) Nishat can set — not changed here (no login). NOT verified: real Adsterra creative fill on phone. Nishat test: section real ad + 15s change + ✕ next; Earn Credit 30s countdown lock then Claim/Credit Activated.

## LATEST BUILD — v1.1.17 (2026-12-13) — Monetag ads contained in ad section
- File: `CINEMORA-1.1.17.apk`, versionCode 19, SHA-256 `050978199743d8beb5bf8794576051785b5e7a1e6694ae78b9728bd4a7b36903`, same keystore. Build script `build-v1117.sh`.
- Nishat screenshot: two In-Page Push ads overlaying app top, AD section empty — same-domain adframe iframe failed (script injects into top window). Fix: In-Page Push tag (zone 12482253) loaded in main page; watchdog (MutationObserver + 250ms interval) catches injected banners, hides pre-paint, pins position:fixed over visible slot (Home/Search/detail) body rect, updates on scroll/resize, clip-path to slot, hidden when slot off-screen/gate/player/modal. Max 2 stacked, extras hidden. 15s auto-change (swap-on-arrival, no blank gap), our ✕ removes+reloads at once, ad's own ✕ removal triggers next. No-fill retry 10s. Adopted ads excluded from monetagOverlayOpen so Play Vignette flow unaffected. Earn Credit + Play unchanged.
- adframe.html now blank page (old clients stop escaping to top). Client edited in exported cinemora.html = hosted app/index.html = APK assets (artifact source may diverge).
- Forced update 1.1.17 published with poster; /, /app/, /app/adframe.html, /sw.js, /cinemora.apk 200; live APK hash matches; live client has watchdog, no adframe ref.
- NOT verified: real creative containment on phone (no headless browser here; JS syntax checked). Nishat test: install, Home ad inside section not top, scroll moves with section, 15s change, ✕ next ad.

## LATEST BUILD — v1.1.16 (2026-12-13) — Monetag impression ad section
- File: `CINEMORA-1.1.16.apk`, versionCode 18, SHA-256 `ea3d36ffff5d481b211dd30f0e06c40e9ecfe5af6c979b042fa76b9ead0e8dca`, same keystore. Build script `build-v1116.sh`.
- Sponsored card gateway removed. Home/Search/detail ad slot = isolated same-domain iframe `https://cinemora-app.pages.dev/app/adframe.html` (in download-site/app/) loading Monetag In-Page Push zone 12482253 (nap5k tag); floating creative positions inside iframe viewport = inside section, impression earning, no header overlay/glitch. Reload every 15s active/visible; ✕ reloads immediately (next ad, never hides). Earn Credit Direct Link + Play Vignette unchanged.
- Why same-domain page not srcdoc: v1.1.13 srcdoc iframe got no fill on phone (slot collapsed); same-domain lets Monetag see verified cinemora-app.pages.dev. NOTE: client edited directly in exported cinemora.html (copied to hosted app/index.html + APK assets) — artifact `cinemora` source may diverge; re-apply adframe slot if artifact is rebuilt.
- Forced update 1.1.16 published with poster; /, /app/, /app/adframe.html (308->clean URL, follows), /sw.js, /cinemora.apk 200; live APK hash matches; adframe contains zone 12482253.
- NOT verified: real creative fill inside iframe on phone (probe cannot confirm Monetag fill). Nishat test: install, Home ad section real ad + 15s change + ✕ next; check Monetag impressions rise. If still no fill, fallback = bottom-anchored floating above nav.

## LATEST BUILD — v1.1.15 (2026-12-13) — ad card cannot be dismissed
- File: `CINEMORA-1.1.15.apk`, versionCode 17, SHA-256 `0dfb6b419b69de701e62a9607f7d71c34e92c334e46f7315e9fc6b9c8faab731`, same keystore. Build script `build-v1115.sh`.
- Nishat: "ad jeno katte na pare mane cross a diye katle shathe shathe arekta ashbe ad" + screenshot showed no ad card on Home. 5-min hide system removed entirely: ✕ instantly rotates to next creative + resets 15s timer; slot forced visible (CSS !important, hidden stripped), Home/Search creatives pre-rendered in static HTML (visible first paint under credit banner), fallback card even without Direct Link (tap then rotates; with link opens in-app as before).
- Why invisible before: likely ✕ 5-min hide and/or stale cached hosted client; hosted client verified live = artifact export (md5 match), rotateAdSlot present, AD_HIDE_MS=0.
- Forced update 1.1.15 published with poster; site/app/sw.js/APK 200, live APK hash matches. Phone test pending (audit probe blocked by credit gate; ✕ verified in source).

## LATEST BUILD — v1.1.14 (2026-12-13) — native ad card, floating ads removed
- File: `CINEMORA-1.1.14.apk`, versionCode 16, SHA-256 `7c17827b4558d245a7fee78fe233565952d1cef00e39e6c5d9344d1833804b58`, same keystore. Build script `build-v1114.sh`.
- Monetag has NO fixed-slot banner (dashboard check 2026-12-13: In-Page Push 12482253 + Vignette 12482252 are floating/full-screen only; new Multitag 12483295 rejected — popunder/push). Floating In-Page Push tag removed completely from client (no nap5k anywhere, incl. bundled fallback) — top floating glitch gone.
- Ad slots (Home/Search/detail) now native sponsored card: 5 gradient creatives, "Ad" label, auto-change 15s on active visible slot, pause off-screen/hidden, ✕ hides 5 min. Tap opens Direct Link (server monetagDirectLink) in in-app ad view, no credit/claim. Earn Credit 15s + Play Vignette 3-min cap unchanged.
- Forced update 1.1.14 published with poster; site/app/sw.js/APK 200, live hash matches, live client nap5k=0, AD_ROTATE_MS=15000.
- Honest: slot earns via Direct Link tap/view only; tap handoff unverified in probe (egress), Nishat phone test deciding.

## LATEST BUILD — v1.1.13 (2026-12-13) — ad slot blank fix, 15s auto-change
- File: `CINEMORA-1.1.13.apk`, versionCode 15, SHA-256 `824c3c75dde90d2e55d6f8595985d8a3fe382e5f442e8a828a2363451fa8f86f`, same keystore. Build script `build-v1113.sh`.
- Ad slots (Home/Search/detail) rebuilt iframe-contained: srcdoc page loads In-Page Push zone 12482253 once per cycle, banner anchors inside slot; old adopt/move watchdog + placeholder removed (was clipping creative = blank gradient box on Nishat phone). Auto-change every 15s while active/visible; no fill in ~8s = slot collapses (no blank box), retries next cycle; ✕ hides 5 min. Earn Credit 15s + Play 3-min cap unchanged.
- Forced update 1.1.13 published with poster; site/app/sw.js/APK 200, live hash matches, live client AD_ROTATE_MS=15000.
- NOT verified: real Monetag creative inside iframe on phone (probe egress blocks nap5k.com; tag URL 200). Nishat phone test deciding: ad shows in slot + changes ~15s; if Monetag refuses iframe fill, slot stays collapsed (no blank) and next step is Monetag dashboard zone settings / alternative format via browser task.

## LATEST BUILD — v1.1.12 (2026-12-13) — gentle ad sections detail+search
- File: `CINEMORA-1.1.12.apk`, versionCode 14, SHA-256 `33c2b21f6a8c93da0b4fbebe4dcacba6549ff734c25e98c5ba65e02761a862c1`, same keystore. Build script `build-v1112.sh`.
- Home ad slot generalized to 3 slots (Home/Search/detail), one active (visible screen), ~40s rotate, ✕ hides all 5 min, no floating overlays. Earn Credit 15s + Play 3-min cap unchanged.
- Forced update 1.1.12 published with poster; site/app/sw.js/APK 200, live hash matches. Search/detail slots source-verified (credit gate blocked probe); Nishat phone test pending.

## LATEST BUILD — v1.1.11 (2026-12-13) — Test notification removed, real-notify test
- File: `CINEMORA-1.1.11.apk`, versionCode 13, SHA-256 `74db61585c10a464a94c2114a04f90fca990825d9f7e196c7016154ce91c8496`, same keystore. Build script `build-v1111.sh`.
- Profile "Test notification" button removed everywhere (client UI/JS/CSS + native bridge testNotification/postTestUpdate); Notifications On/Off row + battery hint kept. No test/working wording.
- Notification pipeline audited sound: 15-min periodic JobScheduler (no timer reset), boot/package-replaced re-arm, numeric version compare, once-per-version, poster large icon + logo small icon, bold "UPDATE NOW!".
- Forced update 1.1.11 published 2026-12-13 12:56 Dhaka with poster, whatsNew "Notification fixed. Please update to keep watching." Site/app/sw.js/APK 200, live hash matches, hosted client has no test button. Nishat to stay on v1.1.10, not open app, expect real notification within ~15 min.

## LATEST BUILD — v1.1.10 (2026-12-13) — "UPDATE NOW!" notification title
- File: `CINEMORA-1.1.10.apk`, versionCode 12, SHA-256 `fd689939767dffde89d90fbd34af5f00a54b80114d039d5e2e37b5c8f83db646`, same keystore. Build script `build-v1110.sh`.
- Update + Test notification title exactly bold "UPDATE NOW!" (was "UPDATE now"); poster/logo icon unchanged. Test notification now identical to real one (body = version + real whatsNew; removed "Test notification - notifications are working." text). In-app warning heading is "New update available" (unchanged).
- Forced update 1.1.10 published with poster; site/app/sw.js/APK 200, live hash matches. Not verified on real phone.

## LATEST BUILD — v1.1.7 (2026-12-13) — notification test update
- File: `CINEMORA-1.1.7.apk` — 2,192,953 bytes, SHA-256 `72261d7c7ac6dd3c8ddbbd2f69c857c96794c39dd7276549cc358e707a888f1d`, versionCode 9, same keystore. Build script `build-v117.sh`.
- Version-bump only, no feature changes: ads, credit, notifications unchanged; bright website untouched (site index/app/sw.js preserved, only APK replaced).
- Forced update 1.1.7 published with Nishat's update poster (posterKey posters/mxlgffgvjngrqg-cinemora-update.jpg), whatsNew "Notification test update. Please update to keep watching.", downloadLink https://cinemora-app.pages.dev. Purpose: Nishat tests everything, esp. update phone notification (poster left + bold "UPDATE now") on v1.1.6 devices within ~15 min.
- Verified: /, /app/, /sw.js, /cinemora.apk 200; live APK hash matches; /api/settings shows 1.1.7 active + posterUrl 200. Not verified on real phone — Nishat to test.

## LATEST BUILD — v1.1.6 (2026-12-13) — update phone notification
- File: `CINEMORA-1.1.6.apk` — 2,192,953 bytes, SHA-256 `3662f012a69fda2b8c9c1b7ee53945a89634faed78866e6197ff88c123141b3f`, versionCode 8, same keystore. Build script `build-v116.sh`.
- Background check now every ~15 min (was 3h): fetches /api/settings; active update newer than installed -> one phone notification per version (last-notified remembered): poster large icon left (settings update.posterUrl, logo fallback), bold "UPDATE now", version+whatsNew, BigPictureStyle expanded; tap opens app update warning. New-upload check same job. Credit-expiry alarm unchanged.
- Profile Notifications On/Off row (bridge areNotificationsEnabled/openNotificationSettings).
- Forced update 1.1.6 published with Nishat's update poster (posterKey posters/mxlgffgvjngrqg-cinemora-update.jpg); site/app/APK verified 200, live APK hash matches.
- Limits: notify within ~15 min of publish, not instant; force-stop/battery saver can block; old APKs (<=1.1.5) lack this code, so their users still only see the in-app warning until they install 1.1.6. Instant push needs FCM later. Not verified on real phone.

## LATEST BUILD — v1.1.4 (2026-12-13) — phone notifications
- File: `CINEMORA-1.1.4.apk` — 2,188,857 bytes, SHA-256 `04fe228594e79e99a3be11ce55194afcfd744df6b5d47dd73d8a444815e3edac`
- Package `com.nexlink.cinemora`, versionName 1.1.4, versionCode 6, same keystore. Build script: `build-v114.sh`.
- No Firebase: credit expiry = on-device AlarmManager alarm set via bridge
  `CinemoraNative.scheduleCreditNotification(expiryMs)` on claim + app start
  with active pass; cancelled on admin credit reset; re-armed after reboot
  (BootReceiver). Tap opens Earn Credit gate.
- New uploads: JobScheduler periodic check every 3h (network required,
  persisted) vs backend /api/content; signature titleId:episodeCount:maxEpId;
  first run baselines silently; new title/episode posts notification, tap
  opens Home. POST_NOTIFICATIONS requested on first open (Android 13+);
  denied = no notifications, app unaffected.
- Forced update 1.1.4 published; site/app/APK verified live 200, live APK
  hash matches. Detection logic tested with a temporary test title
  (created, detected, deleted; catalog back to 0).
- Limits: force-stop/battery saver can delay/block background checks and
  alarms; exact-alarm may fall back to inexact (minutes late) if the phone
  has not granted exact alarms. Instant push needs FCM + a Firebase
  project Nishat creates, later. Not verified on a real phone.

## LATEST BUILD — v1.1.3 (2026-12-13) — non-skippable 15s Earn Credit ad timeout
- File: `CINEMORA-1.1.3.apk` — 2,180,665 bytes, SHA-256 `b3183c8e69e2fa775f43d0f472c15db2433b2bf596af47a95c41a6a8174ea03b`
- Package `com.nexlink.cinemora`, versionName 1.1.3, versionCode 5, same keystore. Build script: `build-v113.sh`.
- Direct Link ad view shows a 15s countdown; close button disabled and phone back ignored until it ends, then "You can close now". Main-frame load error closes immediately (error + Retry, no credit); 60s failsafe force-closes. Client DIRECT_AD_MIN_MS=15000. Play/select caps unchanged.
- Forced update 1.1.3 published; site/APK/app verified live 200, live APK hash matches.
- Not verified on a real phone: countdown lock behaviour — Nishat to test.

## LATEST BUILD — v1.1.1 (2026-12-13) — ad/scroll/back fixes + user counting
- File: `CINEMORA-1.1.1.apk` — 2,176,569 bytes, SHA-256 `fe20f730bd48173b8e80ebd2764828ffaba39d67ec2c0f57e60f1cef559f9bf4`
- Package `com.nexlink.cinemora`, versionName 1.1.1, versionCode 3, same keystore.
- Fixes: Monetag tags once in <head> (were re-injected per tap and the opaque
  fullscreen waiting modal covered the small Vignette centre banner);
  waiting UI is now a non-blocking bottom claim bar. Scroll lock always
  restored; native rail touch scrolling. Back button step-by-step via
  client `window.__cinemoraBack()` stack, shell exits only at root home.
  Anonymous device ping on open for admin Total Users.
- Forced update 1.1.1 published; download https://cinemora-app.pages.dev/cinemora.apk (hash-verified live).
- Not verified: real Monetag ad creative fill on a phone (server-side fill);
  Nishat to test Earn Credit on v1.1.1. Build script: `build-v111.sh`.

# CINEMORA Android APK

## PREVIOUS BUILD — v1.1.0 (2026-12-13) — real Monetag ads update
- File: `CINEMORA-1.1.0.apk` — 2,172,473 bytes (~2.07 MiB)
- SHA-256 `04530bc452c91617b6bcb3018ec9891bad697de6744972571dd093420fd7b3b1`
- Package `com.nexlink.cinemora`, versionName 1.1.0, versionCode 2, same keystore as v1.0.0 (installs over it). apksigner verify OK (v2+v3).
- Real Monetag ads (account nishatseries64@gmail.com, verified site cinemora-app.pages.dev):
  Vignette Banner zone 12482252 for Earn Credit + Play (3-min Play spacing),
  In-Page Push zone 12482253 on movie/episode select. Zone 12482254 unused, not embedded.
  Tags inject at tap time; overlay close enables Claim/Continue; 10s no-fill and 60s stuck
  fallbacks grant credit so nobody is locked out. Monetag has no rewarded format — pass on ad close.
- Client now loads from https://cinemora-app.pages.dev/app/ (verified domain, ads can serve);
  same client bundled in assets as offline fallback. APP_VERSION reads CinemoraNative bridge.
- Download (live, hash-verified 2026-12-13): https://cinemora-app.pages.dev/cinemora.apk
  Also at `~/workspace/your_files/CINEMORA-1.1.0.apk`.
- Forced update published 2026-12-13: active, version 1.1.0, "Real ads added",
  downloadLink https://cinemora-app.pages.dev (verified via GET /api/settings).
- sw.js on download site restored to Monetag verification file (zone 12482155).
- Not verified: actual ad fill on a real phone (Monetag fill/frequency is server-side);
  Nishat must install v1.1.0 and test Earn Credit. Build script: `build-v110.sh`.

## What is inside
- Thin native WebView shell (`app/src/main/java/com/nexlink/cinemora/MainActivity.java`), framework-only, same no-Gradle build as GoFind (`build-v110.sh`: javac -> d8 -> aapt2 -> zipalign -> apksigner, SDK from `~/workspace/gofind-apk/android-sdk`, JDK `~/workspace/tools/jdk-17.0.21.1+2`).
- Client: exported `cinemora` artifact hosted at https://cinemora-app.pages.dev/app/ (source copy `~/workspace/cinemora-download-site/app/index.html`), loaded by the WebView from there so Monetag tags run on the verified origin; identical copy bundled at `app/src/main/assets/www/index.html` as offline fallback. DomStorage on; talks to backend https://cinemora-server.talkspace-nishat.workers.dev for content/settings/forced-update.
- Credit system (Nishat's spec): Earn Credit warning first on entry when no active pass; real Monetag Vignette ad -> 24-hour pass persisted in localStorage with countdown, expires exactly 24h later, warning returns; Play tap shows Vignette first with 3-minute spacing; movie/episode select shows In-Page Push small ad.
- External links (Update Now -> https://cinemora-app.pages.dev) open in the system browser. HTML5 fullscreen video, back-button handling, download listener, keep-screen-on, notification permission request, `CinemoraNative.getAppVersion()` bridge.
- Icon: Nishat's spiral logo (transparent PNG) on dark #05060F, legacy + round + adaptive.

## Demo vs real
- ADS ARE REAL Monetag tags in v1.1.0 (zones above). Fill is Monetag server-side; no-fill fallback still grants credit after 10s.
- Content is real-backend-driven; sample/demo episodes removed (v22), clean empty states until real titles are uploaded via admin panel.
- Not tested on a real phone — Nishat's install is the first real-device test.

## Updating later
1. Edit artifact `cinemora`, export, copy to BOTH `~/workspace/cinemora-download-site/app/index.html` (hosted client the APK loads) and `app/src/main/assets/www/index.html` (offline fallback), redeploy Pages.
2. Bump versionCode/versionName in a copy of `build-v100.sh`, rebuild, sign with the SAME `cinemora.keystore`.
3. Replace `~/workspace/cinemora-download-site/cinemora.apk`, redeploy Pages:
   `python3 ~/workspace/talkspace-cloudflare/deploy_with_surrogate.py pages deploy /home/hatch/workspace/cinemora-download-site --project-name cinemora-app --branch main --commit-dirty=true`
4. Publish forced update from admin panel so old-version users get the warning.

## LATEST BUILD — v1.1.8 (2026-12-13) — update notification fix
- File: `CINEMORA-1.1.8.apk`, versionCode 10, SHA-256 `5376576b8768901a16704350d9da5bcda3d480f448c46b259cf139710a8dcab8`, same keystore. Build script `build-v118.sh`.
- Root cause of missing v1.1.7 notification on Nishat's phone: scheduleContentCheck() re-scheduled the periodic JobScheduler job on EVERY app open, resetting its 15-min timer each time; periodic jobs also never run immediately, and no reschedule happened after an update install without opening the app (old 3h job could persist).
- Fixes: only (re)schedule periodic job when missing/period changed; one-time ASAP check on app open and after boot/package-replaced (MY_PACKAGE_REPLACED receiver); proper vector small icon ic_stat_cinemora (adaptive launcher icon as small icon can render blank/drop); poster download failure already fell back to logo, kept. Profile: big "Test notification" button (bridge testNotification/openBatterySettings) + Samsung battery hint. Forced update 1.1.8 published with poster; site/app/APK verified 200, live hash matches. Not verified on real phone — Nishat to test Test notification.

## LATEST BUILD — v1.1.30 (2026-12-13) — fast opening
- Root cause: logo PNG base64 duplicated 7x + update poster inline = client 2.83MB, APK 2.2MB. Extracted to app/logo.webp (49KB, 512px) + app/update-poster.jpg, long-cache headers; client now 317KB, APK 407KB.
- Splash first-install/update only, 1450ms -> 800ms max, letter delays halved, failsafe 1.2s; normal opens no splash, Home from content cache instantly.
- Ads deferred 900ms -> 2500ms; native WebView LOAD_DEFAULT cache; notification check deferred 4s after open.
- Forced update 1.1.30 published with poster; site/app/logo/sw.js/APK 200 live, sw.js untouched. Phone cold-start test pending.

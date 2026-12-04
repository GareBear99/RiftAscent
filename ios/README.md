# Rift Ascent — iOS wrapper (WKWebView + StoreKit 2)

**Status:** wrapper built locally on the VM. **NOT verified to build** — Xcode is
Mac-only and is not available on this Linux VM (no `xcodebuild`, no `swiftc`).
The first Xcode build must happen on a Mac. Nothing here enrolls, pays,
submits, or creates anything in App Store Connect.

**Model (Gary-approved):** one free app + one IAP (Unlock Full, $1.99 USD).
Guest-only (no Google sign-in). No ads in v1, so no Remove Ads IAP.
See `APP-STORE-CONNECT-VALUES.md` for the values to use at setup time
(bundle ID, product ID, price) — those are *proposed values to enter*,
not created records.

## Layout

| Path | What it is |
|---|---|
| `RiftAscent.xcodeproj/` | Xcode project (iOS 16.0+, Swift 5, iPhone + iPad). Open this on a Mac. |
| `RiftAscent/AppDelegate.swift` | Classic app delegate; creates the window with `ViewController`. |
| `RiftAscent/ViewController.swift` | Full-screen WKWebView, platform injection, store message handling, Restore wiring, external-link handling. |
| `RiftAscent/StoreManager.swift` | StoreKit 2: product fetch, purchase, entitlements, Restore Purchases, background transaction listener. |
| `RiftAscent/Bridge.js` | Injected at document start: `window.__RIFT_PLATFORM`, `window.__RIFT_STORE`, guest-only + no-ads UI adaptation, Restore Purchases button. |
| `RiftAscent/rift-ascent-free.html` | Bundled copy of the FREE build (`itch/rift-ascent-free.html`, `currentEdition='infinite_heat'`). SHA-256 verified identical to the source — re-copy it (and re-run `verify-ios-wrapper.py`) whenever the game changes. |
| `RiftAscent/Info.plist` | Display name `GENERATOR: RIFT ASCENT`, full-screen, status bar hidden, all orientations, `ITSAppUsesNonExemptEncryption = false`. |
| `RiftAscent/RiftAscent.entitlements` | Intentionally empty — In-App Purchase needs no entitlement key. |
| `RiftAscent/Base.lproj/LaunchScreen.storyboard` | Dark launch screen with the game title. |
| `RiftAscent/Assets.xcassets/` | App icon set, generated from the itch cover art (center-cropped square). Placeholder quality — Gary should approve or replace with proper icon art. |
| `verify-ios-wrapper.py` | Offline checks that run on this VM (see Verification below). |

## The store bridge contract (found in the game code, implemented exactly)

Verified in `itch/rift-ascent-free.html` (current, post-iOS-patch build):

- **Game side — purchase call (lines 22721–22730):** `PLATFORM.purchase(productId)`
  reads `window.__RIFT_STORE` and calls `bridge.purchase(productId)` if it
  exists. With no bridge it reports `"Store purchase is not wired up yet on
  this build"` and returns `{ ok:false, reason:'store_not_wired' }`. It never
  fakes a purchase.
- **Game side — result callback (lines 22731–22747):**
  `window.__riftStorePurchaseResult({ ok, productId })`. On `ok:true` it sets
  `PRODUCT.noAds = true` for `remove_ads`, or `PRODUCT.currentEdition = 'full'`
  for `unlock_full`, persists the entitlement to localStorage
  (`rift_ascent_v34_prod:store`), pushes a toast, and re-renders the store.
  On `ok:false` (or an unknown product id) it flips **nothing**.
- **Game side — routing (lines 22804–22811):** the Unlock Full buy button calls
  `PLATFORM.purchase('unlock_full')` when `PLATFORM.type === 'mobile'`.
- **Game side — products (lines 22681–22682):** `remove_ads` $0.99,
  `unlock_full` $1.99. The store copy (line 22784, fixed by the game-changes
  agent) reads *"Prestige Cycle and daily challenges — and no ads included.
  Local leaderboards and local co-op are included in both editions."*

**Wrapper side — what was implemented:**

| Game expectation | Wrapper implementation |
|---|---|
| `window.__RIFT_STORE.purchase(productId)` exists before the user can tap Buy | `Bridge.js` (injected at document start) defines it. It posts `{action:'purchase', productId}` to the native `riftStore` message handler and returns `{ok:true, pending:true}` (async — the verdict arrives later via the result callback; the game does not branch on this return value). |
| `window.__riftStorePurchaseResult({ok:true, productId:'unlock_full'})` after a verified purchase | `ViewController.reportPurchaseResult` calls it via `evaluateJavaScript`, guarded by a `typeof` check so it can never crash if the game has not defined it yet. Called only from `StoreManager`'s verified-transaction path. |
| Failure / cancellation reported, Full NOT granted | `.cancelled`, `.pending`, `.failed`, `.notOffered` all report `{ok:false, ...}` plus an in-game toast. An `.unverified` StoreKit transaction is treated as failure and never grants. |
| Game product ids are bare strings (`unlock_full`, `remove_ads`) | `StoreManager` maps `unlock_full` → App Store Connect id `com.garebearproductionz.riftascent.unlock_full`. The mapping lives only in `StoreManager.swift`, never in the shared game files. |
| `remove_ads` must not be sold in v1 (no ads exist) | `StoreManager.purchase` returns `.notOffered` for anything but `unlock_full`, and `Bridge.js` hides the Remove Ads row in the store (wrapped `store_renderItems` + MutationObserver, since the store re-renders on every open). The user sees a toast, not a dead buy button. |

## Restore Purchases (App Store Guideline 3.1.2 — required)

Implemented in `StoreManager.restorePurchases()` + `ViewController.handleRestore()`:

1. **Trigger — user-facing:** a **"Restore Purchases"** button is injected by
   `Bridge.js` into the in-game store overlay, next to Close
   (`#riftRestoreBtn`, class `ghost`, same styling). It calls
   `window.__RIFT_STORE.restore()`, which posts `{action:'restore'}` to native.
2. **Native work:** `try await AppStore.sync()`, then iterate
   `Transaction.currentEntitlements`. Every verified `unlock_full` transaction
   is replayed into the game via
   `__riftStorePurchaseResult({ok:true, productId:'unlock_full'})` — the exact
   same path as a fresh purchase, so the edition flips to `'full'` and persists
   in localStorage the same way.
3. **Nothing to restore:** the user gets an in-game toast
   ("No purchases found to restore for this Apple ID.") — no silent failure.
4. **Auto-restore on launch:** `ViewController` calls
   `refreshEntitlements()` on every launch (after page load) and replays an
   owned Unlock Full without the user asking. The App Store receipt is the
   source of truth; localStorage is only the game's in-install cache. A
   reinstall / new device therefore regains Full automatically when signed
   into the purchasing Apple ID.
5. **Background listener:** `StoreManager` also listens to
   `Transaction.updates` for purchases completed outside the app (e.g. Ask to
   Buy approved later) and finishes verified transactions.

## How the platform flag survives the game's own sniffing

This is the subtle part; all three layers are needed:

1. `Bridge.js` (document start) sets `window.__RIFT_PLATFORM = { isIOS:true,
   isAndroid:false, isSteamDeckLike:false, standalone:true, touch:true }`
   before the game script runs.
2. **But** the game re-assigns `__RIFT_PLATFORM` from the user agent at its
   own line ~42. So `ViewController` forces `"iPhone"` into the WKWebView user
   agent (`userAgentContainingIPhone()`), so the game's own sniff also yields
   `isIOS:true`. (On iPhone the default WKWebView UA already contains iPhone;
   this repairs iPadOS desktop-UA cases.)
3. After page load, `ViewController` evaluates JS that re-asserts
   `__RIFT_PLATFORM.isIOS = true`, `touch = true`, and
   `PLATFORM.type = 'mobile'` for any late readers. Store routing reads
   `PLATFORM.type` at click time, so the post-load assertion is effective.

The game then derives `PLATFORM.type='mobile'` (line ~22619) and routes both
store items through `PLATFORM.purchase()` → the bridge. The shared game files
contain no hardcoded platform value — the platform is set from the wrapper
only, so the Steam wrapper can set its own flags on the same game build.

## Edition logic

- **Fresh install, no purchase:** the bundled file defaults
  `PRODUCT.currentEdition = 'infinite_heat'` (free). Infinite Heat only;
  Prestige Cycle and Daily show "not enabled in this edition." The wrapper
  does nothing to change this — verified by the post-load platform assertion,
  which logs the edition (`edition=...`) and by `verify-ios-wrapper.py`.
- **After a successful Unlock Full purchase:** StoreKit verifies the
  transaction → `__riftStorePurchaseResult({ok:true, productId:'unlock_full'})`
  → game sets `currentEdition='full'`, persists it, re-renders the store
  ("You own the Full Game — all modes unlocked, no ads."). The entitlement
  also lives in the App Store receipt, so it survives reinstall.
- **After a successful Restore:** identical flip, via the same callback.
- **After a failed / cancelled purchase:** edition stays `infinite_heat`.
- **Cheat bypass:** the bundled free file has `RIFT_CHEAT_DEV_BYPASS = false`
  (line 14707, verified by `verify-ios-wrapper.py`). The dev override (set
  `window.RIFT_CHEAT_DEV_BYPASS = true` before load) is not present in the
  wrapper and must never be added to a release build.

## Guest-only (Guideline 4.8)

iOS v1 offers no third-party login, so Sign in with Apple is not required:

- `ViewController` compiles a `WKContentRuleList` blocking
  `https://accounts.google.com/*`, so the Google GIS script the game loads
  (line ~1009) never runs. If rule compilation fails, loading continues and
  the game falls back to guest (its documented fail-safe).
- `Bridge.js` hides the `#googleSignInBtn` menu button (re-applied by a
  MutationObserver in case the menu rebuilds).
- No Google client ID is needed on iOS v1. No account deletion flow is needed
  (guest-only play has no account — Guideline 5.1.1).

## What the wrapper does NOT do (by design)

- No AdMob, no Remove Ads IAP (v1 has no ads; the death ad is a stub).
- No Game Center (optional for v1; local leaderboards/achievements stay local).
- No haptics mapping, no cloud save, no online co-op (not built on any platform).
- No external purchase link inside the app (Guideline 3.1.1 — IAP only).
  `http(s)` links tapped in the game open in Safari instead.

## Verification (what was actually checked on this VM)

Run: `python3 verify-ios-wrapper.py` (from `~/workspace/rift-ascent/ios/`).

It checks, offline, with no Xcode:

- [x] All wrapper files exist (project, Swift, Bridge.js, Info.plist,
      entitlements, storyboard, asset catalog, bundled game).
- [x] Bundled `rift-ascent-free.html` is byte-identical (SHA-256) to
      `itch/rift-ascent-free.html`.
- [x] The bridge contract strings exist in the bundled game
      (`__RIFT_STORE.purchase`, `__riftStorePurchaseResult`, `unlock_full`,
      `remove_ads`, `infinite_heat`, `RIFT_CHEAT_DEV_BYPASS = false`).
- [x] No iOS-specific values leaked into the shared game files (no bundle ID,
      no StoreKit product ID, no `com.garebearproductionz` in any game file).
- [x] `Bridge.js` defines `__RIFT_STORE.purchase`/`restore` and does NOT
      define `__riftStorePurchaseResult` (the game owns it).
- [x] Swift files are brace/paren/bracket balanced (a syntax *sanity* check
      only — not a compile).
- [x] `project.pbxproj` is brace-balanced and every file it references exists.
- [x] `Info.plist` parses and carries the required keys; both
      `Contents.json` files parse as JSON; icon PNGs exist at the declared
      pixel sizes.

**NOT verified here (needs a Mac):** `xcodebuild` compile, Swift type-check,
StoreKit sandbox purchase, Restore on a real device, touch playtest, App Store
review outcome. The honest limits are listed below.

## First build on a Mac (for Gary / the Mac-side agent)

1. Copy this `ios/` folder to the Mac (or pull it once the repo push is approved).
2. Open `RiftAscent.xcodeproj` in Xcode 16+.
3. Set the Development Team (Signing & Capabilities → Team) to Gary's team.
   `DEVELOPMENT_TEAM` is empty in the project on purpose — it is Gary's value.
4. `xcodebuild -project RiftAscent.xcodeproj -scheme RiftAscent -destination 'generic/platform=iOS' build`
   (or Product → Build in Xcode). Expect a signing/team error until step 3 is done.
5. Run on a real iPhone (simulator cannot test StoreKit purchases for real,
   though StoreKit Configuration files / sandbox can be used for the purchase
   flow — see below).
6. Sandbox test: create a sandbox tester in App Store Connect, sign out of the
   real Apple ID on the device, buy Unlock Full in the app, kill + reinstall,
   tap Restore Purchases, confirm the edition flips to Full and stays Full.

## Honest limits

- **No Xcode build was run.** This VM is Linux; Xcode is Mac-only. The Swift
  was written carefully and brace-checked, but a type error (e.g. an API
  signature that changed between SDKs) can only be caught by `xcodebuild`.
  Do not claim it builds until a Mac says so.
- **No StoreKit purchase was tested.** The StoreKit product does not exist yet
  (App Store Connect setup is blocked on enrollment). The purchase/restore
  flows are code-reviewed against the StoreKit 2 API, not run.
- **Guideline 4.2 risk stands.** A WKWebView shell is the #1 rejection risk.
  Mitigations present: the game runs fully offline, has native touch controls
  (in the game build), a native StoreKit bridge, and Restore Purchases. Game
  Center / haptics are not wired — if Apple pushes back on 4.2, those are the
  next mitigations to add. No one can promise review approval before a real
  submission.
- **No screenshots exist.** App Store screenshots must be captured from a real
  run; they cannot be generated here.
- **App icon is a placeholder crop** of the itch cover art. Gary should
  approve or supply proper icon art.
- **The bundled game is a snapshot.** If the game files change, re-copy
  `itch/rift-ascent-free.html` over `RiftAscent/rift-ascent-free.html` and
  re-run `verify-ios-wrapper.py`. The Steam wrapper builds on the same shared
  game files; coordinate the copy so the two wrappers do not diverge.

## Blocked on Gary

- **Apple Developer Program enrollment — $99/year.** Only Gary can enroll
  (his legal name, Apple Account with 2FA, tax/banking). Nobody else can do
  this. Without it there is no App Store Connect app, no IAP product, no
  TestFlight, no submission.
- **Repo push** — pending Gary's explicit approval (execution-risk check) +
  the free-vs-full-at-repo-root decision (the repo root `index.html` is
  currently the FULL edition; the live site should serve the FREE build for
  the playtest). Do not push without that call.
- **App Store Connect setup values** — see `APP-STORE-CONNECT-VALUES.md`.
  Creating the app / product / bundle ID is Gary's (or his Mac-side agent's
  with his signed-in account), not this VM's.
- **Age rating confirmation** (expected 12+/Teen — Gary confirms).
- **Privacy policy URL + privacy manifest** — to write + host before submission.

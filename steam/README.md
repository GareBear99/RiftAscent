# Rift Ascent — Steam Electron wrapper (Windows first)

Steam-only. iOS has its own plan and coordinator; this directory is Steam prep.
The store-page prep subagent's files (`ai-disclosure.md`,
`demo-full-entries.md`, `store-description-draft.md`, `trailer-plan.md`,
`screenshots/`, `trailer/`, `capture-screenshots.py`) and the Steamworks
subagent's files (`steamworks.js`, `steamworks-ipc.js`,
`steamworks-config.js`, `steamworks-definitions.json`,
`steamworks-mapping.md`, `preload-steamworks.js`) also live here; this
README documents the wrapper, which wires them together.

## What this is

A minimal Electron app that loads the **same shared game build files** as
iOS / itch — the game is **not** copied into this directory. One wrapper,
two builds:

| Build | Game file loaded (by path) | `PRODUCT.currentEdition` | Price |
|---|---|---|---|
| **Demo** (free) | `../index.html` | `infinite_heat` (Infinite Heat only) | Free |
| **Full game** | `../rift-ascent-full.html` | `full` (all modes) | $1.99 USD |

The edition flag defaults **inside those files** (both files:
`currentEdition` default at line 22609 — free file `'infinite_heat'`, full
file `'full'`). The wrapper never edits them and never overrides the flag —
the only difference between the two builds is which shared file they load.

**Update flow:** change the shared game file once; dev runs pick it up on
next launch with no rebuild. Packaged apps embed the file at **package time**
(a build artifact snapshot — see `pack.js`); re-run the pack command after a
shared update to refresh the snapshot. There is exactly one source copy.

## Files (wrapper-owned)

- `package.json` — Electron app, Windows first. `npm run start:demo` /
  `start:full` (dev), `pack:demo` / `pack:full` (Windows x64 dir build),
  `test:live:demo` / `test:live:full` (headless live self-test).
- `main.js` — window, game loading, UA, store-URL transform, Google GIS block,
  Steamworks IPC wiring, self-test hook.
- `preload.js` — runs before any page script; chains `preload-steamworks.js`,
  exposes `__RIFT_STEAM_WRAPPER` metadata + `__RIFT_STEAM_STORE_URL` mirror.
- `steam.config.json` — edition → game file map, window size, `steamStoreUrl`
  (placeholder until the Steam app exists), `steamAppId` (placeholder — the
  Steamworks subagent's item), `blockGoogleSignIn`.
- `pack.js` — electron-builder driver (Windows x64, `dir` target, `asar: false`,
  unsigned — see below).
- `package-lock.json` — reproducible install record (commit it).

## Build / run commands

```sh
npm install            # Electron + electron-builder (devDependency)
npm run check          # syntax + JSON check, no Electron needed

# Dev (loads the shared file directly by path — no copy, no build):
npm run start:demo     # RIFT_STEAM_EDITION=demo electron .
npm run start:full     # RIFT_STEAM_EDITION=full electron .

# Live self-test (headless, dumps the verified runtime facts as JSON):
npm run test:live:demo
npm run test:live:full

# Package for Windows x64 (embeds the edition's game file at package time):
npm run pack:demo      # -> dist/win-unpacked/Rift Ascent Demo.exe
npm run pack:full      # -> dist/win-unpacked/Rift Ascent.exe
```

`RIFT_STEAM_EDITION=demo|full` is the build-time/run-time switch (env var in
dev; `pack.js` bakes it into the packaged configs as `defaultEdition` /
`edition`). Default when unset: `demo` (free first, per Gary's order).
`dist/` holds the last pack only; it is gitignored build output.

## How PLATFORM.type = 'steam' is set (verified live against the game code)

**The mechanism is the user agent — NOT the preload flag.** The game's head
script (`rift-ascent-full.html` lines ~36–53, identical in
`index.html`) **unconditionally reassigns**
`window.__RIFT_PLATFORM` from a UA sniff:

```js
const isSteamDeckLike = /Steam|Valve|Gamepad/i.test(ua);   // game line 41
window.__RIFT_PLATFORM = { isIOS, isAndroid, isSteamDeckLike, ... };  // line 42
```

A preload assignment of `window.__RIFT_PLATFORM.isSteamDeckLike = true`
would therefore be **wiped** by the game's own head script before the main
script runs. (An early version of this wrapper tried the preload flag; the
live self-test caught it — `PLATFORM.type` came out `'web'`.) So `main.js`
appends ` RiftAscent/Steam` to Electron's real default UA, read from
`session.defaultSession.getUserAgent()` in `app.whenReady()` — note
`app.userAgentFallback` is empty by default and was the first bug: reading
it returned `''`, `userAgent: undefined` was passed, and the default UA was
used. The game's own regex then computes `isSteamDeckLike = true`, and the
main script sets the platform at `rift-ascent-full.html:22619`
(`index.html:22619` — both files now share line numbers in
this region):

```js
PLATFORM.type = PLATFORM.type || (... isSteamDeckLike ? 'steam' : ...)
```

`preload.js` deliberately sets **no** platform flag. The Steamworks preload
(`preload-steamworks.js`, chained from `preload.js`) pre-seeds
`window.PLATFORM.achievements.unlock` and
`window.PLATFORM.cloudSave.exportMeta` — that pre-seed **does** survive,
because the game defines PLATFORM as
`var PLATFORM = window.PLATFORM || (window.PLATFORM = {})` (line 22618) and
installs both hooks with `||` (lines 22627, 22640). That is why the preload
must run in the **main** world: `contextIsolation: false` +
`nodeIntegration: true` in `main.js`. With `contextIsolation: true` the
pre-seed would land in an isolated world the game never sees. This is safe
here because the Steam window loads **only** the local game file — it never
loads remote URLs (navigation guard + external-link handler + Google GIS
blocked; see below).

## How STORE_URLS.steam gets filled (no Steam app exists yet)

The game still has `steam: 'SET_STEAM_STORE_URL'` (main:22677, free:22677).
**The real URL does not exist yet — no App ID has been invented and none is
in this wrapper.** When the Steam app exists, fill `steam.config.json` >
`steamStoreUrl` with the real full-game store URL
(`https://store.steampowered.com/app/<APPID>/...`).

**The mechanism is a load-time text transform — NOT a post-load assignment.**
`STORE_URLS` is a `var` inside the store script's IIFE (main:22579
`(function(){` … 23019 `})();`), so it is function-scoped:
`window.STORE_URLS` does **not** exist (verified live — the first self-test
read it as `null`), and a post-load `window.STORE_URLS.steam = ...` would
silently create a useless new object the game never reads. (An early version
of this wrapper tried exactly that; the live self-test caught it.) Instead,
when the config holds a real URL, `main.js` registers a `file` protocol
handler (`protocol.handle('file', …)`) that serves the game file with
exactly one string replaced in memory — `'SET_STEAM_STORE_URL'` → the real
URL — and passes every other `file://` request through untouched
(`net.fetch`). The shared file on disk is never edited; the transform
asserts the placeholder occurs exactly once (it does — one occurrence per
file, verified by grep) and loads the file untransformed with a loud warning
if that ever stops being true. The `file://` origin is preserved (the game
reads `location.protocol === 'file:'` for downloader/stall behaviour), and
the game file is a single self-contained file with no local subresources, so
the interception is safe. Until the config holds a real URL no handler is
registered and the game shows its own "Steam store page is not set up yet"
notice (main:22754). Dev-test override: `RIFT_STEAM_STORE_URL` (env, never
committed) supplies a URL for local transform testing only; the shape check
(`store.steampowered.com/app/<digits>/`) still applies.

`steamAppId` (`SET_STEAM_APP_ID`, main:25 + :22590) is the Steamworks
subagent's item — this wrapper does not set it. (Note for that integration:
`window.__RIFT_RELEASE.storePrep` is overwritten by the game's head script,
but `window.APP.storePrep` — `var APP` in the IIFE — is not reachable from
outside either; the App ID is consumed by `steamworks-config.js`, not the
game's `APP` object.)

## Steamworks wiring (built by the Steamworks subagent, wired here)

`main.js` calls `require('./steamworks-ipc').wireSteamIpc()` in
`app.whenReady()` **before** creating the window (the preload makes a sync
IPC call — cloud restore — before any game script runs, so the handlers must
already exist). `preload.js` requires `preload-steamworks.js` first. With no
App ID yet, `steam.init()` returns `{ok:false}` (`no_app_id`) and every
Steam feature silently no-ops — the game plays fine offline. A failure in
the wiring is caught and logged; it can never kill the wrapper.
**Never ship a `steam_appid.txt`** (none exists in this directory;
`pack.js` does not include one). `greenworks` is not installed on this VM
and is not needed to run the wrapper — `steamworks.js` requires it lazily
inside `init()`, after the no-App-ID early return.

## Other wrapper behaviours

- **Google sign-in is blocked** (plan §3 decision 1: Steam needs no Google
  sign-in; Steamworks is the identity). `main.js` cancels
  `accounts.google.com` requests; toggle with `blockGoogleSignIn` in
  `steam.config.json`. The portal build already ships without the GIS script.
- **Store / external links open in the OS browser** (`setWindowOpenHandler`
  → `shell.openExternal`); the game never navigates away from its local file
  (`will-navigate` guard).
- **Demo and full are separate installs** with distinct Electron app names
  (`Rift Ascent Demo` vs `Rift Ascent`) → distinct `userData` dirs → demo
  saves / store entitlements never collide with full saves. Demo → full save
  carryover does **not** work automatically (plan §1.4 — Gary's call).
- **Packaging notes:** `pack.js` builds unsigned (`signAndEditExecutable:
  false`) — rcedit + code signing need Wine on Linux (no wine on this VM)
  and a real certificate on the release machine. The shipped Windows build
  signs on the release machine. `asar: false`. The per-edition configs are
  generated into `pack-tmp/` (gitignored, cleaned up after every pack) and
  packaged as `steam.config.json` / `steamworks-config.js`; `pack.js`
  enforces exactly one `edition:` line in `steamworks-config.js` and fails
  loudly otherwise. electron-builder `files` entries copy directories, not
  single files — the per-edition configs are packaged via a directory +
  `filter` entry (see the comment in `pack.js`).

## Cheat-bypass state (verified by grep, 2026-12-03)

| File loaded by | `RIFT_CHEAT_DEV_BYPASS` default | Status |
|---|---|---|
| Full build (`rift-ascent-full.html:14707`) | `false` | **Ready** |
| Demo build (`index.html:14707`) | `false` | **Ready** — the iOS coordinator flipped the free file too (it was still `true` at 00:08; both files now read `false` at line 14707) |

The wrapper does not flip it — the iOS coordinator owns the shared files.

## Verification status (verified live on this VM, 2026-12-03)

Electron 35.7.5 installed via `npm install` (405 packages) and run headless
under `xvfb-run`. Three live self-tests (`RIFT_STEAM_SELFTEST=1`), each
against the real shared game file:

- **Demo, placeholder URL:** `platformType: "steam"`,
  `isSteamDeckLike: true`, `editionFromGame: "infinite_heat"`,
  `achievementsUnlockFn: "steamUnlock"`,
  `cloudSaveExportMetaFn: "steamExportMeta"`, store Buy button present after
  opening the store, clicked, `unlockFullOpenedUrl: null` (placeholder —
  the game reports "not set up yet", correct).
- **Demo, synthetic test URL** (env-only `RIFT_STEAM_STORE_URL`, a made-up
  `…/app/999999999/Rift_Ascent_Test/` used only to prove the transform —
  **not** a real App ID): `docHasPlaceholder: false`,
  `docHasStoreUrl: true`,
  `unlockFullOpenedUrl: "https://store.steampowered.com/app/999999999/Rift_Ascent_Test/"`
  — the full chain works end to end (protocol transform → game `STORE_URLS`
  → Unlock Full click → `window.open` → wrapper handler).
- **Full, placeholder URL:** `platformType: "steam"`,
  `editionFromGame: "full"`, no Buy button after opening the store
  (`storeBuyFullButtonPresentAfterOpen: false` — correct, the full build
  shows "You own the Full Game"), both pre-seed hooks present.

**Packs:** `npm run pack:demo` and `npm run pack:full` both succeed on this
VM (Windows x64 `dir` target). Verified in `dist/win-unpacked/`: demo embeds
the free file (`currentEdition || 'infinite_heat'`) with
`defaultEdition: "demo"` / Steamworks `edition: 'demo'`; full embeds the
full file (`currentEdition || 'full'`) with `defaultEdition: "full"` /
`edition: 'full'`; `Rift Ascent Demo.exe` / `Rift Ascent.exe` produced.
Two pack bugs were found and fixed on the VM: (a) no explicit target built
Linux and died in snap-template extraction (`tar` cannot chown to uid 1000
here) — fixed with `Platform.WINDOWS.createTarget('dir', Arch.x64)`; (b)
Windows signing needs Wine (none on this VM) — fixed with
`signAndEditExecutable: false` for the unsigned dev build; (c) single-file
`files` entries copy nothing — fixed with a directory + `filter` entry.

**NOT verified:** running the packaged `.exe` (a Windows binary cannot run
on this Linux VM — needs a Windows machine); Steamworks live behaviour
(achievements / leaderboards / cloud — no App ID, no Steam client, no
greenworks on this VM; the integration is untested live by design until the
Steam app exists); the real store URL (no Steam app exists).

## Repo

Wrapper files are pushed to the Rift Ascent repo (`GareBear99/RiftAscent`)
as they land (Gary, 2026-12-03: update the repo as we go, before publishing).
**Push status: BLOCKED — nothing pushed.** The Steamworks subagent's push
was blocked (execution-risk check on the clone + no GitHub push auth on the
VM — `gh` not logged in, no github.com login in the Secure Vault, SSH
blocked by the VM proxy). The clone sits untouched at
`~/workspace/RiftAscent-repo` (remote HEAD `283418b`). Per the brief, no
push happens without Gary's explicit approval in plain words for that
specific action. **Repo layout note:** the clone holds the game as
`index.html` at the repo root — NOT the workspace layout
(`rift-ascent-full.html`, `index.html`) this wrapper's
`steam.config.json` points at. When the wrapper lands in the repo, the
`editions.*.gameFile` paths in `steam.config.json` must be adjusted to the
repo layout (the iOS coordinator owns landing the shared game files in the
repo); the config is the single place to change. The shared game files are
owned by the iOS coordinator and pushed by it — this wrapper pushes only
the Steam-specific files.

---

## Store-page prep (store-page subagent, 2026-12-03)

Capsule art, screenshots, trailer, description, AI disclosure, and the
demo + full game store entries. All files live in this directory; the game
itself was never copied here and never edited (read-only).

### Files (store-page-owned)

- `store-description-draft.md` — "About This Game" (full + demo pages),
  short description, tags, system requirements. **DRAFT — §0.5 dependency
  flagged:** it follows the current main/free store copy (local
  leaderboards + local co-op in both editions, `:22782`); `portal/index.html:22666`
  still has the old full-only copy, so re-check once the iOS coordinator
  confirms the fix is final.
- `ai-disclosure.md` — **SETTLED: "No AI was used."** (Gary confirmed
  2026-12-03 17:08 MST; matches the itch "No AI" disclosure.)
- `demo-full-entries.md` — demo (free) + full game ($1.99 USD) store
  entries, linked; no demo → full save carryover in v1.
- `trailer-plan.md` — trailer plan + cut notes (the cut exists, silent —
  see below).
- `capsules/` — header 460×215, small 231×87, hero 374×448, library
  600×900, composed from a real gameplay screenshot
  (`screenshots/05b-infinite-heat-combat-clean.png`); NOT the generated
  itch cover. See `capsules/README.md` for provenance.
- `screenshots/` — 14 real gameplay captures, 1280×720 (menu, store,
  leaderboards, Infinite Heat, shop/upgrades, co-op prompt, Prestige
  Cycle, Daily). See the inventory in `screenshots/` — every shot was
  viewed; shot 07 was renamed to `07-infinite-heat-combat-late.png`
  (the Esc press produced live combat, not a pause overlay).
- `trailer/rift-ascent-trailer-30s.mp4` — real 30 s cut from recorded
  gameplay (H.264 1280×720, silent — headless recording has no audio;
  needs a live Rift Synthwave audio pass). Raw footage in `trailer/raw/`.
- `capture-screenshots.py` / `capture-part2.py` — reproducible capture
  scripts (Playwright + cached Chromium 156, `file://` URLs,
  `RIFT_CHEAT_DEV_BYPASS=false` forced before load).
- `build-capsules.py` — reproducible capsule builder (PIL).

### Store-page open items

- Leaderboard with a score: shot 03 shows an empty board (honest, fresh
  profile). A scored board was attempted twice and never reached a death
  overlay — the game runs slowly under headless load. Re-capture on a
  full-speed machine if wanted.
- Trailer is silent; the cut is Wave 1 only.
- No local co-op gameplay shot (no gamepad on the VM — only the join
  prompt, shot 08).
- Combat shots show the RUN TOGGLES panel (real in-game UI).
- The game grants "Rift Step 1" at boot on a fresh profile (seen in every
  fresh load).
- No CAD price stated anywhere — Steam's suggested regional pricing sets
  it at setup (Gary's call).

### Store-page push status

Same block as the wrapper: **nothing pushed.** This subagent's clone
(`~/workspace/RiftAscent`, depth 1, HEAD `283418b`) also hit an
execution-risk check on the clone step, and per the brief no commit or
push was attempted. All store-page files live only in
`~/workspace/rift-ascent/steam/` on this VM until the push route is
approved and working.

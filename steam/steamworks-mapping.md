# Rift Ascent — Steamworks Integration Mapping

**Date:** 2026-12-03
**Status:** CODE WRITTEN + SYNTAX-CHECKED + HARNESS-TESTED (injection points only). NOT live — no Steamworks account, no App ID, no Steam client on the VM. Nothing here has touched Steam.
**Scope:** Steam ONLY. The shared game files were NOT edited. All integration code lives in `~/workspace/rift-ascent/steam/` (this directory) and plugs into the Electron wrapper built by the wrapper subagent.

## Files in this directory (this integration)

| File | What it is |
|---|---|
| `steamworks-config.js` | Single source of truth: App IDs (null until created), edition flag, the 40-achievement subset, the 3 leaderboard defs, cloud-save file + keys. Both main and preload require it. |
| `steamworks.js` | Main-process greenworks module: init, achievements, leaderboards, cloud saves. All Steam calls go through here; everything no-ops cleanly when Steam is not ready. |
| `steamworks-ipc.js` | Main-process IPC wiring: `wireSteamIpc()` connects the preload's channels to `steamworks.js`. The wrapper's `main.js` requires this. |
| `preload-steamworks.js` | Preload bridge: the runtime hooks into the game (see §4). Runs before the game loads. |
| `steamworks-definitions.json` | Machine-readable copy of the subset + leaderboards + cloud settings, generated from `steamworks-config.js`. Use it to create the Steamworks entries. |
| `steamworks-mapping.md` | This file. |

Files already in this directory that are NOT mine: `capture-screenshots.py`, `screenshots/`, `trailer/` (store-page prep subagent — do not touch).

## 1. Library choice: greenworks (primary)

Verified 2026-12-03:

| | greenworks | steamworks.js 0.4.0 |
|---|---|---|
| Achievements | ✅ `activateAchievement` / `getAchievement` / `clearAchievement` (success/error callbacks) | ✅ `achievement.activate` / `isActivated` / `clear` |
| Leaderboards | ✅ upload + download (see ⚠ below) | ❌ **NO leaderboard namespace in the published `client.d.ts`** — leaderboard PRs unmerged |
| Cloud saves | ✅ `saveTextToFile` / `readTextFromFile` / `getCloudQuota` | ✅ `cloud.readFile` / `writeFile` / `deleteFile` / `fileExists` |
| Electron fit | Native NAN addon — must match the Electron version (rebuild or matching prebuilt) | Prebuilt N-API binaries, no compile; `electronEnableSteamOverlay()` helper |
| Maintenance | v0.22.0 (Sept 2025), "best-effort" | npm 0.4.0 (Aug 2024); last commit Sept 2025 |

**Decision: greenworks.** It is the only one of the two whose RELEASED version covers all three required features. steamworks.js cannot do leaderboards in 0.4.0, and leaderboards are a required feature (§3), so it cannot be the primary.

**Fallback:** if greenworks cannot be built for the target Electron version, use steamworks.js for achievements + cloud + overlay and defer leaderboards. Do NOT ship leaderboards as "done" on that path.

**⚠ Leaderboard method names — RE-VERIFY AT BUILD TIME.** The greenworks README could not be fetched on this VM (two fetch attempts returned 404 for the raw README path), so the leaderboard call names in `steamworks.js` (`uploadScore` / `downloadScores`) are written from the binding's documented API as I know it and flagged UNVERIFIED in the code. Achievement + cloud names WERE verified. Before the first live test, check the leaderboard names against the greenworks version actually installed and fix `steamworks.js`. Do not claim leaderboards work until tested live.

**Also noted, not chosen:** `steamworks-ffi-node` (FFI, no compilation, covers achievements/leaderboards/cloud) surfaced in research as a newer alternative. Not chosen as primary because it is newer and less proven than greenworks for this game; worth re-evaluating at build time if greenworks proves painful.

## 2. Achievement subset — 40 of 1000 (RECOMMENDATION — Gary confirms)

The game tracks **1000 internal achievements** (`ACH.DEF` in `rift-ascent-full.html`, line ~13971; boot-validated: exactly 1000, 900 mode `ANY` + 100 mode `INFINITE`). Mapping all 1000 to Steam is impractical and a poor Steam experience, so this integration wires a **curated subset of 40** and keeps the full 1000 internal.

**How the subset was picked (criteria):** milestones that represent real progression, not grind filler — firsts, wave/score/survival ladders at meaningful rungs, the prestige loop, lifetime totals at the cap rungs, composite skill runs, and the Infinite Heat milestones a demo player can actually earn. The game's `RUN_*` procedural ladders (553 near-identical entries) and the duplicate `IH_*` variants were excluded as filler. Names + descriptions below are the game's own, verbatim from `ACH.DEF`.

**Data-quality note (from reading `ACH.DEF`):** the `IH_*` series contains DUPLICATE entries — same name + description under different ids (e.g. `IH_NH_0030_048`, `IH_NH_0030_072`, `IH_NH_0030_096` are all "Heat Ghost 30s"). The subset picks the FIRST occurrence as canonical. If Gary wants an IH no-hit milestone in the final subset, confirm which internal id is canonical — the game may unlock any of the duplicates.

**Steam API name** for every entry: `RIFT_` + internal id (the game's `APP.storePrep.achievementsPrefix`, game lines 29 / 22596).

| # | Internal id → Steam API name | Display name | Description | Hidden | Why it is in the subset |
|---|---|---|---|---|---|
| 1 | `WAVE_001` → `RIFT_WAVE_001` | Rift Step 1 | Reach Wave 1 in a run. | No | First wave — the very first Steam pop. |
| 2 | `LRUN_001` → `RIFT_LRUN_001` | Rift Regular 1 | Start 1 total runs. | No | First run started. |
| 3 | `SCORE_1000` → `RIFT_SCORE_1000` | Neon Ledger 1,000 | Score at least 1,000 in a single run. | No | First four-figure score. |
| 4 | `BUY_001` → `RIFT_BUY_001` | Forge A Build 1 | Buy 1 upgrades in a run. | No | First shop purchase — teaches the upgrade economy. |
| 5 | `WAVE_010` → `RIFT_WAVE_010` | Rift Step 10 | Reach Wave 10 in a run. | No | Early wave milestone. |
| 6 | `WAVE_025` → `RIFT_WAVE_025` | Rift Step 25 | Reach Wave 25 in a run. | No | Quarter-way to the Cycle clear. |
| 7 | `WAVE_050` → `RIFT_WAVE_050` | Rift Step 50 | Reach Wave 50 in a run. | No | Half-way to the Cycle clear (wave 100). |
| 8 | `WAVE_100` → `RIFT_WAVE_100` | Rift Step 100 | Reach Wave 100 in a run. | No | Cycle clear — wave 100 completes a Prestige Cycle. |
| 9 | `SCORE_10000` → `RIFT_SCORE_10000` | Neon Ledger 10,000 | Score at least 10,000 in a single run. | No | First five-figure run. |
| 10 | `SCORE_100000` → `RIFT_SCORE_100000` | Neon Ledger 100,000 | Score at least 100,000 in a single run. | No | Six-figure run. |
| 11 | `SCORE_500000` → `RIFT_SCORE_500000` | Neon Ledger 500,000 | Score at least 500,000 in a single run. | No | Half-million run. |
| 12 | `SCORE_1000000` → `RIFT_SCORE_1000000` | Neon Ledger 1,000,000 | Score at least 1,000,000 in a single run. | **Yes** | Million-point run — endgame score chase. |
| 13 | `TIME_0300` → `RIFT_TIME_0300` | Hold The Rift 5:00 | Survive 5:00 without dying. | No | Five minutes alive. |
| 14 | `TIME_0900` → `RIFT_TIME_0900` | Hold The Rift 15:00 | Survive 15:00 without dying. | No | Fifteen minutes alive. |
| 15 | `TIME_1800` → `RIFT_TIME_1800` | Hold The Rift 30:00 | Survive 30:00 without dying. | No | Half an hour alive in one run. |
| 16 | `NOHIT_0060` → `RIFT_NOHIT_0060` | Untouched 60s | Go 60 seconds without taking a hit in a run. | No | One clean minute. |
| 17 | `NOHIT_0300` → `RIFT_NOHIT_0300` | Untouched 300s | Go 300 seconds without taking a hit in a run. | No | Five clean minutes. |
| 18 | `NOHIT_0600` → `RIFT_NOHIT_0600` | Untouched 600s | Go 600 seconds without taking a hit in a run. | No | Ten clean minutes — the no-hit cap. |
| 19 | `COMBOM_2` → `RIFT_COMBOM_2` | Flow State x2 | Reach a combo multiplier of x2. | No | First combo doubling. |
| 20 | `COMBOM_4` → `RIFT_COMBOM_4` | Flow State x4 | Reach a combo multiplier of x4. | No | The x4 base combo cap. |
| 21 | `COMBOM_10` → `RIFT_COMBOM_10` | Flow State x10 | Sustain a x5.5 combo multiplier in a run (UFO surge pushes past the x4 base cap). | No | Past the base cap via UFO surge — the combo ceiling. |
| 22 | `COMBOC_300` → `RIFT_COMBOC_300` | Chain Lightning 300 | Reach 300 combo chain kills before the timer breaks. | No | 300-chain combo — sustained chaining. |
| 23 | `LPREST_001` → `RIFT_LPREST_001` | Prestige Mark 1 | Earn 1 total Prestige. | No | First Prestige — the meta-progression loop starts. (Full game only.) |
| 24 | `LPREST_005` → `RIFT_LPREST_005` | Prestige Mark 5 | Earn 5 total Prestige. | No | Five Prestige banked. (Full game only.) |
| 25 | `LPREST_010` → `RIFT_LPREST_010` | Prestige Mark 10 | Earn 10 total Prestige. | No | Ten Prestige — deep meta progression. (Full game only.) |
| 26 | `LPREST_050` → `RIFT_LPREST_050` | Prestige Mark 50 | Earn 50 total Prestige. | **Yes** | The Prestige cap — long grind. (Full game only.) |
| 27 | `LKILL_001000` → `RIFT_LKILL_001000` | Archive Of Ash 1,000 | Defeat 1,000 enemies total. | No | First thousand kills, lifetime. |
| 28 | `LKILL_010000` → `RIFT_LKILL_010000` | Archive Of Ash 10,000 | Defeat 10,000 enemies total. | No | Ten thousand kills, lifetime. |
| 29 | `LKILL_100000` → `RIFT_LKILL_100000` | Archive Of Ash 100,000 | Defeat 100,000 enemies total. | **Yes** | The kill-count cap — long grind. |
| 30 | `LBW_100` → `RIFT_LBW_100` | Best Wave 100 | Set a lifetime best wave of 100. | No | Lifetime best wave 100 — Cycle cleared at least once. |
| 31 | `LBS_1000000` → `RIFT_LBS_1000000` | High Score 1,000,000 | Set a lifetime best score of 1,000,000. | No | Lifetime best score of a million. |
| 32 | `K_BOSS_1000` → `RIFT_K_BOSS_1000` | Bosses Deleted 1000 | Defeat 1000 bosses total. | No | A thousand bosses down. |
| 33 | `CEARN_10000` → `RIFT_CEARN_10000` | Paid In Sparks 10000 | Earn 10000 Credits in a run. | No | Ten thousand credits earned in one run. |
| 34 | `BUY_040` → `RIFT_BUY_040` | Forge A Build 40 | Buy 40 upgrades in a run. | No | Full build bought in one run — the shop cap. |
| 35 | `CMP_0001` → `RIFT_CMP_0001` | Ghost Run W20 / 30s | Reach wave 20 while staying unharmed for 30s. | No | First ghost run — wave + no-hit combined. |
| 36 | `CMP_0016` → `RIFT_CMP_0016` | Ghost Run W50 / 180s | Reach wave 50 while staying unharmed for 180s. | No | Deep ghost run — wave 50 untouched for 3 minutes. |
| 37 | `CMP_0056` → `RIFT_CMP_0056` | Demolition Route W100 / B10 | Reach wave 100 and use 10 bombs in the same run. | **Yes** | Cycle clear with a bomb quota — hardest composite. |
| 38 | `IH_W_050` → `RIFT_IH_W_050` | Infinite Heat Wave 50 | Reach wave 50 in Infinite Heat. | No | Demo milestone — wave 50 in Infinite Heat. |
| 39 | `IH_W_200` → `RIFT_IH_W_200` | Infinite Heat Wave 200 | Reach wave 200 in Infinite Heat. | **Yes** | The Infinite Heat wave cap — deep endless run. |
| 40 | `IH_T_3600` → `RIFT_IH_T_3600` | Endless Drift 60m | Survive 60 minutes in Infinite Heat. | **Yes** | An hour alive in Infinite Heat — the endurance cap. |

**Demo vs full (Steamworks lists are per-app):**
- The FULL game app defines all 40.
- The DEMO app should define only the ones a demo player can earn: the 3 `IH_*` entries plus the `ANY`-mode entries earnable inside Infinite Heat runs (waves, score, time, no-hit, combo, lifetime totals, boss kills, economy, composites — the game evaluates `ANY` rules in any run, including Infinite Heat). The 4 `LPREST_*` entries are NOT earnable in the demo (Prestige is Cycle-only) and must not be listed in the demo app, or they will sit permanently locked.
- **Verify before finalizing the demo list:** confirm in a real Infinite Heat run which `ANY`-mode achievements actually fire there. If any `ANY` entry does not fire in Infinite Heat, drop it from the demo app's list.

**How unlocks flow:** the game calls `PLATFORM.achievements.unlock(internalId)` on every internal unlock (game line 22884, via the wrapped `ach_unlock`; it fires only when the internal unlock actually happened). The preload's pre-seeded `unlock` maps the id to `RIFT_<id>`, checks the 40-entry allowlist, and forwards to Steam. The other 960 internal achievements never reach Steam but keep working in-game. Steam achievement icons do not exist yet — they must be made (one 64×64 icon per achievement, plus a locked grey version) before the Steamworks entries are published.

## 3. Leaderboards — three boards, solo only

| Steam leaderboard name | In-game board | Mode | Display name | Sort | Display type |
|---|---|---|---|---|---|
| `lb_cycle` | `lb_cycle` | 0 (Prestige Cycle) | Prestige Cycle | Descending (higher score = better) | Numeric |
| `lb_infinite` | `lb_infinite` | 1 (Infinite Heat) | Infinite Heat | Descending | Numeric |
| `lb_daily` | `lb_daily` | 2 (Daily) | Daily | Descending | Numeric |

- **Mapping is 1:1.** The game already has exactly these three boards (`LB.boardForMode`, game lines 14529–14531; local top 10 per board, device-only, stored under `rift_<board>_v1`). Steam names match the game board ids deliberately, so no translation table is needed beyond the mode number.
- **Solo only — co-op is UNRANKED.** Design doc `rift-online-design.md` §7: "Co-op scores are UNRANKED in v1. A co-op run never writes to `lb_cycle` / `lb_infinite` / `lb_daily`." There is NO co-op leaderboard in v1. The preload refuses any run stamped `coop`/`isCoop` (see §4[C]). Today local co-op is a stub button (`openCoopStub`, game line 10781), so no co-op run can submit at all; if real local co-op ever lands, the game MUST stamp co-op runs or they could reach Steam — that is a game-side requirement, recorded here.
- **Cheat gate is inherited.** The preload only forwards runs the game's own `LB.submit()` ACCEPTED (`ok:true`). The game's submit already blocks cheat-cancelled runs, bad modes, and receipt mismatches (game lines 14561+). Steam never sees a rejected run.
- **Upload trigger:** run end — cycle-complete auto-submit (game line 13097) and the submit button (`__riftSubmitLastRun`, lines 10605–10662) both flow through `RIFT_LB.submit`, which the preload wraps. One upload per accepted submit. Steam keeps the player's best score per board (Steam leaderboard semantics: `k_ELeaderboardUploadScoreMethodKeepBest`).
- **Download:** top 10 per board (matches the local top-10 display), via `window.__RIFT_STEAM.getSteamBoard(board)`.
- **v1 limit (honest):** the game's leaderboard overlay reads ONLY the local boards (`BACKEND.top`). Steam entries are downloadable through the bridge but the overlay does not display them yet — showing Steam entries in-game needs a future game change. In v1, Steam boards are the online record (visible in the Steam client / community hub); local boards remain the in-game display. The local boards stay as the offline fallback either way.
- **Steamworks setup per board:** create leaderboard → name exactly as above → sort method Descending → display type Numeric → (no special display type needed; scores are plain integers).

## 4. Injection points — how the wrapper hooks the game WITHOUT editing it

All verified against `rift-ascent-full.html` (1,331,480 B, modified Dec 4 00:06; line numbers may shift as the iOS coordinator edits — grep to confirm).

### [A] Achievements — pre-seed `window.PLATFORM` in the preload (BEFORE the game loads)
- Game line 22617: `var PLATFORM = window.PLATFORM || (window.PLATFORM = {});`
- Game line 22626: `PLATFORM.achievements.unlock = PLATFORM.achievements.unlock || function(id){ var key = (APP.storePrep.achievementsPrefix || 'RIFT_') + String(id || ''); window.__RIFT_PLATFORM_LAST_ACH = key; return key; };`
- Because the game uses `||`, a preload that sets `window.PLATFORM.achievements.unlock` FIRST wins — the game keeps the wrapper's version and never installs its local-only stub. The wrapper's version returns the same `RIFT_<id>` key the stub returns (parity: game code that reads the return value behaves identically) and forwards the id to main for the Steam unlock.
- **Wrapper requirement:** the preload MUST run in the main world (`contextIsolation: false, nodeIntegration: true` in `webPreferences`). With `contextIsolation: true`, preload `window` assignments land in an isolated world the game never sees and this hook silently does nothing. Safe here because the Steam window loads ONLY the local bundled game file — it must never load remote URLs.
- Verified by harness (see §7): after simulating the game's own `||` installation, `PLATFORM.achievements.unlock('WAVE_010')` returns `RIFT_WAVE_010` and sends the IPC — the stub never installs.

### [B] Cloud saves — pre-seed `PLATFORM.cloudSave.exportMeta` in the preload (BEFORE the game loads)
- Game line 22639: `PLATFORM.cloudSave.exportMeta = PLATFORM.cloudSave.exportMeta || function(){ return loadSave(); };`
- Same `||` mechanism as [A]. The wrapper's version returns the live save in the same shape `loadSave()` returns (`{ prestige, pp, profile, cycleLoadoutSeed }`), read from the same localStorage key the game uses (`riftAscent_save_v2`, game line 4716), and kicks a Steam Cloud upload as a side effect. `loadSave()` itself is IIFE-lexical and not callable from the preload, hence the direct localStorage read.

### [C] Leaderboards — wrap `window.RIFT_LB.submit` AFTER the game loads (post-load poll)
- `RIFT_LB` does not exist at preload time, so the preload polls (250 ms, 30 s cap) until `window.RIFT_LB.submit` exists, then wraps it once (`__riftSteamWrapped` guard). Wrapping `submit` covers both run-end paths (cycle-complete auto-submit and the submit button) because both call it.
- Forwarding rule: only if the game's submit returned `ok:true`, AND the payload is not stamped co-op. Score forwarded is the game's frozen run score (`payload.score`, captured at run end by `__riftCaptureLastRun`, game lines 10573+).

### [D] Cloud restore — sync IPC in the preload, BEFORE any game script runs
- The preload calls `ipcRenderer.sendSync('rift-steam:restore-save')`; main reads the Steam Cloud bundle and returns it (or null). The preload writes the bundle's keys into `localStorage` before the game boots and reads its save. If Steam has no bundle, local saves stand untouched.
- **Wrapper requirement:** the window's user agent must contain "Steam" (`win.webContents.setUserAgent(ua + ' Steam')`). The game sets `window.__RIFT_PLATFORM` by UA sniffing (game lines 42–55) and OVERWRITES that object at line 42, so pre-seeding it from the preload does not survive — the UA is what makes `PLATFORM.type` become `'steam'` (game line 22618).
- **Google GIS:** the wrapper must NOT load the Google Identity Services script. Steamworks auth (Steam ID) replaces Google sign-in on Steam (plan §3.1). The portal build already strips GIS; the Steam build must do the same in its build step. This preload loads no GIS.

### What the wrapper's `main.js` must do (interface contract)
1. `webPreferences: { contextIsolation: false, nodeIntegration: true, preload: <path to preload-steamworks.js> }` (see [A]).
2. Append "Steam" to the window user agent before loading the game (see [D]).
3. `require('./steamworks-ipc').wireSteamIpc()` before creating the window.
4. Set `edition` in `steamworks-config.js` per build (`'demo'` loads the free game file, `'full'` loads the full game file) and fill in the App IDs once the Steamworks apps exist.
5. Ship the greenworks native binary + Steamworks SDK redistributable (`sdk/redistributable_bin/<platform>`) beside the executable, per greenworks' install docs. **Never ship `steam_appid.txt`** in a production build (dev-only file).
6. Do NOT load the Google GIS script; do NOT copy the game files into `steam/` (the wrapper loads the shared files in place).

## 5. Cloud-save design — per App ID, no cross-app carryover

- **File:** one JSON bundle, `rift-ascent-save.json`, in Steam Cloud (`ISteamRemoteStorage`, via greenworks `saveTextToFile` / `readTextFromFile`).
- **Bundle shape:** `{ ver: 1, exportedAt: <ISO>, keys: { <localStorageKey>: <raw string>, ... } }`.
- **Keys bundled** (all verified in the game file): `riftAscent_save_v2` (progression), `RIFT_ACH_UNLOCKS_V2` (achievement unlock map), `rift_lb_cycle_v1` / `rift_lb_infinite_v1` / `rift_lb_daily_v1` (local top-10 boards), `rift_ascent_v34_prod:store` (store entitlements), `rift_ascent_v34_prod:platform` (platform flags). Save schema version in the game is `2.63-prod.4` (game line 4717).
- **Upload:** every 60 s while playing, 15 s after boot, on every `exportMeta` call, and on `beforeunload` (quit). **Download/restore:** once at boot in the preload, before the game reads localStorage.
- **Per-App-ID (the important part):** Steam Cloud syncs per App ID. The demo and the full game are separate Steam apps with separate App IDs, so the demo's cloud file and the full game's cloud file are DIFFERENT files in DIFFERENT apps. **Demo progress does NOT carry to the full game via Steam Cloud.** This matches plan §1.4 recommendation (a): accept no carryover for v1. Do not promise players their demo progress carries over. Options (b) export/import and (c) shared path remain Gary's call for later.
- **Conflict policy:** last writer wins (Steam Cloud's own sync + this integration's upload-on-quit). No merge logic in v1 — the bundle is written whole. If two machines play offline and both upload, the later upload overwrites. That is acceptable for a single-player save of this size; note it in the Steam FAQ if asked.
- **Steamworks setup:** Steam Cloud must be enabled for the app in Steamworks (Application → Steam Cloud → enable), with enough quota for the bundle (a few KB — the default quota is far larger). No per-file Auto-Cloud path config is needed because the integration writes via the RemoteStorage API directly, not via Auto-Cloud file paths.

## 6. What needs the Steamworks account + App ID to go live (exact setup)

Nothing below can be done from the VM. Gary creates the account (his identity/tax/bank); the $100 Steam Direct fee is his.

1. **Steamworks account** (free to join) + tax/banking + **$100 Steam Direct fee** for the full game (recoupable after $1,000 Adjusted Gross Revenue). The demo attaches to the full game — confirm in Steamworks at setup that it carries no separate fee.
2. **Create two Steamworks apps:** the full game (paid, $1.99 USD) and the demo (free, attached to the full game). Record both App IDs and put them in `steamworks-config.js` (`fullAppId`, `demoAppId`). No App ID is invented here — both are `null` until then.
3. **Achievements (per app):** create the entries from §2 / `steamworks-definitions.json` — API name `RIFT_<id>`, display name, description, hidden flag as listed. Upload icons (64×64 + locked version) for each. Full game: all 40. Demo: the demo-earnable subset only (see §2). **Publish** the changes in Steamworks, or achievements are not obtainable.
4. **Leaderboards (per app):** create `lb_cycle`, `lb_infinite`, `lb_daily` — sort Descending, display Numeric. (Demo app: all three exist — `lb_infinite` is the demo board; `lb_cycle`/`lb_daily` exist but only fill once the player owns the full game. Alternatively create only `lb_infinite` for the demo; decide at setup. Recommendation: create all three in both apps so the code path is identical.)
5. **Steam Cloud:** enable Steam Cloud for both apps in Steamworks.
6. **Test with a Steam client:** install Steam, launch the packaged build from Steam (App ID 480 / Spacewar is Valve's public test app, but Rift Ascent needs its own App ID for real testing), and verify: achievements pop in the Steam overlay, leaderboard uploads appear on the Steam community page, cloud saves sync between two machines. Also verify the greenworks leaderboard method names (see §1 ⚠) against the installed greenworks version FIRST.
7. **Build-time items owned by the wrapper subagent:** greenworks binary matched to the Electron version, Steamworks SDK redistributables beside the executable, `steam_appid.txt` kept out of production builds, UA containing "Steam", GIS stripped.

## 7. What was verified / NOT verified

**Verified (on the VM, 2026-12-03):**
- The game's hooks were read from the source: `ACH.DEF` parsed (exactly 1000 entries; 900 `ANY` + 100 `INFINITE`; category counts enumerated); `PLATFORM` definition (line 22617, `||` pattern — pre-seed survives); `achievements.unlock` stub + call site (lines 22626, 22884); `cloudSave.exportMeta` (line 22639); `SAVE_KEY`/`SAVE_VER` (lines 4716–4717); `ACH.KEY` (line 13987); leaderboard boards + `boardForMode` + submit gate (lines 14487–14660); run-end submit paths (lines 10605–10662, 13097); co-op stub (`openCoopStub`, line 10781); design-doc §7 unranked rule.
- `steamworks.js` 0.4.0's published `client.d.ts` read in full (618 lines): achievement + cloud namespaces present, **no leaderboard namespace**.
- greenworks achievement + cloud method names verified via published API references (search, Dec 2026). greenworks leaderboard method names NOT verified (README fetch failed twice — see §1 ⚠).
- All four JS files pass `node --check`. `steamworks-config.js` loads: 40 achievements, 6 hidden, `appId: null`, `RIFT_WAVE_010` naming, subset allowlist rejects non-subset ids (`RUN_K_5000` → `not_in_steam_subset`). `steamworks.init()` with no App ID returns `{ ok:false, reason:'no_app_id' }` and every Steam call cleanly returns `steam_not_ready` (no crash, no invented ID).
- Preload harness (stubbed Electron + localStorage): cloud restore writes the save key before game code; the game's own `||` installation keeps the wrapper's `unlock` (returns `RIFT_WAVE_010`, sends IPC); `exportMeta` returns the live save shape (`{ prestige: 3, pp: 12, ... }` from the stubbed bundle).

**NOT verified (needs a Steamworks account + App ID + Steam client + packaged build):**
- NOTHING here has run against real Steam. No achievements have popped, no leaderboard upload/download has been tested, no cloud sync has been observed.
- greenworks leaderboard method names (see §1 ⚠) — must be re-checked against the installed greenworks version before the first live test.
- greenworks build for the target Electron version (native binary match) — not attempted on the VM.
- Whether every `ANY`-mode achievement in the subset actually fires during Infinite Heat runs (matters for the demo app's list — see §2).
- Steam overlay behaviour in the Electron window, and the demo→full store-page flow.
- The wrapper itself (other subagent's work) — this integration was written against the documented wrapper interface (§4), not a running wrapper.

## 8. Honest limits

- **Not live.** No Steamworks account, no App ID, no Steam client here. Everything above the "verified" line is code + docs, not a working Steam integration.
- **The subset is a recommendation.** Gary confirms the final 40 (or a different count/list). The code reads the list from `steamworks-config.js`, so changing the subset is a config edit + regenerating `steamworks-definitions.json` — no code change.
- **The §0.5 discrepancy is out of scope here.** Store copy claims leaderboards + co-op are full-only; the code does not gate them. The iOS coordinator owns that fix. These definitions do not depend on it (the boards/achievements are the same in both editions); the store-page copy does.
- **Demo → full save carryover does NOT work in v1** (§5). Do not promise it.
- **Co-op is unranked and online co-op is not in Steam v1** (design only, no netcode). Local co-op only.
- **Steam achievement icons do not exist yet.** They must be made before publishing the Steamworks entries.
- **The game file keeps changing** (iOS coordinator editing). Line numbers cited here are from the Dec 4 00:06 file; re-grep before the live test.

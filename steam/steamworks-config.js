// Rift Ascent — Steamworks configuration (shared by main + preload).
//
// One file, two Steam apps. The demo and the full game are SEPARATE Steam apps
// (separate App IDs, separate installs, separate Steam Cloud — see
// steamworks-mapping.md §5). Both builds run the SAME wrapper code; only this
// config differs between them.
//
// NO App ID is invented here. `appId` is null until Gary creates the Steamworks
// apps. The wrapper MUST refuse to init Steamworks with a null App ID — it runs
// the game with Steam features silently disabled instead of guessing an ID.
//
// How to fill in, once the Steamworks apps exist:
//   1. Full game: set FULL_APP_ID to the full game's App ID.
//   2. Demo:     set DEMO_APP_ID to the demo's App ID.
//   3. Build the demo with `edition: 'demo'` (loads the free/infinite_heat
//      game file) and the full game with `edition: 'full'` (loads the full
//      game file). The wrapper subagent owns the build flag that selects this.

'use strict';

const config = {
  // ---------------------------------------------------------------------------
  // App IDs — FILL IN once the Steamworks apps exist. Do NOT invent values.
  // ---------------------------------------------------------------------------
  // Full game ($1.99) Steam App ID. null = not created yet.
  fullAppId: null,
  // Demo (free) Steam App ID. null = not created yet. The demo is a separate
  // Steam app attached to the full game; it does NOT carry its own $100
  // Steam Direct fee (confirm in Steamworks at setup).
  demoAppId: null,

  // Which build this copy of the config ships in: 'demo' | 'full'.
  // The wrapper build (electron-builder / packaging step) sets this per build.
  // Default 'full' is only a fallback for local dev; a packaged build must
  // set it explicitly.
  edition: 'full',

  // ---------------------------------------------------------------------------
  // Steamworks library
  // ---------------------------------------------------------------------------
  // Primary: greenworks (see steamworks-mapping.md §2 for the full reasoning).
  // greenworks is the only one of the two candidate bindings whose RELEASED
  // version covers all three features we need: achievements, leaderboards
  // AND cloud saves. steamworks.js 0.4.0 (verified from its published
  // client.d.ts, 2026-12-03) has achievement + cloud but NO leaderboard API.
  library: 'greenworks',

  // ---------------------------------------------------------------------------
  // Achievements
  // ---------------------------------------------------------------------------
  // Prefix the game already uses (APP.storePrep.achievementsPrefix, game
  // lines 29 and 22596). The game calls PLATFORM.achievements.unlock(id)
  // with its INTERNAL id (e.g. 'WAVE_010'); the wrapper prepends this to
  // form the Steam API name (e.g. 'RIFT_WAVE_010').
  achievementsPrefix: 'RIFT_',

  // Curated Steam subset: 40 of the game's 1000 internal achievements.
  // Recommendation only — Gary confirms the final subset. Each entry keeps
  // the game's own display name + description verbatim (from ACH.DEF in
  // rift-ascent-full.html), so the Steam page copy matches the game.
  // `hidden: true` = Steam "hidden" achievement (not shown until unlocked).
  achievements: [
    // --- Firsts (onboarding pops: the player's first minutes) ---
    { id: 'WAVE_001',   name: 'Rift Step 1',          desc: 'Reach Wave 1 in a run.',                                   hidden: false, why: 'First wave — the very first Steam pop.' },
    { id: 'LRUN_001',   name: 'Rift Regular 1',       desc: 'Start 1 total runs.',                                      hidden: false, why: 'First run started.' },
    { id: 'SCORE_1000', name: 'Neon Ledger 1,000',    desc: 'Score at least 1,000 in a single run.',                    hidden: false, why: 'First four-figure score.' },
    { id: 'BUY_001',    name: 'Forge A Build 1',      desc: 'Buy 1 upgrades in a run.',                                hidden: false, why: 'First shop purchase — teaches the upgrade economy.' },
    // --- Wave progression (Prestige Cycle spine) ---
    { id: 'WAVE_010',   name: 'Rift Step 10',         desc: 'Reach Wave 10 in a run.',                                  hidden: false, why: 'Early wave milestone.' },
    { id: 'WAVE_025',   name: 'Rift Step 25',         desc: 'Reach Wave 25 in a run.',                                  hidden: false, why: 'Quarter-way to the Cycle clear.' },
    { id: 'WAVE_050',   name: 'Rift Step 50',         desc: 'Reach Wave 50 in a run.',                                  hidden: false, why: 'Half-way to the Cycle clear (wave 100).' },
    { id: 'WAVE_100',   name: 'Rift Step 100',        desc: 'Reach Wave 100 in a run.',                                 hidden: false, why: 'Cycle clear — wave 100 completes a Prestige Cycle.' },
    // --- Score thresholds (single-run) ---
    { id: 'SCORE_10000',  name: 'Neon Ledger 10,000',   desc: 'Score at least 10,000 in a single run.',                 hidden: false, why: 'First five-figure run.' },
    { id: 'SCORE_100000', name: 'Neon Ledger 100,000',  desc: 'Score at least 100,000 in a single run.',                hidden: false, why: 'Six-figure run.' },
    { id: 'SCORE_500000', name: 'Neon Ledger 500,000',  desc: 'Score at least 500,000 in a single run.',                hidden: false, why: 'Half-million run.' },
    { id: 'SCORE_1000000', name: 'Neon Ledger 1,000,000', desc: 'Score at least 1,000,000 in a single run.',            hidden: true,  why: 'Million-point run — endgame score chase (hidden).' },
    // --- Survival (time alive in one run) ---
    { id: 'TIME_0300',  name: 'Hold The Rift 5:00',   desc: 'Survive 5:00 without dying.',                              hidden: false, why: 'Five minutes alive.' },
    { id: 'TIME_0900',  name: 'Hold The Rift 15:00',  desc: 'Survive 15:00 without dying.',                             hidden: false, why: 'Fifteen minutes alive.' },
    { id: 'TIME_1800',  name: 'Hold The Rift 30:00',  desc: 'Survive 30:00 without dying.',                             hidden: false, why: 'Half an hour alive in one run.' },
    // --- No-hit skill ---
    { id: 'NOHIT_0060', name: 'Untouched 60s',        desc: 'Go 60 seconds without taking a hit in a run.',             hidden: false, why: 'One clean minute.' },
    { id: 'NOHIT_0300', name: 'Untouched 300s',       desc: 'Go 300 seconds without taking a hit in a run.',            hidden: false, why: 'Five clean minutes.' },
    { id: 'NOHIT_0600', name: 'Untouched 600s',       desc: 'Go 600 seconds without taking a hit in a run.',            hidden: false, why: 'Ten clean minutes — the no-hit cap.' },
    // --- Combo ---
    { id: 'COMBOM_2',   name: 'Flow State x2',        desc: 'Reach a combo multiplier of x2.',                         hidden: false, why: 'First combo doubling.' },
    { id: 'COMBOM_4',   name: 'Flow State x4',        desc: 'Reach a combo multiplier of x4.',                         hidden: false, why: 'The x4 base combo cap.' },
    { id: 'COMBOM_10',  name: 'Flow State x10',       desc: 'Sustain a x5.5 combo multiplier in a run (UFO surge pushes past the x4 base cap).', hidden: false, why: 'Past the base cap via UFO surge — the combo ceiling.' },
    { id: 'COMBOC_300', name: 'Chain Lightning 300',  desc: 'Reach 300 combo chain kills before the timer breaks.',     hidden: false, why: '300-chain combo — sustained chaining.' },
    // --- Prestige (full game only — Cycle mode) ---
    { id: 'LPREST_001', name: 'Prestige Mark 1',      desc: 'Earn 1 total Prestige.',                                  hidden: false, why: 'First Prestige — the meta-progression loop starts.' },
    { id: 'LPREST_005', name: 'Prestige Mark 5',      desc: 'Earn 5 total Prestige.',                                  hidden: false, why: 'Five Prestige banked.' },
    { id: 'LPREST_010', name: 'Prestige Mark 10',     desc: 'Earn 10 total Prestige.',                                 hidden: false, why: 'Ten Prestige — deep meta progression.' },
    { id: 'LPREST_050', name: 'Prestige Mark 50',     desc: 'Earn 50 total Prestige.',                                 hidden: true,  why: 'The Prestige cap — long grind (hidden).' },
    // --- Lifetime totals ---
    { id: 'LKILL_001000',  name: 'Archive Of Ash 1,000',   desc: 'Defeat 1,000 enemies total.',                        hidden: false, why: 'First thousand kills, lifetime.' },
    { id: 'LKILL_010000',  name: 'Archive Of Ash 10,000',  desc: 'Defeat 10,000 enemies total.',                       hidden: false, why: 'Ten thousand kills, lifetime.' },
    { id: 'LKILL_100000',  name: 'Archive Of Ash 100,000', desc: 'Defeat 100,000 enemies total.',                      hidden: true,  why: 'The kill-count cap — long grind (hidden).' },
    { id: 'LBW_100',       name: 'Best Wave 100',          desc: 'Set a lifetime best wave of 100.',                   hidden: false, why: 'Lifetime best wave 100 — Cycle cleared at least once.' },
    { id: 'LBS_1000000',   name: 'High Score 1,000,000',   desc: 'Set a lifetime best score of 1,000,000.',            hidden: false, why: 'Lifetime best score of a million.' },
    // --- Boss kills + economy ---
    { id: 'K_BOSS_1000',  name: 'Bosses Deleted 1000', desc: 'Defeat 1000 bosses total.',                               hidden: false, why: 'A thousand bosses down.' },
    { id: 'CEARN_10000',  name: 'Paid In Sparks 10000', desc: 'Earn 10000 Credits in a run.',                          hidden: false, why: 'Ten thousand credits earned in one run.' },
    { id: 'BUY_040',      name: 'Forge A Build 40',    desc: 'Buy 40 upgrades in a run.',                              hidden: false, why: 'Full build bought in one run — the shop cap.' },
    // --- Composite skill (multi-condition runs) ---
    { id: 'CMP_0001',     name: 'Ghost Run W20 / 30s',       desc: 'Reach wave 20 while staying unharmed for 30s.',      hidden: false, why: 'First ghost run — wave + no-hit combined.' },
    { id: 'CMP_0016',     name: 'Ghost Run W50 / 180s',      desc: 'Reach wave 50 while staying unharmed for 180s.',     hidden: false, why: 'Deep ghost run — wave 50 untouched for 3 minutes.' },
    { id: 'CMP_0056',     name: 'Demolition Route W100 / B10', desc: 'Reach wave 100 and use 10 bombs in the same run.', hidden: true,  why: 'Cycle clear with a bomb quota — hardest composite (hidden).' },
    // --- Infinite Heat (demo-earnable: the demo is Infinite Heat only) ---
    { id: 'IH_W_050',     name: 'Infinite Heat Wave 50',  desc: 'Reach wave 50 in Infinite Heat.',                     hidden: false, why: 'Demo milestone — wave 50 in Infinite Heat.' },
    { id: 'IH_W_200',     name: 'Infinite Heat Wave 200', desc: 'Reach wave 200 in Infinite Heat.',                    hidden: true,  why: 'The Infinite Heat wave cap — deep endless run (hidden).' },
    { id: 'IH_T_3600',    name: 'Endless Drift 60m',      desc: 'Survive 60 minutes in Infinite Heat.',                hidden: true,  why: 'An hour alive in Infinite Heat — the endurance cap (hidden).' },
  ],

  // ---------------------------------------------------------------------------
  // Leaderboards — solo only. Co-op scores are UNRANKED (design doc §7).
  // ---------------------------------------------------------------------------
  // Steam leaderboard names. Steam sort: descending (higher score = better).
  // Display type: numeric (plain score). In-game board -> Steam board is 1:1.
  // Local boards stay as the offline fallback; Steam is the online record.
  leaderboards: [
    { gameBoard: 'lb_cycle',   steamName: 'lb_cycle',   displayName: 'Prestige Cycle', mode: 0, sort: 'descending', displayType: 'numeric', why: 'Cycle score — the prestige-loop record.' },
    { gameBoard: 'lb_infinite', steamName: 'lb_infinite', displayName: 'Infinite Heat', mode: 1, sort: 'descending', displayType: 'numeric', why: 'Infinite Heat score — the endless-mode record (demo board).' },
    { gameBoard: 'lb_daily',   steamName: 'lb_daily',   displayName: 'Daily',          mode: 2, sort: 'descending', displayType: 'numeric', why: 'Daily challenge score — the seeded-day record.' },
  ],
  // How many top entries to download from Steam for display (local boards
  // show top 10; Steam download matches that).
  leaderboardTopN: 10,

  // ---------------------------------------------------------------------------
  // Cloud saves — Steam Cloud (ISteamRemoteStorage), per App ID.
  // ---------------------------------------------------------------------------
  // One file in Steam Cloud holding a JSON bundle of the game's localStorage
  // keys. Per-App-ID: the demo's cloud file and the full game's cloud file
  // are DIFFERENT files in DIFFERENT apps — demo progress does NOT carry
  // to the full game via Steam Cloud (plan §1.4, recommendation (a): accept
  // no carryover for v1).
  cloudFileName: 'rift-ascent-save.json',
  // localStorage keys bundled into the cloud file (verified in the game file):
  //   riftAscent_save_v2            progression save (SAVE_KEY, line 4716)
  //   RIFT_ACH_UNLOCKS_V2           achievement unlock map (ACH.KEY, line 13987)
  //   rift_lb_cycle_v1              local Cycle board (top 10)
  //   rift_lb_infinite_v1           local Infinite Heat board (top 10)
  //   rift_lb_daily_v1              local Daily board (top 10)
  //   rift_ascent_v34_prod:store    store entitlements (line 22683)
  //   rift_ascent_v34_prod:platform platform flags (line 22560)
  cloudSaveKeys: [
    'riftAscent_save_v2',
    'RIFT_ACH_UNLOCKS_V2',
    'rift_lb_cycle_v1',
    'rift_lb_infinite_v1',
    'rift_lb_daily_v1',
    'rift_ascent_v34_prod:store',
    'rift_ascent_v34_prod:platform',
  ],
  // Upload cadence: every N ms while playing, plus on run end and on quit.
  cloudUploadIntervalMs: 60000,
};

// Active App ID for this build: null until the Steamworks apps exist.
config.appId = config.edition === 'demo' ? config.demoAppId : config.fullAppId;

// Steam API name for a game-internal achievement id.
config.steamAchievementName = function steamAchievementName(internalId) {
  return (config.achievementsPrefix || 'RIFT_') + String(internalId || '');
};

// Is this internal achievement id in the curated Steam subset?
config.isSteamAchievement = function isSteamAchievement(internalId) {
  return config.achievements.some(function (a) { return a.id === String(internalId); });
};

// Steam leaderboard def for a game board id (lb_cycle / lb_infinite / lb_daily).
config.leaderboardForBoard = function leaderboardForBoard(gameBoard) {
  return config.leaderboards.find(function (l) { return l.gameBoard === gameBoard; }) || null;
};

// Steam leaderboard def for a run mode number (0 cycle, 1 infinite, 2 daily).
config.leaderboardForMode = function leaderboardForMode(mode) {
  return config.leaderboards.find(function (l) { return l.mode === mode; }) || null;
};

module.exports = config;

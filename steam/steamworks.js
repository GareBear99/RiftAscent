// Rift Ascent — Steamworks integration, main process (Electron).
//
// Library: greenworks (Node binding for the Steamworks API).
// Why greenworks and not steamworks.js — verified 2026-12-03:
//   * steamworks.js 0.4.0's published client.d.ts has achievement.*
//     (activate / isActivated / clear) and cloud.* (readFile / writeFile /
//     deleteFile / fileExists) but NO leaderboard namespace at all. Its
//     leaderboard PRs are unmerged. It cannot do all three features.
//   * greenworks (C++/NAN, prebuilt per Electron version) covers all three:
//     activateAchievement / getAchievement / clearAchievement, leaderboard
//     upload + download, and SaveTextToFile / ReadTextFromFile cloud.
//     Achievement + cloud method names below were verified against
//     greenworks' published API surface (search, Dec 2026).
//   * Cost: greenworks must match the Electron version (rebuild or pick the
//     matching prebuilt). That is a build-time step, not a runtime risk.
//   * Fallback if greenworks cannot be built for the target Electron:
//     steamworks.js for achievements + cloud + overlay, leaderboards
//     deferred. Do NOT silently ship leaderboards as "done" on that path.
//
// What this module does (main process only — the native binding cannot run
// in the renderer):
//   1. init() — loads greenworks, calls initAPI(). If there is no App ID
//      yet, no Steam client, or greenworks fails to load, it logs and
//      returns { ok:false } and EVERYTHING below becomes a silent no-op.
//      The game never sees Steam fail. Steam is never required to play.
//   2. Achievements — unlockSteamAchievement(internalId): maps the game's
//      internal id to the RIFT_ Steam API name, checks the curated subset
//      allowlist, calls greenworks.activateAchievement. Non-subset ids are
//      ignored for Steam (the game still tracks all 1000 internally).
//   3. Leaderboards — uploadScore(board, score): uploads a solo run score
//      to the matching Steam leaderboard. downloadTop(board): downloads the
//      top N entries. Solo ONLY — the caller must never pass a co-op run
//      (see the co-op guard in preload-steamworks.js).
//   4. Cloud saves — uploadSave(bundleJson) / downloadSave(): writes/reads
//      the JSON bundle (see config.cloudFileName) via ISteamRemoteStorage.
//
// ⚠ LEADERBOARD METHOD NAMES — RE-VERIFY AT BUILD TIME.
// The greenworks README could not be fetched on this VM (two fetch attempts
// returned 404 for the raw README path), so the leaderboard call names in
// uploadScore/downloadTop below are written from the binding's documented
// API as I know it (uploadScore / downloadScores style) and are flagged
// UNVERIFIED. Before the first live test, check them against the
// greenworks version actually installed (its README / greenworks.js) and
// fix this file. Achievements + cloud names WERE verified; leaderboards
// were NOT. Do not claim leaderboards work until they are tested live.

'use strict';

const config = require('./steamworks-config');

let greenworks = null;
let initialized = false;
let initError = null;

function log(...args) {
  try { console.log('[rift-steam]', ...args); } catch (_e) { /* ignore */ }
}

// --- init ---------------------------------------------------------------

function init() {
  if (initialized) return { ok: true };
  if (initError) return { ok: false, reason: initError };

  const appId = config.appId;
  if (!appId) {
    // No Steamworks app exists yet. This is EXPECTED until Gary creates the
    // Steamworks account + apps. Never invent an App ID.
    initError = 'no_app_id';
    log('Steamworks disabled: no App ID configured (config.appId is null). ' +
      'Set fullAppId / demoAppId in steamworks-config.js once the Steamworks apps exist.');
    return { ok: false, reason: 'no_app_id' };
  }

  try {
    greenworks = require('greenworks');
  } catch (e) {
    initError = 'greenworks_load_failed';
    log('Steamworks disabled: greenworks failed to load:', e && e.message);
    return { ok: false, reason: 'greenworks_load_failed' };
  }

  try {
    // greenworks.initAPI() reads steam_appid.txt OR the App ID passed via
    // the Steam client. In a packaged build launched from Steam the client
    // supplies it; steam_appid.txt must NOT ship in the production build
    // (it is a dev-only file — never ship it).
    initialized = !!greenworks.initAPI();
  } catch (e) {
    initError = 'init_api_failed';
    log('Steamworks disabled: initAPI() threw:', e && e.message);
    return { ok: false, reason: 'init_api_failed' };
  }

  if (!initialized) {
    initError = 'steam_not_running';
    log('Steamworks disabled: initAPI() returned false (Steam client not running, or App ID not owned).');
    return { ok: false, reason: 'steam_not_running' };
  }

  log('Steamworks initialized. App ID:', appId, 'Steam ID:', steamId(), 'Edition:', config.edition);
  return { ok: true };
}

function isReady() {
  return initialized && !!greenworks;
}

function steamId() {
  try {
    if (!isReady()) return null;
    const id = greenworks.getSteamId();
    return id ? String(id.steamId || id) : null;
  } catch (_e) { return null; }
}

// --- Achievements -------------------------------------------------------
// The game calls PLATFORM.achievements.unlock(internalId) on every internal
// unlock (game line 22884, via the wrapped ach_unlock). The preload forwards
// here. Only the curated 40 reach Steam; the other 960 stay internal-only.

function unlockSteamAchievement(internalId) {
  const id = String(internalId || '');
  if (!id) return { ok: false, reason: 'empty_id' };
  if (!config.isSteamAchievement(id)) {
    // Not in the curated subset — correct behaviour, not an error.
    return { ok: false, reason: 'not_in_steam_subset' };
  }
  if (!isReady()) return { ok: false, reason: 'steam_not_ready' };

  const steamName = config.steamAchievementName(id);
  try {
    greenworks.activateAchievement(
      steamName,
      function () { log('Achievement unlocked on Steam:', steamName); },
      function (err) { log('Achievement FAILED on Steam:', steamName, err); }
    );
    return { ok: true, steamName };
  } catch (e) {
    log('activateAchievement threw:', steamName, e && e.message);
    return { ok: false, reason: 'activate_threw' };
  }
}

function isSteamAchievementUnlocked(internalId) {
  // Sync check used at startup to reconcile: if Steam already has it, the
  // game already has it internally (the game is the source of truth for
  // unlocks; this is only a diagnostic).
  if (!isReady()) return null;
  try {
    let out = null;
    greenworks.getAchievement(
      config.steamAchievementName(internalId),
      function (achieved) { out = !!achieved; },
      function () { out = null; }
    );
    return out;
  } catch (_e) { return null; }
}

// --- Leaderboards -------------------------------------------------------
// Solo ONLY. The preload only forwards runs the game's own LB.submit()
// accepted (ok:true) — which already blocks cheat-cancelled runs — and
// refuses any run stamped co-op. There is NO co-op leaderboard in v1.
//
// ⚠ METHOD NAMES UNVERIFIED — see the header note. Re-verify against the
// installed greenworks version before the first live test.

function uploadScore(gameBoard, score) {
  const lb = config.leaderboardForBoard(gameBoard);
  if (!lb) return { ok: false, reason: 'unknown_board' };
  const s = Math.floor(Number(score) || 0);
  if (!isReady()) return { ok: false, reason: 'steam_not_ready' };

  try {
    greenworks.uploadScore(
      lb.steamName,
      s,
      function () { log('Score uploaded to Steam leaderboard', lb.steamName, s); },
      function (err) { log('Score upload FAILED:', lb.steamName, s, err); }
    );
    return { ok: true, board: lb.steamName, score: s };
  } catch (e) {
    log('uploadScore threw:', lb.steamName, e && e.message);
    return { ok: false, reason: 'upload_threw' };
  }
}

// Download the top N entries of a Steam leaderboard (default 10, matching
// the game's local top-10 boards). Returns entries via callback because
// greenworks leaderboard downloads are async with (success, error) style.
// `onDone(entries|null)` — entries are [{ steamId, score, rank, ... }] in
// the shape greenworks returns; normalize at the call site.
function downloadTop(gameBoard, onDone) {
  const lb = config.leaderboardForBoard(gameBoard);
  if (!lb || typeof onDone !== 'function') return { ok: false, reason: 'bad_args' };
  if (!isReady()) { onDone(null); return { ok: false, reason: 'steam_not_ready' }; }

  try {
    greenworks.downloadScores(
      lb.steamName,
      1,
      config.leaderboardTopN,
      function (entries) { onDone(entries || []); },
      function (err) { log('Leaderboard download FAILED:', lb.steamName, err); onDone(null); }
    );
    return { ok: true };
  } catch (e) {
    log('downloadScores threw:', lb.steamName, e && e.message);
    onDone(null);
    return { ok: false, reason: 'download_threw' };
  }
}

// --- Cloud saves --------------------------------------------------------
// One JSON bundle file in Steam Cloud (ISteamRemoteStorage), per App ID.
// The bundle is a map of localStorage key -> raw string value, built by the
// preload (which can read the renderer's localStorage). Steam Cloud syncs
// the file between machines for the SAME App ID only.

function uploadSave(bundleJson) {
  if (typeof bundleJson !== 'string' || !bundleJson) return { ok: false, reason: 'empty_bundle' };
  if (!isReady()) return { ok: false, reason: 'steam_not_ready' };
  try {
    const ok = greenworks.saveTextToFile(config.cloudFileName, bundleJson);
    if (ok) log('Save bundle uploaded to Steam Cloud:', config.cloudFileName, bundleJson.length, 'bytes');
    else log('Save bundle upload FAILED (saveTextToFile returned false):', config.cloudFileName);
    return { ok: !!ok };
  } catch (e) {
    log('saveTextToFile threw:', e && e.message);
    return { ok: false, reason: 'save_threw' };
  }
}

function downloadSave() {
  if (!isReady()) return { ok: false, reason: 'steam_not_ready' };
  try {
    const content = greenworks.readTextFromFile(config.cloudFileName);
    if (typeof content !== 'string' || !content) return { ok: false, reason: 'no_cloud_save' };
    log('Save bundle downloaded from Steam Cloud:', config.cloudFileName, content.length, 'bytes');
    return { ok: true, bundleJson: content };
  } catch (e) {
    log('readTextFromFile threw:', e && e.message);
    return { ok: false, reason: 'read_threw' };
  }
}

function cloudQuota() {
  if (!isReady()) return null;
  try { return greenworks.getCloudQuota(); } catch (_e) { return null; }
}

module.exports = {
  init,
  isReady,
  steamId,
  unlockSteamAchievement,
  isSteamAchievementUnlocked,
  uploadScore,
  downloadTop,
  uploadSave,
  downloadSave,
  cloudQuota,
  config,
};

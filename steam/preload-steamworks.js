// Rift Ascent — Steamworks preload bridge.
//
// This file runs in the Electron PRELOAD (before the game file loads) and is
// the ONLY place that touches the game's runtime hooks. It does NOT edit the
// shared game files — everything here is a runtime injection.
//
// ⚠ WRAPPER REQUIREMENT — read this first (for the Electron wrapper subagent):
//   The preload MUST run in the MAIN world: webPreferences {
//     contextIsolation: false, nodeIntegration: true }
//   (the same setting the steamworks.js README documents). With
//   contextIsolation: true, assignments to `window.PLATFORM` in this file
//   land in an isolated world the game never sees, and NONE of the hooks
//   below work. This is safe here because the Steam window loads ONLY the
//   local bundled game file — it must never load remote URLs.
//   The wrapper must ALSO append "Steam" to the window's user agent
//   (win.webContents.setUserAgent(ua + ' Steam')): the game's platform
//   sniff (game lines 42-55) reads the UA, and the game OVERWRITES
//   window.__RIFT_PLATFORM at line 42, so pre-seeding that object from
//   the preload does not survive. The UA is what makes PLATFORM.type
//   become 'steam' (game line 22618). The PLATFORM pre-seed below works
//   because the game defines PLATFORM as
//   `var PLATFORM = window.PLATFORM || (window.PLATFORM = {})` (line 22617)
//   and every hook below is installed with `||` — a pre-seeded value wins.
//
// Injection points (all verified in rift-ascent-full.html):
//   [A] window.PLATFORM.achievements.unlock  (game line 22626)
//       Game: `PLATFORM.achievements.unlock = PLATFORM.achievements.unlock
//       || function(id){ ... return 'RIFT_' + id; }`. Pre-seeding unlock
//       BEFORE the game loads makes the game keep the wrapper's version.
//       The game calls it from the wrapped ach_unlock (line 22884) on
//       every internal achievement unlock, with the INTERNAL id.
//   [B] window.PLATFORM.cloudSave.exportMeta (game line 22639)
//       Game: `PLATFORM.cloudSave.exportMeta = ... || function(){
//       return loadSave(); }`. Pre-seeding makes the game keep the
//       wrapper's version, which returns the live save (read from
//       localStorage, same shape as loadSave()) AND kicks a Steam Cloud
//       upload. See steamworks-mapping.md §5.
//   [C] window.RIFT_LB.submit — wrapped AFTER the game loads (post-load
//       poll, see below). The game exposes RIFT_LB.submit(payload) and
//       __riftSubmitLastRun() (lines 10605-10662, 14561+). Wrapping submit
//       covers both run-end paths (cycle-complete auto-submit, line 13097,
//       and the submit button). Only runs the game's own submit ACCEPTED
//       (ok:true) are forwarded to Steam — the game's cheat gate already
//       rejected cheat-cancelled runs by then.
//   [D] Cloud restore — BEFORE the game reads localStorage. The preload
//       asks main (sync IPC) for the Steam Cloud bundle and writes its
//       keys into localStorage before any game script runs. If Steam has
//       no bundle, local saves stand.

'use strict';

const { ipcRenderer } = require('electron');
const config = require('./steamworks-config');

// ---------------------------------------------------------------------------
// [D] Cloud restore — runs first, before any game script.
// ---------------------------------------------------------------------------
(function restoreCloudSave() {
  try {
    // Sync IPC: main reads Steam Cloud (greenworks.readTextFromFile) and
    // returns the bundle JSON string, or null. Sync is required here —
    // the game reads localStorage during its own boot, so the restore
    // must complete before the first game script executes.
    const bundleJson = ipcRenderer.sendSync('rift-steam:restore-save');
    if (!bundleJson || typeof bundleJson !== 'string') return;
    const parsed = JSON.parse(bundleJson);
    if (!parsed || typeof parsed !== 'object') return;
    // Bundle shape: { ver, exportedAt, keys: { <localStorageKey>: <raw string> } }
    // (tolerates a flat { <key>: <value> } bundle from older/other writers).
    const bundle = (parsed.keys && typeof parsed.keys === 'object') ? parsed.keys : parsed;
    let restored = 0;
    for (const key of config.cloudSaveKeys) {
      if (typeof bundle[key] === 'string') {
        try { window.localStorage.setItem(key, bundle[key]); restored++; } catch (_e) { /* ignore */ }
      }
    }
    try { console.log('[rift-steam] Restored ' + restored + ' keys from Steam Cloud.'); } catch (_e) {}
  } catch (_e) {
    // Steam unavailable / no cloud save: play on with local saves.
  }
})();

// ---------------------------------------------------------------------------
// [A] Achievement unlock hook — pre-seeded BEFORE the game loads.
// ---------------------------------------------------------------------------
function steamUnlock(internalId) {
  const id = String(internalId || '');
  const key = config.steamAchievementName(id);
  // Parity with the game's own stub (line 22626-22632): it records the
  // last unlock key on window.__RIFT_PLATFORM_LAST_ACH and returns it.
  try { window.__RIFT_PLATFORM_LAST_ACH = key; } catch (_e) {}
  if (id) {
    try { ipcRenderer.send('rift-steam:achievement', id); } catch (_e) {}
  }
  return key;
}

try {
  const PLATFORM = (window.PLATFORM = window.PLATFORM || {});
  PLATFORM.achievements = PLATFORM.achievements || {};
  // The game's `||` at line 22626 keeps this function. If the wrapper
  // ever fails to set it first, the game installs its local-only stub.
  PLATFORM.achievements.unlock = steamUnlock;
} catch (_e) {}

// ---------------------------------------------------------------------------
// [B] Cloud-save export hook — pre-seeded BEFORE the game loads.
// ---------------------------------------------------------------------------
function steamExportMeta() {
  // Return the live progression save in the same shape loadSave() returns
  // ({ prestige, pp, profile, cycleLoadoutSeed }), read from the same
  // localStorage key the game uses (SAVE_KEY 'riftAscent_save_v2').
  // loadSave() itself is IIFE-lexical in the game and not callable here,
  // so we read its storage key directly.
  let save = { prestige: 0, pp: 0, profile: null, cycleLoadoutSeed: '' };
  try {
    const raw = window.localStorage.getItem('riftAscent_save_v2');
    if (raw) {
      const data = JSON.parse(raw);
      save = {
        prestige: (data && Number.isFinite(data.prestige)) ? (data.prestige | 0) : 0,
        pp: (data && Number.isFinite(data.pp)) ? (data.pp | 0) : 0,
        profile: (data && typeof data.profile === 'object') ? data.profile : null,
        cycleLoadoutSeed: (data && typeof data.cycleLoadoutSeed === 'string') ? data.cycleLoadoutSeed : '',
      };
    }
  } catch (_e) {}
  // Side effect: sync the whole bundle to Steam Cloud now.
  try { ipcRenderer.send('rift-steam:upload-save'); } catch (_e) {}
  return save;
}

try {
  const PLATFORM = (window.PLATFORM = window.PLATFORM || {});
  PLATFORM.cloudSave = PLATFORM.cloudSave || {};
  PLATFORM.cloudSave.exportMeta = steamExportMeta;
} catch (_e) {}

// ---------------------------------------------------------------------------
// [C] Leaderboard hook — wrapped AFTER the game defines RIFT_LB.
// ---------------------------------------------------------------------------
function wrapLeaderboards() {
  try {
    const LB = window.RIFT_LB;
    if (!LB || typeof LB.submit !== 'function' || LB.submit.__riftSteamWrapped) return false;
    const baseSubmit = LB.submit;
    const wrapped = function (payload) {
      const res = baseSubmit.apply(this, arguments);
      try {
        // Forward ONLY runs the game accepted (ok:true). The game's own
        // submit already blocked cheat-cancelled runs, bad modes, and
        // receipt mismatches — Steam never sees those.
        // SOLO ONLY: refuse any run stamped co-op. The game has no co-op
        // flag today (local co-op is a stub button; design doc §7 says
        // co-op scores are UNRANKED), so this checks the field if a
        // future game change ever adds one. If real local co-op lands,
        // the game MUST stamp co-op runs or they could reach Steam.
        if (res && res.ok && payload && payload.coop !== true && !payload.isCoop) {
          const board = res.board || (payload.mode === 0 ? 'lb_cycle' : payload.mode === 1 ? 'lb_infinite' : payload.mode === 2 ? 'lb_daily' : null);
          if (board && typeof payload.score === 'number') {
            ipcRenderer.send('rift-steam:leaderboard', { board, score: payload.score | 0 });
          }
        }
      } catch (_e) {}
      return res;
    };
    wrapped.__riftSteamWrapped = true;
    LB.submit = wrapped;
    return true;
  } catch (_e) {
    return false;
  }
}

// RIFT_LB is defined by a game script that runs after the preload, so poll
// briefly until it appears (then stop). 30 s cap — if the game never
// defines it (e.g. a future game change), Steam leaderboards simply stay
// off and the local boards keep working.
(function pollForLeaderboards() {
  if (wrapLeaderboards()) return;
  const started = Date.now();
  const timer = setInterval(function () {
    if (wrapLeaderboards() || Date.now() - started > 30000) clearInterval(timer);
  }, 250);
})();

// ---------------------------------------------------------------------------
// Renderer-facing API + periodic cloud upload.
// ---------------------------------------------------------------------------
try {
  window.__RIFT_STEAM = {
    // Is Steamworks live in this session? (main replies via invoke.)
    isReady: function () { return ipcRenderer.sendSync('rift-steam:is-ready'); },
    // Download the Steam top-10 for a board. Promise<entries|null>.
    // NOTE (v1 limit): the game's leaderboard overlay reads only the LOCAL
    // boards (BACKEND.top). Steam entries are available here for a future
    // game change to display; v1 does not re-render the overlay.
    getSteamBoard: function (board) {
      return ipcRenderer.invoke('rift-steam:get-board', String(board || ''));
    },
    // Steam display name of the signed-in player (for diagnostics only —
    // Steam leaderboards attach the Steam persona automatically).
    playerName: null,
    // The curated subset, for any in-game UI that wants to list it.
    steamAchievements: config.achievements.map(function (a) { return a.id; }),
  };
} catch (_e) {}

// Periodic cloud upload (every config.cloudUploadIntervalMs) + on quit.
// The bundle is built here (renderer can read localStorage) and sent to
// main, which writes it to Steam Cloud.
function buildSaveBundle() {
  const bundle = { ver: 1, exportedAt: new Date().toISOString(), keys: {} };
  for (const key of config.cloudSaveKeys) {
    try {
      const v = window.localStorage.getItem(key);
      if (typeof v === 'string') bundle.keys[key] = v;
    } catch (_e) {}
  }
  return JSON.stringify(bundle);
}

function uploadSaveNow() {
  try { ipcRenderer.send('rift-steam:upload-save-json', buildSaveBundle()); } catch (_e) {}
}

try {
  setInterval(uploadSaveNow, config.cloudUploadIntervalMs);
  window.addEventListener('beforeunload', uploadSaveNow);
} catch (_e) {}

// Upload once shortly after boot too (covers "played 5 minutes, quit").
try { setTimeout(uploadSaveNow, 15000); } catch (_e) {}

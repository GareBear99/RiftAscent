/**
 * Rift Ascent — Steam Electron preload.
 *
 * Runs before ANY page script, in the MAIN world (main.js sets
 * contextIsolation: false + nodeIntegration: true — required by the
 * Steamworks contract, see preload-steamworks.js header).
 *
 * This file chains the Steamworks preload FIRST: preload-steamworks.js
 * pre-seeds window.PLATFORM.achievements.unlock and
 * window.PLATFORM.cloudSave.exportMeta before the game loads (the game's
 * `||` at lines 22627 / 22640 keeps the wrapper's versions), wraps
 * RIFT_LB.submit after load, and restores the Steam Cloud save before the
 * game reads localStorage. With no App ID yet all of that silently no-ops.
 *
 * PLATFORM.type = 'steam' — NOT set here (correction, verified):
 *   The game's head script (rift-ascent-full.html lines ~36-53,
 *   identical in index.html) OVERWRITES
 *   window.__RIFT_PLATFORM at line 42 from a UA sniff
 *   (isSteamDeckLike = /Steam|Valve|Gamepad/i.test(ua), line 41). Any
 *   preload assignment of window.__RIFT_PLATFORM.isSteamDeckLike = true
 *   is therefore WIPED before the main script runs. The correct mechanism
 *   is the USER AGENT: main.js appends " RiftAscent/Steam" to Electron's
 *   Chromium UA, the game's own regex computes isSteamDeckLike = true,
 *   and the main script sets PLATFORM.type = 'steam' at game line 22619
 *   (both files). This preload deliberately sets no platform flag.
 *
 * What this file does expose (diagnostics only):
 *   __RIFT_STEAM_WRAPPER   — { edition, editionLabel, platform:'steam',
 *                              wrapper:'electron' } (frozen).
 *   __RIFT_STEAM_STORE_URL — mirror of the configured store URL
 *                              (placeholder 'SET_STEAM_STORE_URL' until the
 *                              Steam app exists). The actual STORE_URLS.steam
 *                              fill is done by main.js after load; this is
 *                              only a diagnostic mirror, not the mechanism.
 *
 * Verified against: rift-ascent-full.html:41 (regex), :42 (overwrite),
 * :22618 (var PLATFORM = window.PLATFORM || ...), :22619 (PLATFORM.type),
 * :22627 / :22640 (hook ||). Same numbers in index.html.
 */
'use strict';

// Steamworks preload FIRST — its cloud restore must run before any game
// script reads localStorage, and its PLATFORM pre-seed must exist before
// the game's main script (line 22618+) runs.
try {
  require('./preload-steamworks.js');
} catch (err) {
  try { console.error('[rift-steam] preload-steamworks failed:', err && err.message); } catch (_e) {}
}

// Edition: env override in dev, otherwise the packaged config's
// defaultEdition (pack.js rewrites it per edition at package time).
let edition = (process.env.RIFT_STEAM_EDITION || '').toLowerCase();
let steamStoreUrl = 'SET_STEAM_STORE_URL';
try {
  const fs = require('fs');
  const path = require('path');
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'steam.config.json'), 'utf8'));
  if (!edition) edition = String((cfg.defaultEdition || 'demo')).toLowerCase();
  if (typeof cfg.steamStoreUrl === 'string') steamStoreUrl = cfg.steamStoreUrl;
} catch (_e) { /* config unreadable: keep placeholder defaults */ }
if (edition !== 'demo' && edition !== 'full') edition = 'demo';

try {
  const { contextBridge } = require('electron');
  contextBridge.exposeInMainWorld('__RIFT_STEAM_WRAPPER', Object.freeze({
    edition,
    editionLabel: edition === 'full' ? 'full' : 'infinite_heat',
    platform: 'steam',
    wrapper: 'electron',
  }));
  // Diagnostic mirror of the configured store URL (see header).
  contextBridge.exposeInMainWorld('__RIFT_STEAM_STORE_URL', steamStoreUrl);
} catch (_e) {
  // contextBridge unavailable (should not happen in a preload): fall back
  // to direct main-world assignment — this preload runs in the main world.
  try {
    window.__RIFT_STEAM_WRAPPER = Object.freeze({
      edition,
      editionLabel: edition === 'full' ? 'full' : 'infinite_heat',
      platform: 'steam',
      wrapper: 'electron',
    });
    window.__RIFT_STEAM_STORE_URL = steamStoreUrl;
  } catch (_e2) {}
}

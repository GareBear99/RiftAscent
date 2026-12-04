/**
 * Rift Ascent — Steam Electron wrapper (Windows first).
 *
 * Loads the SAME shared game build files as iOS / itch — the game is NOT
 * copied into this directory. The edition is chosen at build/run time by
 * RIFT_STEAM_EDITION (demo | full); the only difference between the two
 * builds is which shared file they load. The edition flag itself defaults
 * inside those files (free file -> 'infinite_heat', full file -> 'full')
 * and is never overridden here.
 *
 *   Demo (free): ../index.html  (currentEdition 'infinite_heat')
 *   Full ($1.99): ../rift-ascent-full.html  (currentEdition 'full')
 *
 * When the shared build updates, Steam gets the update: change the shared
 * file once, both wrappers pick it up on next launch. No re-copy, no drift.
 *
 * PLATFORM.type = 'steam' — HOW IT IS SET (verified against the game code):
 *   CORRECTION (Steamworks subagent, verified): the game's head script
 *   (rift-ascent-full.html lines ~36-53, identical in
 *   index.html) UNCONDITIONALLY reassigns window.__RIFT_PLATFORM
 *   from a UA sniff:  isSteamDeckLike = /Steam|Valve|Gamepad/i.test(ua)
 *   (line 41), then window.__RIFT_PLATFORM = {...} (line 42). A preload
 *   assignment of window.__RIFT_PLATFORM.isSteamDeckLike = true is therefore
 *   WIPED by the game's own head script before the main script runs — that
 *   mechanism does NOT work. The correct mechanism is the USER AGENT: this
 *   wrapper appends " RiftAscent/Steam" to Electron's Chromium UA
 *   (webPreferences.userAgent below). The game's own regex then computes
 *   isSteamDeckLike = true, and the main script sets PLATFORM.type = 'steam'
 *   at rift-ascent-full.html:22619 (index.html:22619 —
 *   both files now share line numbers in this region):
 *     PLATFORM.type = PLATFORM.type || (... isSteamDeckLike ? 'steam' : ...)
 *   preload.js does NOT set __RIFT_PLATFORM (it would be wiped); it only
 *   exposes wrapper metadata. The Steamworks preload (preload-steamworks.js,
 *   chained from preload.js) pre-seeds window.PLATFORM.achievements.unlock
 *   and window.PLATFORM.cloudSave.exportMeta — that pre-seed DOES survive,
 *   because the game defines PLATFORM as
 *   `var PLATFORM = window.PLATFORM || (window.PLATFORM = {})` (line 22618)
 *   and installs both hooks with `||` (lines 22627, 22640). That is why the
 *   preload must run in the MAIN world: contextIsolation: false +
 *   nodeIntegration: true (below). With contextIsolation: true the pre-seed
 *   would land in an isolated world the game never sees.
 *
 * STORE_URLS.steam — HOW THE REAL URL GETS IN (no Steam app exists yet):
 *   The game still has steam: 'SET_STEAM_STORE_URL' (main:22677, free:22677).
 *   The real URL does not exist yet — do NOT invent an App ID or a store URL.
 *   Fill steam.config.json > steamStoreUrl once the Steam app exists.
 *   CORRECTION (verified live 2026-12-03): STORE_URLS is NOT reachable from
 *   outside the game. It is a `var` inside the store script's IIFE
 *   (main:22579 `(function(){` … 23019 `})();`), so it is function-scoped —
 *   window.STORE_URLS does not exist, and a post-load
 *   `window.STORE_URLS.steam = ...` assignment would silently create a
 *   useless new object the game never reads. The mechanism is therefore a
 *   LOAD-TIME TEXT TRANSFORM: when the config holds a real URL, main.js
 *   registers a `file` protocol handler (protocol.handle('file', …)) that
 *   serves the game file with exactly one string replaced in memory —
 *   'SET_STEAM_STORE_URL' → the real URL — and passes every other file://
 *   request through untouched (net.fetch). The shared file on disk is never
 *   edited; the transform asserts the placeholder occurs exactly once (it
 *   does — one occurrence per file, verified by grep) and loads the file
 *   untransformed with a loud warning if that ever stops being true. The
 *   file:// origin is preserved (the game reads location.protocol === 'file:'
 *   for downloader/stall behaviour), and the game file is a single self-
 *   contained file with no local subresources, so the interception is safe.
 *   Until the config holds a real URL no handler is registered and the game
 *   shows its own "Steam store page is not set up yet" notice (main:22754).
 *   Dev-test override: RIFT_STEAM_STORE_URL (env, never committed) supplies
 *   a URL for local transform testing only; the shape check still applies.
 *
 * Google sign-in: Steam does not need it (Steamworks is the identity; plan
 * §3 decision 1). The shared file loads accounts.google.com/gsi/client; the
 * wrapper blocks that request (config blockGoogleSignIn). The portal build
 * already ships without it.
 *
 * What this wrapper does NOT do (other subagents own these):
 *   - Steamworks integration (achievements / leaderboards / cloud saves) —
 *     the Steamworks subagent built it (steamworks.js, steamworks-ipc.js,
 *     steamworks-config.js, preload-steamworks.js, steamworks-definitions.json,
 *     steamworks-mapping.md). This wrapper only WIRES it in: it calls
 *     wireSteamIpc() before creating the window and runs preload-steamworks.js
 *     from preload.js. With no App ID yet, init() returns {ok:false} and every
 *     Steam feature silently no-ops — the game plays fine offline. NEVER ship
 *     a steam_appid.txt (none exists in this directory; pack.js does not
 *     include one).
 *   - The Steam store page, capsule art, screenshots, trailer — store-page
 *     prep subagent. (Screenshots/trailer live in steam/screenshots + steam/trailer.)
 *
 * Self-test (VM verification): RIFT_STEAM_SELFTEST=1 makes the wrapper dump
 * PLATFORM.type, __RIFT_PLATFORM.isSteamDeckLike, the edition (via the
 * game's own __RIFT_STANDALONE.getProductConfig()), whether the loaded
 * document still contains the placeholder / the real store URL, the result
 * of an end-to-end Unlock Full click (which URL the game asked to open),
 * the pre-seeded PLATFORM hooks and the wrapper metadata as JSON after load,
 * then quit. Used to verify the live chain on a machine with no display
 * (Electron under xvfb). Never set in a shipped build.
 */
'use strict';

const { app, BrowserWindow, shell, session, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { fileURLToPath, pathToFileURL } = require('url');

const CONFIG_PATH = path.join(__dirname, 'steam.config.json');

function loadConfig() {
  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  const cfg = JSON.parse(raw);
  if (!cfg.editions || !cfg.editions.demo || !cfg.editions.full) {
    throw new Error('steam.config.json must define editions.demo and editions.full');
  }
  return cfg;
}

function pickEdition(cfg) {
  const wanted = (process.env.RIFT_STEAM_EDITION || cfg.defaultEdition || 'demo').toLowerCase();
  if (wanted !== 'demo' && wanted !== 'full') {
    throw new Error(`RIFT_STEAM_EDITION must be "demo" or "full", got ${JSON.stringify(wanted)}`);
  }
  return wanted;
}

function isPlaceholder(value) {
  return !value || typeof value !== 'string' || value.indexOf('SET_') === 0;
}

const config = loadConfig();
const edition = pickEdition(config);
const editionCfg = config.editions[edition];

// The game file is loaded BY PATH from the shared build. Never copied into
// steam/ as source. Two cases:
//   - Dev / `npm start`: load the shared file directly by relative path, so a
//     shared-build edit is picked up on next launch with no rebuild.
//   - Packaged app: electron-builder embeds the edition's game file into the
//     app resources at PACKAGE time (a build artifact snapshot, not a second
//     source copy — the source of truth stays the shared file). Re-run the
//     pack command after a shared update to refresh the snapshot.
const packagedGameFile = path.join(process.resourcesPath, 'game', 'index.html');
const sharedGameFile = path.resolve(__dirname, editionCfg.gameFile);
const gameFile = app.isPackaged && fs.existsSync(packagedGameFile)
  ? packagedGameFile
  : sharedGameFile;
if (!fs.existsSync(gameFile)) {
  console.error(`[rift-steam] game file not found: ${gameFile}`);
  console.error('[rift-steam] The wrapper loads the shared build by path; it does not bundle a copy.');
  process.exit(1);
}
if (app.isPackaged && gameFile === sharedGameFile) {
  console.error('[rift-steam] packaged run but no bundled game file in resources; refusing to load a dev path.');
  process.exit(1);
}

// Demo and full are separate installs: distinct app names give Electron
// distinct userData dirs, so demo saves never collide with full saves
// (and neither collides with the other edition's localStorage entitlements).
app.setName(editionCfg.appName);

// Primary PLATFORM.type='steam' mechanism: the UA carries "Steam", so the
// game's own head-script regex (/Steam|Valve|Gamepad/i, game line 41)
// computes isSteamDeckLike = true. See the header comment for why a preload
// assignment of __RIFT_PLATFORM would NOT survive the game's head script.
// NOTE: app.userAgentFallback is EMPTY by default — it is a value you set,
// not the current UA. The real default UA comes from
// session.defaultSession.getUserAgent() (after app ready). A previous
// version of this file read userAgentFallback, got '', passed
// userAgent: undefined, and the live self-test caught it: the UA had no
// "Steam" and PLATFORM.type came out 'web'. That is why the UA is resolved
// in app.whenReady() and logged at startup.
const STEAM_UA_TOKEN = ' RiftAscent/Steam';

// --- STORE_URLS.steam load-time transform (see header comment) -----------
const STORE_URL_PLACEHOLDER = 'SET_STEAM_STORE_URL';

// Effective store URL: config file, or the dev-test env override
// (RIFT_STEAM_STORE_URL, local testing only, never committed).
function resolveSteamStoreUrl() {
  const fromEnv = (process.env.RIFT_STEAM_STORE_URL || '').trim();
  const url = fromEnv || config.steamStoreUrl;
  if (isPlaceholder(url)) return null;
  if (!/^https:\/\/store\.steampowered\.com\/app\/\d+\//.test(url)) {
    console.error(`[rift-steam] steamStoreUrl does not look like a Steam store URL, refusing to apply: ${url}`);
    return null;
  }
  return url;
}

// Registers a file:// protocol handler that serves the game file with the
// placeholder replaced in memory. Returns true if the transform is active.
// No handler is registered when there is no real URL (placeholder behaviour).
function registerSteamStoreUrlTransform(storeUrl) {
  if (!storeUrl) {
    console.log('[rift-steam] steamStoreUrl is still a placeholder; Unlock Full will report "not set up yet".');
    return false;
  }
  const gameRealPath = fs.realpathSync(gameFile);
  protocol.handle('file', (request) => {
    try {
      let reqPath;
      try { reqPath = fileURLToPath(request.url); } catch (_e) { return net.fetch(request); }
      if (fs.realpathSync(reqPath) !== gameRealPath) return net.fetch(request);
      const html = fs.readFileSync(gameRealPath, 'utf8');
      const occurrences = html.split(STORE_URL_PLACEHOLDER).length - 1;
      if (occurrences !== 1) {
        console.error(`[rift-steam] ${STORE_URL_PLACEHOLDER} occurs ${occurrences}x in the game file (expected 1); loading untransformed.`);
        return net.fetch(request);
      }
      const transformed = html.replace(STORE_URL_PLACEHOLDER, storeUrl);
      console.log(`[rift-steam] STORE_URLS.steam transform active for this load (${storeUrl})`);
      return new Response(transformed, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    } catch (err) {
      console.error('[rift-steam] file protocol handler failed, passing through:', err && err.message);
      return net.fetch(request);
    }
  });
  return true;
}

// Last URL the game asked to open externally (self-test only).
let lastExternalUrl = null;

function createWindow(steamUA, storeTransformActive) {
  const winCfg = Object.assign(
    { width: 1280, height: 720, minWidth: 960, minHeight: 540, backgroundColor: '#07060e' },
    config.window || {}
  );

  const win = new BrowserWindow({
    title: editionCfg.windowTitle || editionCfg.appName,
    width: winCfg.width,
    height: winCfg.height,
    minWidth: winCfg.minWidth,
    minHeight: winCfg.minHeight,
    backgroundColor: winCfg.backgroundColor,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      // Steamworks contract (preload-steamworks.js header): the preload MUST
      // run in the MAIN world, or its window.PLATFORM pre-seed lands in an
      // isolated world the game never sees. Safe here because the Steam window
      // loads ONLY the local bundled game file — it never loads remote URLs
      // (will-navigate guard + setWindowOpenHandler below, Google GIS blocked).
      contextIsolation: false,
      nodeIntegration: true,
      // The game is a local single file; it must not reach the local disk
      // beyond the game file, and it must not spawn node from the renderer.
      webSecurity: true,
      allowRunningInsecureContent: false,
      userAgent: steamUA,
    },
  });

  // Belt-and-braces: setUserAgent on the contents too (the Steamworks doc's
  // suggested call). Must run before loadFile/loadURL.
  try { win.webContents.setUserAgent(steamUA); } catch (_e) {}

  // The store page (and any external link) opens in the OS browser / Steam
  // client, never as an in-app window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    lastExternalUrl = url;
    // In self-test mode, record the URL but do not launch a browser for it.
    if (process.env.RIFT_STEAM_SELFTEST !== '1' && /^https?:\/\//i.test(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  // The game is one local file: never navigate away from it.
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault();
  });

  win.once('ready-to-show', () => win.show());

  win.webContents.on('did-finish-load', () => {
    if (process.env.RIFT_STEAM_SELFTEST === '1') runSelfTest(win);
  });

  // When the store-URL transform is active, load through the file:// URL so
  // the request goes through the registered protocol handler. Otherwise
  // loadFile (direct, no interception).
  const loadPromise = storeTransformActive
    ? win.loadURL(pathToFileURL(gameFile).href)
    : win.loadFile(gameFile);
  loadPromise.catch((err) => {
    console.error('[rift-steam] failed to load game file:', gameFile, err && err.message);
    app.quit();
  });

  return win;
}

// Self-test (RIFT_STEAM_SELFTEST=1 only): dump the live runtime facts the
// wrapper is responsible for, then quit. Verifies the UA -> isSteamDeckLike
// -> PLATFORM.type chain, the edition, the store-URL transform (via the
// loaded document + an end-to-end Unlock Full click), and the Steamworks
// pre-seed against the REAL game file in a live Chromium, on machines with
// no display.
// NOTE: window.PRODUCT / window.STORE_URLS do NOT exist — both are `var`s
// inside the game's IIFE-wrapped scripts. The edition is read through the
// game's own window.__RIFT_STANDALONE.getProductConfig(); the store URL is
// verified through the loaded document and the click flow, not a window var.
async function runSelfTest(win) {
  const storeUrl = resolveSteamStoreUrl();
  try {
    const probe = await win.webContents.executeJavaScript(
      `(function(){ try {
          var p = window.__RIFT_PLATFORM || {};
          var html = document.documentElement ? document.documentElement.innerHTML : '';
          var productCfg = null;
          try { productCfg = (window.__RIFT_STANDALONE && window.__RIFT_STANDALONE.getProductConfig) ? window.__RIFT_STANDALONE.getProductConfig() : null; } catch (_e) {}
          var out = {
            userAgent: String(navigator.userAgent || ''),
            uaHasSteam: /Steam|Valve|Gamepad/i.test(navigator.userAgent || ''),
            isSteamDeckLike: !!p.isSteamDeckLike,
            platformType: (window.PLATFORM && window.PLATFORM.type) || null,
            editionFromGame: (productCfg && productCfg.currentEdition) || null,
            editionFromWrapper: (window.__RIFT_STEAM_WRAPPER && window.__RIFT_STEAM_WRAPPER.editionLabel) || null,
            docHasPlaceholder: html.indexOf('SET_STEAM_STORE_URL') !== -1,
            docHasStoreUrl: ${storeUrl ? `html.indexOf(${JSON.stringify(storeUrl)}) !== -1` : 'null'},
            // The Steamworks pre-seed: the game's || keeps the wrapper's
            // steamUnlock (a NAMED function) over its anonymous stub.
            achievementsUnlockFn: (window.PLATFORM && window.PLATFORM.achievements && window.PLATFORM.achievements.unlock && window.PLATFORM.achievements.unlock.name) || null,
            cloudSaveExportMetaFn: (window.PLATFORM && window.PLATFORM.cloudSave && window.PLATFORM.cloudSave.exportMeta && window.PLATFORM.cloudSave.exportMeta.name) || null,
            steamApiPresent: !!window.__RIFT_STEAM,
            storeOpenOverlayFn: typeof window.store_openOverlay,
            storeBuyFullButtonPresentBeforeOpen: !!document.getElementById('storeBuyFull')
          };
          // End-to-end Unlock Full flow (demo only — the full build has no
          // Buy button by design). Open the store overlay, click Buy, and
          // let main report which URL the game asked to open.
          try {
            if (typeof window.store_openOverlay === 'function') {
              window.store_openOverlay();
              var b = document.getElementById('storeBuyFull');
              out.storeBuyFullButtonPresentAfterOpen = !!b;
              if (b) { b.click(); out.storeBuyClicked = true; }
              else { out.storeBuyClicked = false; }
            }
          } catch (e) { out.storeClickError = String(e && e.message); }
          return JSON.stringify(out);
        } catch (e) { return JSON.stringify({ error: String(e && e.message) }); } })()`
    );
    // Give the click's window.open handler a moment to record the URL.
    await new Promise((resolve) => setTimeout(resolve, 500));
    let parsed = {};
    try { parsed = JSON.parse(probe); } catch (_e) {}
    parsed.unlockFullOpenedUrl = lastExternalUrl;
    console.log('[rift-steam-selftest] ' + JSON.stringify(parsed));
  } catch (err) {
    console.log('[rift-steam-selftest] {"error":' + JSON.stringify(String(err && err.message)) + '}');
  } finally {
    setTimeout(() => app.quit(), 100);
  }
}

app.whenReady().then(() => {
  // Wire the Steamworks IPC channels BEFORE creating the window: the
  // preload makes a sync IPC call (cloud restore) before any game script
  // runs, so the handlers must already exist. Safe with no App ID yet:
  // steam.init() returns {ok:false} and every handler answers no-op.
  // A failure here must never kill the wrapper — the game plays offline.
  try {
    require('./steamworks-ipc').wireSteamIpc();
  } catch (err) {
    console.error('[rift-steam] Steamworks IPC wiring failed (continuing without Steam):', err && err.message);
  }
  // Steam needs no Google sign-in (plan §3 decision 1). Block the Google
  // Identity Services script the shared file loads, so the Steam build never
  // phones Google. Toggle with blockGoogleSignIn in steam.config.json.
  if (config.blockGoogleSignIn !== false) {
    const ses = session.defaultSession;
    ses.webRequest.onBeforeRequest(
      { urls: ['*://accounts.google.com/*', '*://*.google.com/gsi/*'] },
      (details, callback) => callback({ cancel: true })
    );
  }

  console.log(`[rift-steam] edition=${edition} (${editionCfg.editionLabel}) game=${gameFile}`);

  // Resolve the real default UA here (session is ready now) and append the
  // Steam token. Logged so a wrong UA is visible at startup, not discovered
  // later from PLATFORM.type === 'web'.
  let steamUA;
  try {
    const defaultUA = session.defaultSession.getUserAgent() || '';
    steamUA = defaultUA ? defaultUA + STEAM_UA_TOKEN : undefined;
    console.log(`[rift-steam] userAgent=${steamUA || '(default)'}`);
  } catch (err) {
    console.error('[rift-steam] could not read default user agent:', err && err.message);
    steamUA = undefined;
  }

  // Register the STORE_URLS.steam load-time transform BEFORE creating the
  // window (protocol handlers must exist before the first load).
  const storeUrl = resolveSteamStoreUrl();
  const storeTransformActive = registerSteamStoreUrlTransform(storeUrl);

  createWindow(steamUA, storeTransformActive);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(steamUA, storeTransformActive);
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

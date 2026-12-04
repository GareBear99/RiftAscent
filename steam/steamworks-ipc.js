// Rift Ascent — Steamworks IPC wiring (Electron main process).
//
// The wrapper's main.js requires this file and calls wireSteamIpc().
// It connects the preload's IPC channels to steamworks.js (greenworks).
// If Steam is not initialized (no App ID, no Steam client), every handler
// answers with a safe no-op — the game keeps working offline.
//
// Channels (preload -> main):
//   'rift-steam:restore-save'    sendSync -> bundle JSON string | null
//   'rift-steam:achievement'     send({ internalId }) -> unlock on Steam
//   'rift-steam:leaderboard'     send({ board, score }) -> upload score
//   'rift-steam:upload-save'     send -> rebuild+upload is done by the
//                                preload sending 'upload-save-json'; this
//                                channel just logs (kept for compat)
//   'rift-steam:upload-save-json' send(bundleJson) -> write to Steam Cloud
//   'rift-steam:is-ready'        sendSync -> boolean
//   'rift-steam:get-board'       invoke(board) -> Promise<entries|null>

'use strict';

const { ipcMain } = require('electron');
const steam = require('./steamworks');

function log(...args) {
  try { console.log('[rift-steam-ipc]', ...args); } catch (_e) { /* ignore */ }
}

function wireSteamIpc() {
  // init() is safe to call even with no App ID: it logs and returns
  // { ok:false }, and every call below then no-ops.
  const initRes = steam.init();
  if (!initRes.ok) {
    log('Steamworks not live (' + initRes.reason + '). Game runs with Steam features disabled.');
  }

  ipcMain.on('rift-steam:is-ready', (event) => {
    try { event.returnValue = steam.isReady(); } catch (_e) { event.returnValue = false; }
  });

  ipcMain.on('rift-steam:restore-save', (event) => {
    try {
      const res = steam.downloadSave();
      event.returnValue = res.ok ? res.bundleJson : null;
    } catch (_e) {
      event.returnValue = null;
    }
  });

  ipcMain.on('rift-steam:achievement', (_event, internalId) => {
    try { steam.unlockSteamAchievement(internalId); } catch (_e) {}
  });

  ipcMain.on('rift-steam:leaderboard', (_event, payload) => {
    try {
      if (payload && payload.board && typeof payload.score === 'number') {
        steam.uploadScore(payload.board, payload.score);
      }
    } catch (_e) {}
  });

  ipcMain.on('rift-steam:upload-save', () => {
    // The preload sends the bundle itself on 'upload-save-json' right
    // after (exportMeta path). Nothing to do here without the bundle.
  });

  ipcMain.on('rift-steam:upload-save-json', (_event, bundleJson) => {
    try {
      if (typeof bundleJson === 'string' && bundleJson) steam.uploadSave(bundleJson);
    } catch (_e) {}
  });

  ipcMain.handle('rift-steam:get-board', async (_event, board) => {
    return new Promise((resolve) => {
      try {
        const res = steam.downloadTop(board, function (entries) { resolve(entries); });
        if (!res.ok) resolve(null);
      } catch (_e) {
        resolve(null);
      }
    });
  });

  log('Steam IPC wired. Ready:', steam.isReady());
}

module.exports = { wireSteamIpc };

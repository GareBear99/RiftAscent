// Bridge.js — Rift Ascent iOS wrapper (injected at document start, main world)
//
// This file is injected by ViewController via WKUserScript (atDocumentStart)
// BEFORE the game loads. It is wrapper-owned: the shared game files are NOT
// modified. It does three things:
//
//   1. PLATFORM FLAGS — sets window.__RIFT_PLATFORM with isIOS=true BEFORE the
//      game script runs. NOTE: the game re-assigns __RIFT_PLATFORM from the
//      user agent at its own line ~42, so the wrapper ALSO forces "iPhone" into
//      the WKWebView user agent AND re-asserts the flags after load
//      (ViewController.webViewDidFinish). All three layers must agree; see
//      README.md "How the platform flag survives the game's own sniffing".
//
//   2. THE NATIVE STORE BRIDGE — defines window.__RIFT_STORE, the exact object
//      the game already expects (itch/rift-ascent-free.html lines 22720-22747):
//        window.__RIFT_STORE.purchase(productId)
//      The game calls it via PLATFORM.purchase(productId). This implementation
//      forwards the request to native code through the "riftStore" message
//      handler; native runs StoreKit 2 and reports back by calling
//        window.__riftStorePurchaseResult({ ok, productId })
//      which the GAME defines (lines 22731-22747). This file must NEVER define
//      __riftStorePurchaseResult itself — the game's definition owns the
//      edition flip (currentEdition = 'full' + localStorage persist +
//      store re-render). Native only CALLS it.
//
//   3. iOS-ONLY UI ADAPTATION (guest-only + no-ads v1), applied after the DOM
//      is parsed. These hide/wire things the shared game file must keep for
//      other platforms:
//        - Hides the "Sign in with Google" button (#googleSignInBtn). iOS v1 is
//          guest-only (Apple Guideline 4.8: offering Google sign-in would
//          require Sign in with Apple). The wrapper also blocks the Google GIS
//          script via a content rule list, so no Google code runs at all.
//        - Hides the "Remove Ads" row in the store. v1 has no ads (the death
//          ad is a stub) and no Remove Ads IAP, so the row must not be sold.
//          The store re-renders #storeItems on every open, so the row is
//          hidden via a wrapper around store_renderItems + a MutationObserver.
//        - Injects a "Restore Purchases" button into the store overlay, next
//          to Close. It calls window.__RIFT_STORE.restore(), which forwards to
//          native StoreKit restore (App Store Guideline 3.1.2).
//
// No purchase is ever granted from this file. Granting happens only in native
// code, only from a StoreKit-verified transaction, reported through the game's
// own __riftStorePurchaseResult.

(function () {
  'use strict';

  // ---- 1. Platform flags (before the game loads) ----
  window.__RIFT_PLATFORM = {
    isIOS: true,
    isAndroid: false,
    isSteamDeckLike: false,
    standalone: true,
    touch: true
  };
  // Marker so the game / debugging can tell this is the iOS wrapper.
  window.__RIFT_IOS_WRAPPER = true;

  // ---- 2. Native store bridge (exact contract the game defines) ----
  function postToNative(message) {
    try {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.riftStore) {
        window.webkit.messageHandlers.riftStore.postMessage(message);
        return true;
      }
    } catch (e) { /* native handler not installed; fall through */ }
    return false;
  }

  window.__RIFT_STORE = {
    // Called by the game as PLATFORM.purchase(productId), productId is the
    // bare game id: "unlock_full" (v1) or "remove_ads" (not offered in v1).
    // Async: returns immediately; the result arrives later via
    // __riftStorePurchaseResult. The return value is informational only —
    // the game does not branch on it.
    purchase: function (productId) {
      var ok = postToNative({ action: 'purchase', productId: String(productId || '') });
      return { ok: ok, pending: ok, reason: ok ? undefined : 'store_not_wired' };
    },
    // Called by the injected Restore Purchases button (and available to the
    // game). Forwards to native StoreKit restore.
    restore: function () {
      var ok = postToNative({ action: 'restore' });
      return { ok: ok, pending: ok, reason: ok ? undefined : 'store_not_wired' };
    }
  };

  // ---- 3. iOS-only UI adaptation (after DOM parse) ----
  function hideGoogleSignIn() {
    try {
      var btn = document.getElementById('googleSignInBtn');
      if (btn) { btn.style.display = 'none'; }
    } catch (e) {}
  }

  function hideRemoveAdsRow() {
    try {
      var buy = document.getElementById('storeBuyRemoveAds');
      if (buy && buy.closest) {
        var card = buy.closest('div');
        if (card) { card.style.display = 'none'; }
      }
    } catch (e) {}
  }

  function injectRestoreButton() {
    try {
      if (document.getElementById('riftRestoreBtn')) { return; } // already injected
      var closeBtn = document.getElementById('storeCloseBtn');
      if (!closeBtn) { return; }
      var btn = document.createElement('button');
      btn.id = 'riftRestoreBtn';
      btn.className = 'ghost';
      btn.type = 'button';
      btn.textContent = 'Restore Purchases';
      btn.style.cursor = 'pointer';
      btn.addEventListener('click', function () {
        try { window.__RIFT_STORE.restore(); } catch (e) {}
      });
      closeBtn.parentNode.insertBefore(btn, closeBtn);
    } catch (e) {}
  }

  function adaptUI() {
    hideGoogleSignIn();
    hideRemoveAdsRow();
    injectRestoreButton();
    // The store re-renders #storeItems whenever it opens, which recreates
    // the Remove Ads button. Wrap the game's renderer so the row is hidden
    // after every render. (The game defines store_renderItems as a global.)
    try {
      if (typeof window.store_renderItems === 'function' && !window.store_renderItems.__riftWrapped) {
        var original = window.store_renderItems;
        var wrapped = function () {
          var r = original.apply(this, arguments);
          hideRemoveAdsRow();
          return r;
        };
        wrapped.__riftWrapped = true;
        window.store_renderItems = wrapped;
      }
    } catch (e) {}
  }

  function onReady() {
    adaptUI();
    // Re-apply after any DOM change (store re-renders, menu rebuilds).
    try {
      var observer = new MutationObserver(function () {
        hideGoogleSignIn();
        hideRemoveAdsRow();
        injectRestoreButton();
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady);
  } else {
    onReady();
  }
})();

// ViewController.swift — Rift Ascent iOS wrapper
//
// A minimal native shell: one full-screen WKWebView loading the bundled
// single-file game (rift-ascent-free.html, the FREE build,
// currentEdition='infinite_heat'). The game runs fully offline.
//
// Responsibilities:
//   1. PLATFORM — set window.__RIFT_PLATFORM (isIOS=true) BEFORE the game
//      loads, so the game derives PLATFORM.type='mobile' (game line ~22619).
//      Three layers (see README.md for the full reasoning):
//        a. Bridge.js injected at document start sets __RIFT_PLATFORM.
//        b. The WKWebView user agent is forced to contain "iPhone", because
//           the game re-derives the flags from the UA at its own line ~42.
//        c. After load, JS re-asserts isIOS=true and PLATFORM.type='mobile'
//           for any late readers (store routing reads PLATFORM.type at
//           click time, so the post-load assertion is effective).
//      The shared game files are NEVER edited — the platform is set from the
//      wrapper only. The Steam wrapper sets its own flags the same way.
//   2. STORE BRIDGE — receives purchase/restore requests from Bridge.js
//      (window.__RIFT_STORE) via the "riftStore" message handler, runs them
//      through StoreManager (StoreKit 2), and reports the result back into
//      the game by calling the game's own
//      window.__riftStorePurchaseResult({ ok, productId }).
//   3. RESTORE — on every launch, replays StoreKit entitlements into the game
//      (auto-restore), and exposes Restore Purchases through the button the
//      bridge injects into the in-game store overlay.
//   4. GUEST-ONLY — the wrapper blocks the Google GIS script (content rule
//      list) and Bridge.js hides the Google sign-in button, so no third-party
//      login is offered and Apple Guideline 4.8 does not apply.
//   5. EXTERNAL LINKS — http(s) links (e.g. the itch page) open in Safari,
//      never inside the game view.

import UIKit
import WebKit

// Weak proxy so the WKUserContentController does not retain the view controller
// (the controller owns the web view, which owns the content controller).
private final class ScriptMessageProxy: NSObject, WKScriptMessageHandler {
    weak var target: ViewController?

    init(target: ViewController) {
        self.target = target
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.handleStoreMessage(message)
    }
}

@MainActor
final class ViewController: UIViewController {

    // MARK: - State

    private var webView: WKWebView!
    private var storeManager: StoreManager!
    private var messageProxy: ScriptMessageProxy!
    private var gameDidLoad = false

    /// Content-rule JSON blocking Google Identity Services. The game loads
    /// https://accounts.google.com/gsi/client (game line ~1009); iOS v1 is
    /// guest-only, so the script must never run. If rule compilation fails,
    /// loading continues — the Google button is still hidden by Bridge.js and
    /// the game has a guest fallback when GIS is absent.
    private static let googleBlockRules = """
        [{"trigger":{"url-filter":"^https://accounts\\\\.google\\\\.com/.*"},"action":{"type":"block"}}]
        """

    // MARK: - Lifecycle

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        storeManager = StoreManager()
        Task {
            await setupWebView()
            await loadGame()
            // Entitlement replay happens in webViewDidFinishLoading, once the
            // game (and its __riftStorePurchaseResult callback) exists. Do not
            // replay here: the callback does not exist yet and the call would
            // be a no-op.
        }
    }

    deinit {
        webView?.configuration.userContentController.removeScriptMessageHandler(forName: "riftStore")
    }

    // MARK: - Web view setup

    private func setupWebView() async {
        let contentController = WKUserContentController()

        // Bridge.js at document start: platform flags + window.__RIFT_STORE.
        if let bridgeURL = Bundle.main.url(forResource: "Bridge", withExtension: "js"),
           let bridgeSource = try? String(contentsOf: bridgeURL, encoding: .utf8) {
            let bridgeScript = WKUserScript(source: bridgeSource,
                                            injectionTime: .atDocumentStart,
                                            forMainFrameOnly: true)
            contentController.addUserScript(bridgeScript)
        } else {
            NSLog("[RiftWrapper] Bridge.js missing from bundle — the store bridge will not exist.")
        }

        // Block Google GIS (guest-only). Compile is async; wait for it so the
        // rules are in place before the game loads.
        if let ruleList = await compileGoogleBlockList(into: contentController) {
            contentController.add(ruleList)
        }

        messageProxy = ScriptMessageProxy(target: self)
        contentController.add(messageProxy, name: "riftStore")

        let configuration = WKWebViewConfiguration()
        configuration.userContentController = contentController
        configuration.preferences.javaScriptEnabled = true
        configuration.allowsInlineMediaPlayback = true
        configuration.applicationNameForUserAgent = "RiftAscent-iOS"

        webView = WKWebView(frame: view.bounds, configuration: configuration)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.backgroundColor = .black
        webView.isOpaque = true
        // The game lays itself out inside the safe area with
        // env(safe-area-inset-*) and 100dvh; do not let UIKit inset it too.
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.navigationDelegate = self
        webView.uiDelegate = self

        // Force "iPhone" into the user agent (see header note 1b): the game
        // re-derives __RIFT_PLATFORM from the UA, and iPadOS may otherwise
        // report a desktop UA. The default WKWebView UA on iPhone already
        // contains iPhone; this only repairs it when it does not.
        webView.customUserAgent = userAgentContainingIPhone()

        view.addSubview(webView)
    }

    private func compileGoogleBlockList(into controller: WKUserContentController) async -> WKContentRuleList? {
        await withCheckedContinuation { continuation in
            WKContentRuleListStore.default().compileContentRuleList(
                forIdentifier: "RiftAscentBlockGoogle",
                encodedContentRuleList: Self.googleBlockRules
            ) { ruleList, error in
                if let error = error {
                    NSLog("[RiftWrapper] Content-rule compile failed (Google GIS NOT blocked): \(error.localizedDescription)")
                    continuation.resume(returning: nil)
                } else {
                    continuation.resume(returning: ruleList)
                }
            }
        }
    }

    /// The WKWebView default UA, with " iPhone" appended when it does not
    /// already mention iPhone or iPad.
    private func userAgentContainingIPhone() -> String {
        let fallback = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1"
        let probe = WKWebView(frame: .zero)
        let defaultUA = (probe.value(forKey: "userAgent") as? String) ?? fallback
        if defaultUA.range(of: "iPhone", options: .caseInsensitive) != nil
            || defaultUA.range(of: "iPad", options: .caseInsensitive) != nil {
            return defaultUA
        }
        return defaultUA + " iPhone"
    }

    // MARK: - Loading the game

    private func loadGame() async {
        guard let gameURL = Bundle.main.url(forResource: "rift-ascent-free", withExtension: "html") else {
            presentLoadError(message: "The bundled game file (rift-ascent-free.html) is missing from the app.")
            return
        }
        // Single-file game, runs offline. Read access is scoped to the bundle
        // so the file URL loads; no network is needed.
        webView.loadFileURL(gameURL, allowingReadAccessTo: gameURL.deletingLastPathComponent())
    }

    // MARK: - Platform assertion + entitlement replay (after load)

    /// Runs after the page finishes loading. Re-asserts the platform flags
    /// (the game's own UA sniff runs first; this corrects any late reader)
    /// and then replays StoreKit entitlements into the game.
    private func webViewDidFinishLoading() async {
        gameDidLoad = true
        let assertion = """
            (function(){ try {
              window.__RIFT_PLATFORM = window.__RIFT_PLATFORM || {};
              window.__RIFT_PLATFORM.isIOS = true;
              window.__RIFT_PLATFORM.isAndroid = false;
              window.__RIFT_PLATFORM.isSteamDeckLike = false;
              window.__RIFT_PLATFORM.touch = true;
              if (window.PLATFORM) { window.PLATFORM.type = 'mobile'; }
              return 'platform=' + String((window.PLATFORM && window.PLATFORM.type) || 'unknown')
                   + ' isIOS=' + String(window.__RIFT_PLATFORM.isIOS)
                   + ' edition=' + String((window.__RIFT_PRODUCT && window.__RIFT_PRODUCT.currentEdition) || 'unknown');
            } catch(e){ return 'error:' + e; } })();
            """
        let result = await evaluateJavaScriptString(assertion)
        NSLog("[RiftWrapper] Platform assertion after load: \(result ?? "nil")")
        await restoreEntitlementsIntoGame()
    }

    /// Auto-restore on launch: the App Store receipt is the source of truth.
    /// A fresh install (or a new device) that owns Unlock Full gets the
    /// edition flipped to 'full' here, before the player has to ask.
    private func restoreEntitlementsIntoGame() async {
        await storeManager.loadProducts()
        let owns = await storeManager.refreshEntitlements()
        if owns {
            reportPurchaseResult(ok: true, gameProductID: StoreManager.unlockFullGameID)
        }
        // If the player owns nothing, do nothing: a fresh install without a
        // purchase stays 'infinite_heat' (the bundled file's default).
    }

    // MARK: - Store messages from the game (window.__RIFT_STORE)

    func handleStoreMessage(_ message: WKScriptMessage) {
        guard message.name == "riftStore",
              let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }
        switch action {
        case "purchase":
            let productID = sanitizedProductID(body["productId"] as? String)
            Task { await handlePurchase(gameProductID: productID) }
        case "restore":
            Task { await handleRestore() }
        default:
            break
        }
    }

    private func handlePurchase(gameProductID: String) async {
        let outcome = await storeManager.purchase(gameProductID: gameProductID)
        switch outcome {
        case .purchased:
            // The game's own __riftStorePurchaseResult flips the edition to
            // 'full' and persists it. This is the ONLY grant path.
            reportPurchaseResult(ok: true, gameProductID: gameProductID)
        case .cancelled:
            reportPurchaseResult(ok: false, gameProductID: gameProductID)
            notifyInGame("Purchase cancelled — the Full Game is still locked.")
        case .pending:
            reportPurchaseResult(ok: false, gameProductID: gameProductID)
            notifyInGame("Purchase pending approval — it will unlock once approved.")
        case .notOffered:
            // v1: "remove_ads" has no IAP (no ads exist to remove). Never grant.
            reportPurchaseResult(ok: false, gameProductID: gameProductID)
            notifyInGame("Remove Ads is not available in this version — the game currently has no ads.")
        case .failed(let error):
            reportPurchaseResult(ok: false, gameProductID: gameProductID)
            if let error = error {
                NSLog("[RiftStore] Purchase failed: \(error.localizedDescription)")
            }
            notifyInGame("Purchase failed. Nothing was charged — please try again.")
        }
    }

    private func handleRestore() async {
        let outcome = await storeManager.restorePurchases()
        switch outcome {
        case .restored(let productIds):
            for productID in productIds {
                reportPurchaseResult(ok: true, gameProductID: productID)
            }
            notifyInGame("Purchases restored — welcome back to the Full Game.")
        case .nothingToRestore:
            notifyInGame("No purchases found to restore for this Apple ID.")
        case .failed(let error):
            if let error = error {
                NSLog("[RiftStore] Restore failed: \(error.localizedDescription)")
            }
            notifyInGame("Restore failed — check your connection and try again.")
        }
    }

    // MARK: - Reporting results into the game

    /// Calls the game's own __riftStorePurchaseResult. The game owns the
    /// edition flip; this only delivers the verdict. Guarded: if the game
    /// has not defined the callback yet, the call is a no-op, never a crash.
    private func reportPurchaseResult(ok: Bool, gameProductID: String) {
        let safeID = sanitizedProductID(gameProductID)
        let script = """
            (function(){ try {
              if (typeof window.__riftStorePurchaseResult === 'function') {
                return window.__riftStorePurchaseResult({ ok: \(ok ? "true" : "false"), productId: \(jsStringLiteral(safeID)) });
              }
              return 'no-callback';
            } catch(e){ return 'error:' + e; } })();
            """
        Task {
            let result = await evaluateJavaScriptString(script)
            NSLog("[RiftWrapper] __riftStorePurchaseResult ok=\(ok) product=\(safeID) -> \(result ?? "nil")")
        }
    }

    /// Shows a toast inside the game (uses the game's own notification path).
    private func notifyInGame(_ text: String) {
        let script = """
            (function(){ try {
              if (window.PLATFORM && window.PLATFORM.notifications && typeof window.PLATFORM.notifications.push === 'function') {
                return window.PLATFORM.notifications.push({ kind: 'system', text: \(jsStringLiteral(text)), ms: 3200 });
              }
              return 'no-notify';
            } catch(e){ return 'error:' + e; } })();
            """
        Task { _ = await evaluateJavaScriptString(script) }
    }

    // MARK: - Helpers

    /// Evaluates JS and returns a short string description of the result.
    private func evaluateJavaScriptString(_ script: String) async -> String? {
        do {
            let value = try await webView.evaluateJavaScript(script)
            if let string = value as? String { return string }
            if let number = value as? NSNumber { return number.stringValue }
            if let bool = value as? Bool { return bool ? "true" : "false" }
            return "value"
        } catch {
            NSLog("[RiftWrapper] JS evaluation failed: \(error.localizedDescription)")
            return "js-error"
        }
    }

    /// A JSON string literal for safe interpolation into evaluated JS.
    /// (Product ids come from the game, so they are sanitized first; message
    /// text goes through JSON encoding so quotes/newlines cannot break out.)
    private func jsStringLiteral(_ value: String) -> String {
        if let data = try? JSONSerialization.data(withJSONObject: [value], options: []),
           let encoded = String(data: data, encoding: .utf8) {
            // data is ["..."]; strip the brackets to leave the string literal.
            return String(encoded.dropFirst().dropLast())
        }
        return "\"\""
    }

    /// Allow-list + sanitize a game-side product id before it is used or
    /// interpolated. Unknown ids pass through sanitized (letters, digits,
    /// underscore, max 64 chars) so the game can reject them safely.
    private func sanitizedProductID(_ raw: String?) -> String {
        let cleaned = (raw ?? "").unicodeScalars.filter {
            CharacterSet.alphanumerics.contains($0) || $0 == "_"
        }
        return String(String.UnicodeScalarView(cleaned).prefix(64))
    }

    private func presentLoadError(message: String) {
        let alert = UIAlertController(title: "Rift Ascent",
                                      message: message,
                                      preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Retry", style: .default) { [weak self] _ in
            Task { await self?.loadGame() }
        })
        present(alert, animated: true)
    }
}

// MARK: - WKNavigationDelegate

extension ViewController: WKNavigationDelegate {

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Task { await webViewDidFinishLoading() }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        NSLog("[RiftWrapper] Game failed to load: \(error.localizedDescription)")
        if !gameDidLoad {
            presentLoadError(message: "The game failed to load. Check the app install and try again.")
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        // The web content process crashed (rare, e.g. jetsam). Reload the
        // bundled game; the save is in localStorage and survives a reload.
        NSLog("[RiftWrapper] Web content process terminated — reloading the game.")
        Task { await loadGame() }
    }

    func webView(_ webView: WKWebView,
                 decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.cancel)
            return
        }
        // The bundled game is a file:// URL. Everything else that is a real
        // link tap (e.g. the itch page) opens in Safari, never in the game.
        if url.isFileURL || url.scheme == "about" || url.scheme == "blob" || url.scheme == "data" {
            decisionHandler(.allow)
            return
        }
        if navigationAction.navigationType == .linkActivated,
           let scheme = url.scheme, scheme == "http" || scheme == "https" {
            UIApplication.shared.open(url, options: [:])
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }
}

// MARK: - WKUIDelegate

extension ViewController: WKUIDelegate {

    // window.open() (used by the game's __storeOpenUrl) opens externally.
    func webView(_ webView: WKWebView,
                 createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction,
                 windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url,
           let scheme = url.scheme, scheme == "http" || scheme == "https" {
            UIApplication.shared.open(url, options: [:])
        }
        return nil
    }
}

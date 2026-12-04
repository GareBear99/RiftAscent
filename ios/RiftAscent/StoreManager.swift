// StoreManager.swift — Rift Ascent iOS wrapper
//
// StoreKit 2 store for the single v1 IAP: Unlock Full ($1.99 USD).
//
// Contract with the game (verified in itch/rift-ascent-free.html, lines 22720-22747):
//   * The game calls window.__RIFT_STORE.purchase(productId) via PLATFORM.purchase().
//   * The wrapper performs the StoreKit purchase and then calls
//     window.__riftStorePurchaseResult({ ok: true, productId: "unlock_full" }).
//   * That JS callback flips PRODUCT.currentEdition to "full", persists the
//     entitlement in localStorage (rift_ascent_v34_prod:store), and re-renders
//     the store. On ok:false it flips NOTHING.
//   * The game-side product ids are the bare strings "unlock_full" / "remove_ads".
//     The App Store Connect product id is different (see unlockFullProductID);
//     this file maps between the two. The mapping lives ONLY here, never in the
//     shared game files (which stay platform-neutral).
//
// v1 scope (Gary-approved model): ONE product, Unlock Full. There is NO Remove Ads
// IAP in v1 because the death ad is a stub (showDeathAd returns false) and AdMob
// is not wired — Remove Ads would have nothing to remove. If the game ever asks
// for "remove_ads", this manager answers .notOffered and the bridge reports
// { ok:false, productId:"remove_ads", reason:"not_offered" } to the game. It is
// NEVER granted.
//
// Source of truth: the App Store receipt (StoreKit transaction), NOT localStorage.
// localStorage is only the game's in-install cache. On every launch this manager
// re-reads Transaction.currentEntitlements and replays any owned Unlock Full into
// the game, so a reinstall / new device regains Full via Restore Purchases
// (App Store Guideline 3.1.2) or automatically on launch.
//
// Requires iOS 16.0+. StoreKit 2 only — no StoreKit 1, no receipt validation
// code of our own (StoreKit 2's .verified / .unverified does that for us).
// NEVER grant an entitlement from an .unverified transaction.

import Foundation
import StoreKit

/// Outcome of a purchase attempt, mapped to the game's bridge result.
enum PurchaseOutcome {
    /// StoreKit verified the transaction. Grant the product.
    case purchased
    /// The user cancelled the purchase sheet. Grant nothing.
    case cancelled
    /// The purchase is pending (e.g. Ask to Buy / parental approval). Grant nothing.
    case pending
    /// The product is not offered in this build (v1: "remove_ads").
    case notOffered
    /// StoreKit failed, or the transaction could not be verified. Grant nothing.
    case failed(Error?)
}

/// Outcome of a restore attempt.
enum RestoreOutcome {
    /// At least one owned product was found and replayed into the game.
    case restored(productIds: [String])
    /// StoreKit reports no owned products for this Apple ID.
    case nothingToRestore
    /// The sync / entitlement read failed.
    case failed(Error?)
}

@MainActor
final class StoreManager: ObservableObject {

    // MARK: - Product ids

    /// App Store Connect product id for Unlock Full. Create this exact id in
    /// App Store Connect (non-consumable, $1.99 USD tier). NOT created by this
    /// code — see APP-STORE-CONNECT-VALUES.md.
    static let unlockFullProductID = "com.garebearproductionz.riftascent.unlock_full"

    /// Game-side product id the JS bridge uses (see the contract above).
    static let unlockFullGameID = "unlock_full"

    /// Game-side id for Remove Ads. Deliberately has NO StoreKit counterpart
    /// in v1 — see the file header.
    static let removeAdsGameID = "remove_ads"

    // MARK: - Published state

    /// True when StoreKit currently entitles this Apple ID to Unlock Full.
    @Published private(set) var ownsUnlockFull = false

    /// The Unlock Full StoreKit product, when the store has returned it.
    @Published private(set) var unlockFullProduct: Product?

    // MARK: - Internals

    private var updateListener: Task<Void, Never>?

    init() {
        // Listen for transactions that arrive outside this app's own purchase
        // flow (e.g. a purchase completed in Settings, Family Sharing, or a
        // transaction that was left unfinished). Any verified Unlock Full
        // transaction is finished here and reported to whoever is observing.
        updateListener = Task { [weak self] in
            await self?.listenForTransactionUpdates()
        }
    }

    deinit {
        updateListener?.cancel()
    }

    // MARK: - Product loading

    /// Fetches the Unlock Full product from the App Store. Call once at launch
    /// (before the user can reach the store) and again if a purchase is
    /// attempted with no product cached.
    func loadProducts() async {
        do {
            let products = try await Product.products(for: [Self.unlockFullProductID])
            unlockFullProduct = products.first(where: { $0.id == Self.unlockFullProductID })
            if unlockFullProduct == nil {
                NSLog("[RiftStore] Unlock Full product not returned by the App Store. Check the product id in App Store Connect.")
            }
        } catch {
            NSLog("[RiftStore] Product fetch failed: \(error.localizedDescription)")
        }
    }

    // MARK: - Purchase

    /// Runs the StoreKit 2 purchase for a game-side product id.
    /// Only "unlock_full" can succeed. Anything else returns .notOffered.
    func purchase(gameProductID: String) async -> PurchaseOutcome {
        guard gameProductID == Self.unlockFullGameID else {
            // v1: "remove_ads" (and any unknown id) is not offered.
            return .notOffered
        }
        if unlockFullProduct == nil {
            await loadProducts()
        }
        guard let product = unlockFullProduct else {
            return .failed(nil)
        }
        do {
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                switch verification {
                case .verified(let transaction):
                    // Verified by the App Store. This is the ONLY path that
                    // grants the entitlement. Finish it so StoreKit stops
                    // re-delivering it.
                    ownsUnlockFull = true
                    await transaction.finish()
                    return .purchased
                case .unverified(_, let error):
                    // Failed App Store verification (e.g. jailbroken device /
                    // tampered receipt). NEVER grant. Log and report failure.
                    NSLog("[RiftStore] Unverified transaction for unlock_full: \(error.localizedDescription)")
                    return .failed(error)
                }
            case .pending:
                return .pending
            case .userCancelled:
                return .cancelled
            @unknown default:
                return .failed(nil)
            }
        } catch {
            return .failed(error)
        }
    }

    // MARK: - Entitlements + Restore Purchases

    /// Re-reads the current StoreKit entitlements and updates ownsUnlockFull.
    /// Returns true when the Apple ID currently owns Unlock Full.
    /// Call on every launch: the App Store receipt is the source of truth and
    /// localStorage (the game's cache) is not.
    @discardableResult
    func refreshEntitlements() async -> Bool {
        var owns = false
        for await result in Transaction.currentEntitlements {
            switch result {
            case .verified(let transaction):
                if transaction.productID == Self.unlockFullProductID {
                    owns = true
                }
            case .unverified(_, let error):
                NSLog("[RiftStore] Unverified entitlement ignored: \(error.localizedDescription)")
            }
        }
        ownsUnlockFull = owns
        return owns
    }

    /// Restore Purchases (App Store Guideline 3.1.2 — REQUIRED on iOS).
    ///
    /// Calls AppStore.sync() so the device re-syncs with the App Store, then
    /// replays every currently-owned product. The caller (ViewController)
    /// reports each owned game product id to the game via
    /// window.__riftStorePurchaseResult({ ok:true, productId }) so the edition
    /// flips to "full" exactly as a fresh purchase would.
    func restorePurchases() async -> RestoreOutcome {
        do {
            try await AppStore.sync()
        } catch {
            NSLog("[RiftStore] AppStore.sync failed: \(error.localizedDescription)")
            return .failed(error)
        }
        var restored: [String] = []
        for await result in Transaction.currentEntitlements {
            switch result {
            case .verified(let transaction):
                if transaction.productID == Self.unlockFullProductID {
                    restored.append(Self.unlockFullGameID)
                }
            case .unverified(_, let error):
                NSLog("[RiftStore] Unverified entitlement ignored during restore: \(error.localizedDescription)")
            }
        }
        if restored.isEmpty {
            return .nothingToRestore
        }
        ownsUnlockFull = true
        return .restored(productIds: restored)
    }

    // MARK: - Background transaction listener

    private func listenForTransactionUpdates() async {
        for await result in Transaction.updates {
            switch result {
            case .verified(let transaction):
                if transaction.productID == Self.unlockFullProductID {
                    ownsUnlockFull = true
                    // The purchase finished elsewhere (e.g. Ask to Buy
                    // approved later). Finish it and let the next entitlement
                    // refresh replay it into the game.
                    await transaction.finish()
                } else {
                    // Unknown product: finish so it is not re-delivered.
                    await transaction.finish()
                }
            case .unverified(_, _):
                // Never grant, never finish an unverified transaction here;
                // StoreKit will re-deliver it.
                continue
            }
        }
    }
}

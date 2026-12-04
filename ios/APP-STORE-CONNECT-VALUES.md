# Rift Ascent — App Store Connect values to use (NOT created)

**Status: proposed values only.** Nothing on this page has been created — no
Apple Developer account, no App Store Connect app, no bundle ID, no IAP
product. These are the values to enter when Gary (or his Mac-side agent, with
his signed-in account) does the setup. Do not create them from this VM.

## App record

| Field | Value to use | Notes |
|---|---|---|
| App name | `GENERATOR: RIFT ASCENT` | 24 characters — fits Apple's 30-character limit. Matches `CFBundleDisplayName` in `Info.plist`. Confirm with Gary. |
| Bundle ID | `com.garebearproductionz.riftascent` | Proposed in the iOS plan; matches `PRODUCT_BUNDLE_IDENTIFIER` in the Xcode project. **Confirm with Gary** — a bundle ID cannot be changed after the app record exists. |
| SKU | `rift-ascent-ios` | Free-form internal identifier; any unique value works. |
| Primary language | English | |
| Category | Games | Subcategory: Action (suggested — Gary confirms). |
| Age rating | 12+ expected (Teen-equivalent) | Top-down shooter, killing, no gore shown in the menu. Gary confirms the rating questionnaire result before submission. |
| Price (the app itself) | Free | One free app + IAP; there is no paid app. |

## In-app purchase (ONE product in v1)

| Field | Value to use | Notes |
|---|---|---|
| Product ID | `com.garebearproductionz.riftascent.unlock_full` | Must match `StoreManager.unlockFullProductID` exactly. Non-consumable. |
| Reference name | Unlock Full | Internal name in App Store Connect. |
| Display name | Unlock Full Game | What the player sees (the game already renders "Unlock Full Game — $1.99"). |
| Price | **$1.99 USD** (App Store Tier 2) | Matches the itch full price ($1.99 USD). The CAD amount is set by **Apple's tier table** at setup — do NOT set a CAD price by hand; confirm the tier-table CAD amount in App Store Connect when creating the product. |
| Type | Non-consumable | Bought once, kept forever, restorable. |
| Review screenshot / notes | — | A sandbox purchase + restore must be demonstrated in TestFlight before submission; keep the review notes short: "Tap Store → Buy Unlock Full → purchase with sandbox tester; reinstall → Store → Restore Purchases → Full is restored." |

### NOT created in v1

| Product | Why not |
|---|---|
| Remove Ads ($0.99) | The death ad is a stub (`showDeathAd` returns `false`); AdMob is not wired. Remove Ads would have nothing to remove. Do NOT create this product until/unless AdMob is wired and ads actually exist. The wrapper hides the Remove Ads row and refuses the purchase. |

## Money / agreements (Gary completes)

- Apple Developer Program: **$99/year**. Gary enrolls and pays (his identity, Apple Account with 2FA).
- Paid Applications agreement + tax + banking in App Store Connect: Gary completes (his tax/bank details). Required before any IAP can be sold.
- App Store Small Business Program: free to enroll once in the Developer Program; 15% commission instead of 30% (proceeds up to $1M/year). Gary enrolls.
- Net per Unlock Full sale at $1.99: ~$1.69 at 15%, ~$1.39 at 30% (before taxes; Apple handles VAT/sales tax). Arithmetic only.

## Still needed before submission (not in this wrapper)

- Privacy policy URL + privacy manifest (the game makes no network requests
  in the iOS build — Google GIS is blocked; the policy must state what is
  collected: nothing, in the guest/local case).
- App Store screenshots (6.5" iPhone and 5.5" iPhone sizes, plus iPad if iPad
  is supported) captured from a real run of the game. **None exist today.**
- App preview video (optional).
- Sandbox tester account(s) for the purchase/restore TestFlight pass.
- The §0.5 discrepancy is resolved (store copy fixed — the game-changes agent
  already fixed the copy to "Local leaderboards and local co-op are included
  in both editions", matching the code). Do not write the App Store
  description with the old copy.

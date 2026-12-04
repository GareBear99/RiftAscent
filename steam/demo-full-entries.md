# Rift Ascent — Steam Demo + Full Game Store Entries (PREP)

**Status:** PREP ONLY — no Steamworks account exists, no apps created, no
App IDs, no store URLs. Do not invent an App ID or a store URL.
**Date:** 2026-12-03

## Model: two linked Steam apps (per `rift-ascent-steam-plan-2026-12-03.md` §1.1)

| | **Demo (free)** | **Full game ($1.99 USD)** |
|---|---|---|
| Steam app | Free demo app, own App ID, linked to the full game | Paid app, own App ID |
| Price | Free (Steam demos are always free) | **$1.99 USD** (matches itch $1.99 USD). CAD price = Steam's suggested regional pricing, confirmed in Steamworks at setup. Do NOT state a CAD amount. |
| Build | Electron wrapper around the free edition (`currentEdition='infinite_heat'`) | Electron wrapper around the full edition (`currentEdition='full'`) |
| `STORE_URLS.steam` | Must be filled with the full game's real Steam store URL (currently the placeholder `'SET_STEAM_STORE_URL'`) so Unlock Full opens the right page | Fill for consistency (harmless there) |
| Cheat bypass | `RIFT_CHEAT_DEV_BYPASS` defaults to `false` in BOTH shipped files — **flipped 2026-12-03 for the iOS release builds, verified by grep** (`rift-ascent-full.html:14707`, `index.html:14707`; comment: "RELEASE LOCK (flipped 2026-12-03 for the iOS release builds): default FALSE"). No `= true` default remains (only a comment about the dev override). A demo with the bypass on would unlock the full game free — that hole is now closed in both files. | Same — `false`, verified by grep |

## Demo page

- **Page title:** GENERATOR: RIFT ASCENT — Demo
- **Price:** Free
- **Description:** see `store-description-draft.md`, "About This Game — DEMO
  page". It says what the demo includes (Infinite Heat, upgrade economy,
  Geo Droids, local leaderboards, local co-op) and what the full game adds
  (Prestige Cycle, Daily Challenges, no ads).
- **What the demo includes:** Infinite Heat endless mode only
  (`canAccessMode`: free → `INFINITE` only). Prestige Cycle and Daily show
  the lock notice ("Prestige Cycle is not enabled in this edition.").
  Upgrade economy, Geo Droids, procedural Rift Synthwave audio, local
  leaderboards (top 10 per board, device-only), local co-op P2.
  **[§0.5]** Leaderboards + local co-op are described as included in both
  editions per the current main/free code + store copy — re-check once the
  iOS coordinator's fix is confirmed final.
- **Store (in-game, Steam demo build):** shows ONLY Unlock Full ($1.99) —
  no Remove Ads (Steam has no in-game ads). Clicking Buy opens the full
  game's Steam store page. Note text: "Steam: purchases happen on the
  Steam store page."
- **Link to the full game:** the demo page's "Download Demo" / purchase
  section links to the full game app; the in-game Unlock Full button opens
  the full game's store URL.
- **Demo → full save carryover:** NONE in v1. The demo and full game are
  separate App IDs and separate installs; saves do not carry over.
  Recommendation (plan §1.4): accept no carryover for v1. **Do not promise
  carryover anywhere on either page.** (Gary's call if export/import is
  ever built.)

## Full game page

- **Page title:** GENERATOR: RIFT ASCENT
- **Price:** $1.99 USD (Steam suggests regional prices incl. CAD — confirm
  the exact CAD amount in Steamworks; do not invent one)
- **Description:** see `store-description-draft.md`, "About This Game —
  FULL GAME page".
- **What the full game unlocks:** everything in the demo, plus Prestige
  Cycle (100-wave loop + meta progression) and Daily Challenges (seeded
  runs + leaderboards). No ads. No in-game purchases.
- **Store (in-game, Steam full build):** shows "You own the Full Game —
  all modes unlocked, no ads." No Buy button.
- **Link to the demo:** the full game's page carries the demo download
  ("Download Demo" section, standard Steam demo linking).
- **Steam revenue share:** 30% on the first $10M lifetime gross — ~$1.39
  kept per $1.99 sale before VAT/taxes (Valve collects/remits VAT first).
- **Steam Direct fee:** $100 per game, recoupable after $1,000 Adjusted
  Gross Revenue. The demo does NOT carry its own $100 fee (attached to
  the full game — confirm in Steamworks at setup). Gary pays; not paid yet.

## Both pages share

- Capsule art: `capsules/` (header 460×215, small 231×87, hero 374×448,
  library 600×900) — composed from real gameplay screenshots, not the
  generated itch cover.
- Screenshots: `screenshots/` (real gameplay captures).
- Trailer: `trailer/` (cut from real gameplay footage; see `trailer-plan.md`).
- AI disclosure: **"No AI was used."** (Gary confirmed 2026-12-03 17:08 MST;
  see `ai-disclosure.md`.)
- Tags, system requirements: see `store-description-draft.md`.
- Content: top-down shooter, no gore shown; no formal ESRB/PEGI rating
  required for most indie games — confirm at setup; content warning not
  expected.

## Still needed before either page can go live (not this subagent's job)

- Steamworks account + $100 Direct fee + tax/banking (Gary).
- Electron wrapper + Steamworks integration (the other two subagents — the wrapper is in this directory; see above).
- §0.5 final confirmation (iOS coordinator's fix).
- `STORE_URLS.steam` filled with the real store URL once the page exists.
- Valve build review + playtest of both builds.

(Cheat bypass is done: `RIFT_CHEAT_DEV_BYPASS` defaults to `false` in both
files since the 2026-12-03 flip — see the table above.)

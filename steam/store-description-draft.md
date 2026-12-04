# Rift Ascent — Steam Store Description (DRAFT)

**Status:** DRAFT — not final. Do not publish as-is.
**Source:** code-verified features only, from `rift-ascent-full.html`
(1,331,480 B, modified Dec 4 00:06) and `index.html`.
**Last updated:** 2026-12-03 (Steam prep subagent).

---

## ⚠️ §0.5 DEPENDENCY — READ FIRST

This description is written from the code as it stands **now**. It must be
**re-checked once the iOS coordinator's fix lands** before the page goes live:

- The in-game store copy in the main + free files **now** says local
  leaderboards and local co-op are **included in both editions**
  (`rift-ascent-full.html:22782`, `index.html:22782`):
  *"Prestige Cycle and daily challenges — and no ads included. Local
  leaderboards and local co-op are included in both editions."*
  The code agrees: `canAccessMode` gates only Prestige Cycle (`CYCLE`) and
  Daily — local leaderboards (`lb_cycle` / `lb_infinite` / `lb_daily`) and
  local co-op P2 are **not** edition-gated.
- **But** `portal/index.html:22666` **still carries the old copy**
  (*"Prestige Cycle, daily challenges, leaderboards, co-op — and no ads
  included"*), which sells leaderboards + co-op as full-only. The portal
  file is out of sync with main + free.
- This draft follows the **current main/free code + copy** (leaderboards and
  local co-op in both editions). If the coordinator's final fix changes
  that (e.g. gates them to full-only), the lines marked **[§0.5]** below
  must be rewritten before publishing.

## Short description (store blurb, 1–2 sentences)

> Survive endless synthwave waves in Infinite Heat, build your loadout with
> credits and Geo Droids, and take on the 100-wave Prestige Cycle and daily
> seeded challenges in the full game.

## About This Game — FULL GAME page

**GENERATOR: RIFT ASCENT** is a canvas action game. Endless waves, an
upgrade economy, Geo Droids at your side, and a procedural Rift Synthwave
soundtrack that reacts to how you play.

**Infinite Heat** — the endless mode. Waves scale in composition and
pressure the longer you survive. Enemies drop credits; spend them at the
shop to evolve your build mid-run. Dash, overdrive, bomb, fireball — and
keep the combo alive.

**Prestige Cycle** — the 100-wave loop with meta progression. Clear waves,
prestige, and come back stronger. Your prestige persists locally.

**Daily Challenges** — seeded runs with leaderboards. Same seed, same day,
same challenge for everyone. Beat the daily and earn in-game boosts.

**Geo Droids** — four companions with unique abilities: Cube (rolling slam),
Prism (per-wave ammo detonation), Arc (chain bolt), and Mine (deployable
trap mines).

**[§0.5] Local leaderboards** — top 10 per board, stored on your device
only: Prestige Cycle, Infinite Heat, and Daily. Solo runs only — co-op
scores are unranked.

**[§0.5] Local co-op** — a second player joins on a controller while Player
1 plays keyboard + mouse. No online co-op in this version.

**1000 achievements** — deep progression tracking, from your first wave to
your tenth prestige.

**Procedural audio** — the Rift Synthwave engine generates the music from
deterministic math: seed, tempo, and each lane's rules. No AI — everything
you hear and see is generated from the seed.

**Controls:** WASD move · mouse aim and shoot · right-click fireball ·
E bomb · Shift dash · Space overdrive · B shop · Esc pause · H toggle HUD.
Full controller support for Player 2; Player 1 is keyboard + mouse.

**The full game is $1.99.** No ads, no in-game purchases — everything
above is included. A free demo is available: it includes Infinite Heat,
the upgrade economy, Geo Droids, local leaderboards, and local co-op.
Demo progress does not carry over to the full game (separate installs).

## About This Game — DEMO page

**GENERATOR: RIFT ASCENT — Demo.** Play **Infinite Heat** free: endless
synthwave waves, the upgrade economy, Geo Droids, local leaderboards, and
local co-op — the full endless experience, no install beyond the demo.

Want the whole game? The full game ($1.99) unlocks **Prestige Cycle**
(the 100-wave loop with meta progression) and **Daily Challenges**
(seeded runs with leaderboards), with no ads. Buy it from this page —
your demo progress does not carry over to the full game (separate installs).

**Controls:** WASD move · mouse aim and shoot · right-click fireball ·
E bomb · Shift dash · Space overdrive · B shop · Esc pause · H toggle HUD.

## Tags (suggested — confirm against Steam's tag list at setup)

Action, Arcade, Top-Down Shooter, Twin-Stick Shooter, Local Co-Op,
Singleplayer, 2D, Synthwave

## System requirements (minimal — single HTML file in the Electron wrapper)

- **OS:** Windows 10/11 (64-bit) — first release. macOS / Linux follow.
- **Processor / Memory / Graphics / Storage:** any modern PC; the game is a
  single HTML file — no GPU requirement, negligible storage.
- **Sound:** any audio output (procedural audio).
- **Additional notes:** keyboard + mouse for Player 1; a controller for
  Player 2 local co-op. No internet connection required to play (local
  leaderboards are device-only).

## What this description does NOT claim (honest limits)

- **No online co-op.** The online design is design-only; no netcode exists.
  The Steam v1 is local play + local co-op only.
- **No 1000 Steam achievements.** The game tracks 1000 achievements
  internally; Steam gets a curated subset (decided during the Steamworks
  integration). This page must not promise 1000 Steam achievements.
- **No demo → full save carryover.** Separate App IDs, separate installs,
  separate saves. Stated explicitly above; do not remove that line.
- **No Steam Deck Verified claim.** Player 1 gamepad support is unverified;
  Deck status is a follow-up, not a v1 claim.
- **No CAD price stated.** Full game is $1.99 USD; the CAD price comes from
  Steam's suggested regional pricing at setup (Gary's call).
- **AI:** none. See `ai-disclosure.md` — "No AI was used" (Gary confirmed).

# Rift Ascent — Steam Capsule Art

**Status:** DONE — all four Steam sizes, built and viewed. Composed art
(crop + title treatment over a real gameplay screenshot), NOT raw
screenshots and NOT the generated itch cover.

## Files (all PNG, exact Steam sizes)

| File | Size | Source |
|---|---|---|
| `header-capsule-460x215.png` | 460×215 | `../screenshots/05b-infinite-heat-combat-clean.png` |
| `small-capsule-231x87.png` | 231×87 | same |
| `hero-capsule-374x448.png` | 374×448 | same |
| `library-capsule-600x900.png` | 600×900 | same |

## Provenance — read before reusing

- **Source image is a real gameplay screenshot**, captured headless from
  the game itself (`index.html`, Infinite Heat, Wave 1,
  15 enemies alive, score 350, wireframe rift terrain visible).
- **Composition:** the screenshot's centre playfield is cover-cropped to
  each capsule's aspect (the left HUD panel and right roster/toggles panels
  are cropped out of the landscape capsules; the portrait capsules use the
  centre column), a dark gradient is added for legibility, and the title
  "RIFT ASCENT" + tagline are drawn in the game's own palette
  (bg #050308, violet #b65cff, pink #ff5a7a, gold #ffd36b, DejaVu Sans Bold).
- **The itch cover was NOT used.** `itch/rift-ascent-cover.png` is
  described as "generated, NOT game art from the repo" with unconfirmed
  provenance — it is not read by the build script and appears nowhere in
  these capsules.
- **Label:** these are **composed capsule art from real gameplay**, not
  unedited screenshots. Do not present them as raw screenshots; the raw
  screenshots live in `../screenshots/`.

## Build

`../build-capsules.py` (PIL). Re-run it to regenerate all four from the
source screenshot. Viewed and corrected twice: the first pass showed
sliced HUD text at the edges and a text collision on the library capsule's
bottom lines — both fixed and re-verified (header clean, library bottom
lines legible, hero clean).

## Text on each capsule

- Header: "RIFT ASCENT" / "INFINITE HEAT • PRESTIGE CYCLE • DAILY"
- Small: "RIFT ASCENT" / "INFINITE HEAT"
- Hero: "RIFT ASCENT" / "INFINITE HEAT" / "PRESTIGE CYCLE • DAILY" /
  "1000 ACHIEVEMENTS • LOCAL CO-OP"
- Library: "GENERATOR: RIFT ASCENT" / "INFINITE HEAT" / mode list
  (endless waves, Prestige Cycle 100-wave loop, daily seeded challenges,
  Geo Droids + 1000 achievements, local co-op + local leaderboards) /
  "DEMO FREE • FULL GAME $1.99"

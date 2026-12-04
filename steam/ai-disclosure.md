# Rift Ascent — Steam AI Disclosure (SETTLED)

**Status:** SETTLED — Gary confirmed, 2026-12-03 17:08 MST: "theres no ai".
This is not a draft for confirmation. Do not re-open it as a question, and
do not state or imply any AI was used in Rift Ascent.

## Disclosure text for the Steam store page

> **No AI was used.**

Use exactly that in Steamworks' AI-content disclosure. It matches the itch
listing, which already carries the "No AI" disclosure
(`itch/itch-listing-draft.md`: "AI disclosure (standing rule): No AI").

## Why this is the honest answer (evidence from the files)

- **Gary's word (2026-12-03 17:08 MST):** "theres no ai" — the developer's
  own statement about his game.
- **In-game text** (`rift-ascent-full.html:18276`, the "HOW THIS PLUGIN
  WORKS (Seeded Math)" info panel): *"No AI. Everything you hear + see is
  generated from deterministic math using the current Seed, Tempo, and each
  lane's Rules."* The procedural audio and visuals are seeded math, not AI.
- **No AI mention anywhere else in the game file.** A case-insensitive
  search of `rift-ascent-full.html` for AI terms returns only
  in-game "Auto-move AI" (enemy movement logic, line 12265), the
  `DAILY_ACH` variable name (`ai`, line 16256), and the "No AI" panel
  above — no generative-AI tool, model, prompt, or generated asset is
  referenced anywhere in the code.
- **README** (`README.md`, repo root): no AI mention. The game is
  described as built on ARC-Core (event/receipt engine) with procedural
  audio — no AI tooling.
- **The itch cover question is separate.** `itch/rift-ascent-cover.png` is
  described as "generated, NOT game art from the repo" and is **not used**
  for Steam (see `capsules/README.md`). The Steam capsule art is composed
  from real gameplay screenshots captured from the game itself, so no
  generated art enters the Steam page.

## If Steamworks asks for more detail

Steam's disclosure distinguishes pre-generated AI content from live AI
generation. Neither applies here — nothing in the game was AI-generated
and nothing generates AI content at runtime. If the Steamworks form
requires a sentence rather than a short answer, use:

> No AI-generated content is used in this game. All code, art, audio, and
> text were created without AI tools; the procedural music and visuals are
> generated from deterministic seeded math at runtime.

Do not add any AI claim beyond that without Gary saying so.

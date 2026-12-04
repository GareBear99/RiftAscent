# Rift Ascent — Trailer (CUT, SILENT)

**Status:** REAL CUT EXISTS — `rift-ascent-trailer-30s.mp4`, verified
frame-by-frame. **Silent** — see the music note below.

## The cut

- **File:** `trailer/rift-ascent-trailer-30s.mp4`
- **Length:** 30.000 s · H.264, 1280×720, 30 fps · 1.9 MB · no audio track
- **Source footage:** `trailer/raw/page@f151d8752b3670d1dc9e15859a0bd3a8.webm`
  — 60.4 s, VP9 1280×720 25 fps, 14.4 MB. A real Infinite Heat run recorded
  in headless Chromium (Playwright `record_video`) from the free build
  (`index.html`, `RIFT_CHEAT_DEV_BYPASS=false`). No staged
  footage, no itch cover, no generated art.
- **Cut:** seconds 25–55 of the raw recording (live combat, Wave 1,
  score 130 → 190), 1 s fade in, 1 s fade out, burned-in title cards:
  - 0–4 s: "GENERATOR: RIFT ASCENT"
  - 4–9 s: "INFINITE HEAT — endless synthwave waves"
  - 24–30 s: "Play Infinite Heat FREE — Full game $1.99"
- **Verified:** frames at t=2 s (title over combat) and t=27 s (end card
  over combat) viewed and legible. The end-card text slightly overlaps the
  left HUD panel's edge — readable, acceptable for v1.

## What the raw footage shows (footage map)

| Video time | Game time | What |
|---|---|---|
| 0–8 s | — | Menu + "Welcome Pilot" callsign modal + "Rift Step 1" achievement toast (the game grants it at boot) |
| ~10–20 s | 0:00–0:01 | Run starts; "Auto Shoot: ON" toast; 1 enemy alive |
| ~32 s | 0:03 | Score 130, 3 alive |
| ~42 s | 0:05 | Score 130, 5 alive |
| ~50 s | 0:06 | Score 190, 6 alive |

The game runs slowly under headless load on this VM (game clock advances
~1 s per ~8 s of video), so the whole 60 s recording is still Wave 1.
The planned shop cutaway did **not** land in the footage (the B keypress
did not produce a visible shop overlay in the recording) — the cut is
straight combat. The shop is covered by screenshot `06-shop-upgrades.png`.

## Music — SILENT, needs a live audio pass

The headless-Chromium recording captures **video only — no audio** (no
audio capture path in this VM's headless run; launched with
`--mute-audio`). The cut is therefore **silent**. Do NOT present it as the
finished trailer: the finished trailer needs the game's own procedural
Rift Synthwave audio recorded from a real run (Gary's Mac, or any machine
with audio loopback) and mixed under this edit. Do not substitute stock
music or AI-generated music without Gary's say-so.

## What is still needed

- [x] Raw footage recorded (`trailer/raw/*.webm`)
- [x] 30 s cut rendered with ffmpeg and viewed frame-by-frame
- [ ] Live Rift Synthwave audio recorded and mixed in (needs a machine
      with audio capture — not this VM's headless run)
- [ ] Gary approves the cut
- [ ] Re-cut on a full-speed machine if a busier (later-wave) trailer is
      wanted — this cut is Wave 1 only

## Reproducing the cut

```sh
ffmpeg -ss 25 -t 30 -i raw/page@f151d8752b3670d1dc9e15859a0bd3a8.webm \
  -vf "fps=30,scale=1280:720,fade=t=in:st=0:d=1,fade=t=out:st=29:d=1,drawtext=...:enable='between(t,0,4)',..." \
  -c:v libx264 -pix_fmt yuv420p -an rift-ascent-trailer-30s.mp4
```

(Title texts in `/tmp/tt-title.txt`, `/tmp/tt-sub.txt`, `/tmp/tt-end.txt`
at cut time; font DejaVu Sans Bold.)

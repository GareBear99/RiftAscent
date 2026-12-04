#!/usr/bin/env python3
"""Capture real gameplay screenshots of Rift Ascent for the Steam store page (v2).

Loads the game files READ-ONLY via file:// URLs (no copies, no edits) in
headless Chromium (Playwright) and screenshots the menu, store, gameplay,
shop, pause, Prestige Cycle, Daily, leaderboards and co-op states.

- Free/demo shots use itch/rift-ascent-free.html (currentEdition='infinite_heat').
- Full-game shots use RiftAscent-main/index.html (currentEdition='full').
- RIFT_CHEAT_DEV_BYPASS is forced false before load so the demo behaves
  like a release build (locked modes stay locked).
- The callsign modal is dismissed ("Skip for now") and toasts are given
  time to fade before menu shots, so the store art is clean.

Usage: ~/workspace/.venv-playwright/bin/python capture-screenshots.py
Output: ../steam/screenshots/*.png and ../steam/trailer/raw/*.webm
"""
import os, sys, time, base64

FREE = "file:///home/hatch/workspace/rift-ascent/itch/rift-ascent-free.html"
FULL = "file:///home/hatch/workspace/rift-ascent/RiftAscent-main/index.html"
BASE = "/home/hatch/workspace/rift-ascent/steam"
SHOTS = os.path.join(BASE, "screenshots")
RAWVID = os.path.join(BASE, "trailer", "raw")
os.makedirs(SHOTS, exist_ok=True)
os.makedirs(RAWVID, exist_ok=True)

from playwright.sync_api import sync_playwright

errors = []

def shot(pg, name):
    """Screenshot with a long timeout + CDP fallback; never aborts the run."""
    p = os.path.join(SHOTS, name)
    try:
        pg.screenshot(path=p, timeout=60000)
    except Exception as e:
        errors.append(f"{name}: playwright screenshot failed ({e}); trying CDP")
        try:
            cdp = pg.context.new_cdp_session(pg)
            res = cdp.send("Page.captureScreenshot", {"format": "png"})
            with open(p, "wb") as f:
                f.write(base64.b64decode(res["data"]))
            cdp.detach()
        except Exception as e2:
            errors.append(f"{name}: CDP screenshot ALSO failed ({e2})")
            print("SHOT-FAILED", name, flush=True)
            return None
    print("SHOT", name, os.path.getsize(p), "bytes", flush=True)
    return p

def dismiss_callsign(pg):
    """Click 'Skip for now' on the callsign modal if present, then let toasts fade."""
    try:
        if pg.query_selector("#riftNameSkip") and pg.is_visible("#riftNameSkip"):
            pg.click("#riftNameSkip")
            pg.wait_for_timeout(500)
    except Exception as e:
        errors.append(f"callsign dismiss: {e}")
    pg.wait_for_timeout(5000)

def play_a_bit(pg, seconds=8):
    """Wiggle-move + hold fire so the run is visibly alive."""
    pg.mouse.move(640, 360)
    pg.mouse.down()
    keys = ["w", "a", "s", "d"]
    t0 = time.time()
    i = 0
    while time.time() - t0 < seconds:
        k = keys[i % 4]
        pg.keyboard.down(k)
        pg.mouse.move(640 + (120 if i % 2 else -120), 360 + (80 if i % 3 == 0 else -80))
        pg.wait_for_timeout(900)
        pg.keyboard.up(k)
        i += 1
    pg.mouse.up()

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True,
        executable_path="/home/hatch/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome",
        args=["--no-sandbox", "--mute-audio",
              "--autoplay-policy=no-user-gesture-required"])

    # ---------- FREE / DEMO build ----------
    ctx = browser.new_context(viewport={"width": 1280, "height": 720})
    ctx.add_init_script("window.RIFT_CHEAT_DEV_BYPASS=false;")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(f"demo pageerror: {e}"))
    pg.on("console", lambda m: errors.append(f"demo console.{m.type}: {m.text}") if m.type == "error" else None)

    pg.goto(FREE, wait_until="load")
    pg.wait_for_timeout(3000)
    dismiss_callsign(pg)
    shot(pg, "01-menu-demo.png")

    pg.click("#storeBtn")
    pg.wait_for_timeout(1200)
    shot(pg, "02-store-demo.png")

    pg.goto(FREE, wait_until="load")
    pg.wait_for_timeout(3000)
    dismiss_callsign(pg)
    pg.click("#leaderboardsBtn")
    pg.wait_for_timeout(1200)
    shot(pg, "03-leaderboards-demo.png")

    pg.goto(FREE, wait_until="load")
    pg.wait_for_timeout(3000)
    dismiss_callsign(pg)
    pg.click("#startInfiniteBtn")
    pg.wait_for_timeout(2500)
    shot(pg, "04-infinite-heat-early.png")
    # Auto-shoot + auto-move (in-game assists) so the run gets busy on its own.
    pg.keyboard.press("y")
    pg.keyboard.press("t")
    pg.wait_for_timeout(12000)
    shot(pg, "05-infinite-heat-combat.png")
    pg.keyboard.press("Tab")  # toggle HUD panels — try a cleaner combat frame
    pg.wait_for_timeout(1500)
    shot(pg, "05b-infinite-heat-combat-clean.png")
    pg.keyboard.press("Tab")
    pg.keyboard.press("b")
    pg.wait_for_timeout(1200)
    shot(pg, "06-shop-upgrades.png")
    pg.keyboard.press("b")
    pg.wait_for_timeout(600)
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(1000)
    shot(pg, "07-pause-menu.png")

    # Co-op (Local): no gamepad on the VM — capture whatever the game shows.
    pg.goto(FREE, wait_until="load")
    pg.wait_for_timeout(3000)
    dismiss_callsign(pg)
    pg.click("#coopLocalBtn")
    pg.wait_for_timeout(1500)
    shot(pg, "08-coop-local-prompt.png")

    # Leaderboard WITH a score: stand still with auto-shoot on until the run
    # ends, then submit. Time-boxed; if no death overlay appears, keep the
    # empty-board shot (03) and move on.
    pg.goto(FREE, wait_until="load")
    pg.wait_for_timeout(3000)
    dismiss_callsign(pg)
    pg.click("#startInfiniteBtn")
    pg.wait_for_timeout(2000)
    pg.keyboard.press("y")
    died = False
    for _ in range(30):
        pg.wait_for_timeout(3000)
        try:
            if pg.query_selector("#riftLbSubmitRow") and pg.is_visible("#riftLbSubmitRow"):
                died = True
                break
            if pg.query_selector("#riftLbSubmitBtn") and pg.is_visible("#riftLbSubmitBtn"):
                died = True
                break
        except Exception:
            pass
    if died:
        shot(pg, "03b-death-submit.png")
        try:
            pg.click("#riftLbSubmitBtn")
            pg.wait_for_timeout(1500)
        except Exception as e:
            errors.append(f"leaderboard submit click: {e}")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(800)
        # Back to menu, then open leaderboards (menu may need a reload).
        pg.goto(FREE, wait_until="load")
        pg.wait_for_timeout(3000)
        dismiss_callsign(pg)
        pg.click("#leaderboardsBtn")
        pg.wait_for_timeout(1200)
        shot(pg, "03c-leaderboards-with-score.png")
    else:
        errors.append("leaderboard-with-score: no death overlay within ~90s; kept empty-board shot 03")
    ctx.close()

    # ---------- FULL build ----------
    ctx2 = browser.new_context(viewport={"width": 1280, "height": 720})
    ctx2.add_init_script("window.RIFT_CHEAT_DEV_BYPASS=false;")
    pg2 = ctx2.new_page()
    pg2.on("pageerror", lambda e: errors.append(f"full pageerror: {e}"))
    pg2.on("console", lambda m: errors.append(f"full console.{m.type}: {m.text}") if m.type == "error" else None)

    pg2.goto(FULL, wait_until="load")
    pg2.wait_for_timeout(3000)
    dismiss_callsign(pg2)
    shot(pg2, "09-menu-full.png")

    pg2.click("#startCycleBtn")
    pg2.wait_for_timeout(2500)
    shot(pg2, "10-prestige-cycle-early.png")
    pg2.keyboard.press("y")
    pg2.keyboard.press("t")
    pg2.wait_for_timeout(12000)
    shot(pg2, "11-prestige-cycle-combat.png")

    pg2.goto(FULL, wait_until="load")
    pg2.wait_for_timeout(3000)
    dismiss_callsign(pg2)
    pg2.click("#dailyChallengeBtn")
    pg2.wait_for_timeout(2500)
    shot(pg2, "12-daily-challenge.png")
    pg2.keyboard.press("y")
    pg2.keyboard.press("t")
    pg2.wait_for_timeout(10000)
    shot(pg2, "13-daily-challenge-combat.png")
    ctx2.close()

    # ---------- Trailer raw footage (Infinite Heat, free build, ~45 s) ----------
    ctx3 = browser.new_context(viewport={"width": 1280, "height": 720},
                                record_video_dir=RAWVID,
                                record_video_size={"width": 1280, "height": 720})
    ctx3.add_init_script("window.RIFT_CHEAT_DEV_BYPASS=false;")
    pg3 = ctx3.new_page()
    pg3.on("pageerror", lambda e: errors.append(f"trailer pageerror: {e}"))
    pg3.goto(FREE, wait_until="load")
    pg3.wait_for_timeout(3000)
    dismiss_callsign(pg3)
    pg3.click("#startInfiniteBtn")
    pg3.wait_for_timeout(2000)
    pg3.keyboard.press("y")
    pg3.keyboard.press("t")
    pg3.wait_for_timeout(20000)
    pg3.keyboard.press("b")   # open shop mid-run for a cutaway
    pg3.wait_for_timeout(2500)
    pg3.keyboard.press("b")
    pg3.wait_for_timeout(500)
    pg3.wait_for_timeout(18000)
    ctx3.close()
    browser.close()

print("ERRORS/WARNINGS (%d):" % len(errors))
for e in errors[:30]:
    print(" -", e)
print("DONE")

#!/usr/bin/env python3
"""Part 2 of the Steam screenshot capture (resumes after the v2 run was
interrupted by a service restart): full-build shots, trailer raw footage,
then the leaderboard-with-score attempt last.

Loads the game files READ-ONLY via file:// URLs. See capture-screenshots.py.
Usage: ~/workspace/.venv-playwright/bin/python capture-part2.py
"""
import os, time, base64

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
    try:
        if pg.query_selector("#riftNameSkip") and pg.is_visible("#riftNameSkip"):
            pg.click("#riftNameSkip")
            pg.wait_for_timeout(500)
    except Exception as e:
        errors.append(f"callsign dismiss: {e}")
    pg.wait_for_timeout(5000)

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True,
        executable_path="/home/hatch/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome",
        args=["--no-sandbox", "--mute-audio",
              "--autoplay-policy=no-user-gesture-required"])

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
    pg3.keyboard.press("b")
    pg3.wait_for_timeout(2500)
    pg3.keyboard.press("b")
    pg3.wait_for_timeout(500)
    pg3.wait_for_timeout(18000)
    ctx3.close()

    # ---------- Leaderboard WITH a score (last; time-boxed) ----------
    ctx = browser.new_context(viewport={"width": 1280, "height": 720})
    ctx.add_init_script("window.RIFT_CHEAT_DEV_BYPASS=false;")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(f"demo pageerror: {e}"))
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
        pg.goto(FREE, wait_until="load")
        pg.wait_for_timeout(3000)
        dismiss_callsign(pg)
        pg.click("#leaderboardsBtn")
        pg.wait_for_timeout(1200)
        shot(pg, "03c-leaderboards-with-score.png")
    else:
        errors.append("leaderboard-with-score: no death overlay within ~90s; kept empty-board shot 03")
    ctx.close()
    browser.close()

print("ERRORS/WARNINGS (%d):" % len(errors))
for e in errors[:30]:
    print(" -", e)
print("DONE")

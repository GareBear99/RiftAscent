#!/usr/bin/env python3
"""Build the four Steam capsule images from REAL gameplay screenshots.

Steam sizes: header 460x215, small 231x87, hero 374x448, library 600x900.
Each capsule is a cover-crop of a real captured gameplay screenshot
(`screenshots/*.png`, captured headless from the game itself) with a title
treatment drawn on top (game title + tagline, in the game's own palette:
bg #050308, violet #b65cff, pink #ff5a7a, gold #ffd36b).

NOT the itch cover (generated, provenance unconfirmed) — that file is never
read here. Capsules are COMPOSED art (crop + title text over a real
screenshot), not raw screenshots; see capsules/README.md for provenance.

Usage: ~/workspace/.venv-playwright/bin/python build-capsules.py [source.png]
Default source: screenshots/05b-infinite-heat-combat-clean.png
Output: capsules/*.png
"""
import os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

BASE = "/home/hatch/workspace/rift-ascent/steam"
OUT = os.path.join(BASE, "capsules")
os.makedirs(OUT, exist_ok=True)

FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

WHITE = (236, 236, 255)
GOLD = (255, 211, 107)
VIOLET = (182, 92, 255)
PINK = (255, 90, 122)
DARK = (5, 3, 8)

def font(path, size):
    return ImageFont.truetype(path, size)

def cover_crop(img, w, h, focus=(0.5, 0.5)):
    """Crop img to w:h aspect around focus point (fractions), then resize."""
    iw, ih = img.size
    target = w / h
    cur = iw / ih
    if cur > target:  # too wide -> crop sides
        nw = int(ih * target)
        x0 = int((iw - nw) * focus[0])
        box = (x0, 0, x0 + nw, ih)
    else:  # too tall -> crop top/bottom
        nh = int(iw / target)
        y0 = int((ih - nh) * focus[1])
        box = (0, y0, iw, y0 + nh)
    return img.crop(box).resize((w, h), Image.LANCZOS)

def bottom_shade(img, strength=170):
    """Dark gradient at the bottom so title text stays readable."""
    w, h = img.size
    overlay = Image.new("L", (1, h))
    for y in range(h):
        # transparent until 45% height, then ramp to `strength`
        t = max(0.0, (y / h - 0.45) / 0.55)
        overlay.putpixel((0, y), int(strength * t * t))
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    black = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    shade.paste(black, (0, 0), overlay.resize((w, h)))
    img.alpha_composite(shade)
    return img

def top_shade(img, strength=110):
    w, h = img.size
    overlay = Image.new("L", (1, h))
    for y in range(h):
        t = max(0.0, (0.30 - y / h) / 0.30)
        overlay.putpixel((0, y), int(strength * t * t))
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    black = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    shade.paste(black, (0, 0), overlay.resize((w, h)))
    img.alpha_composite(shade)
    return img

def text(draw, xy, s, fnt, fill, anchor="la", stroke=0, stroke_fill=(0, 0, 0)):
    draw.text(xy, s, font=fnt, fill=fill, anchor=anchor,
              stroke_width=stroke, stroke_fill=stroke_fill)

def accent_bar(draw, x, y, w, h=5):
    # violet -> pink gradient bar
    for i in range(w):
        t = i / max(1, w - 1)
        c = tuple(int(VIOLET[k] + (PINK[k] - VIOLET[k]) * t) for k in range(3))
        draw.line([(x + i, y), (x + i, y + h)], fill=c)

def playfield(img):
    """Crop to the centre playfield, excluding the left HUD panel and the
    right WAVE ROSTER / RUN TOGGLES panels, so landscape capsules show
    gameplay (terrain + enemies + ship), not sliced HUD text."""
    w, h = img.size
    return img.crop((int(w * 0.235), int(h * 0.06),
                     int(w * 0.80), int(h * 0.98)))

def build(src_path):
    src = Image.open(src_path).convert("RGBA")
    print("source:", src_path, src.size, flush=True)

    # ---- Header capsule 460x215: centre playfield, title lower-left ----
    img = cover_crop(playfield(src), 460, 215, focus=(0.5, 0.55)).copy()
    img = bottom_shade(img)
    d = ImageDraw.Draw(img)
    text(d, (16, 138), "RIFT ASCENT", font(FONT_BOLD, 34), WHITE, stroke=2)
    accent_bar(d, 16, 178, 150, 4)
    text(d, (16, 186), "INFINITE HEAT  •  PRESTIGE CYCLE  •  DAILY", font(FONT_BOLD, 12), GOLD)
    img.convert("RGB").save(os.path.join(OUT, "header-capsule-460x215.png"))
    print("wrote header-capsule-460x215.png", flush=True)

    # ---- Small capsule 231x87: title only ----
    img = cover_crop(playfield(src), 231, 87, focus=(0.5, 0.55)).copy()
    img = bottom_shade(img, strength=190)
    d = ImageDraw.Draw(img)
    text(d, (10, 42), "RIFT ASCENT", font(FONT_BOLD, 19), WHITE, stroke=1)
    accent_bar(d, 10, 66, 80, 3)
    text(d, (10, 71), "INFINITE HEAT", font(FONT_BOLD, 9), GOLD)
    img.convert("RGB").save(os.path.join(OUT, "small-capsule-231x87.png"))
    print("wrote small-capsule-231x87.png", flush=True)

    # ---- Hero capsule 374x448 (portrait): title top, art below ----
    img = cover_crop(src, 374, 448, focus=(0.5, 0.45)).copy()
    img = top_shade(img)
    img = bottom_shade(img, strength=150)
    d = ImageDraw.Draw(img)
    text(d, (187, 26), "RIFT", font(FONT_BOLD, 52), WHITE, anchor="ma", stroke=2)
    text(d, (187, 82), "ASCENT", font(FONT_BOLD, 52), WHITE, anchor="ma", stroke=2)
    accent_bar(d, 112, 148, 150, 5)
    text(d, (187, 162), "INFINITE HEAT", font(FONT_BOLD, 17), GOLD, anchor="ma")
    text(d, (187, 402), "PRESTIGE CYCLE  •  DAILY", font(FONT_BOLD, 13), WHITE, anchor="ma")
    text(d, (187, 422), "1000 ACHIEVEMENTS  •  LOCAL CO-OP", font(FONT_BOLD, 11), (200, 200, 220), anchor="ma")
    img.convert("RGB").save(os.path.join(OUT, "hero-capsule-374x448.png"))
    print("wrote hero-capsule-374x448.png", flush=True)

    # ---- Library capsule 600x900 (portrait): big title, mode list ----
    img = cover_crop(src, 600, 900, focus=(0.5, 0.45)).copy()
    img = top_shade(img, strength=140)
    img = bottom_shade(img, strength=170)
    d = ImageDraw.Draw(img)
    text(d, (300, 60), "GENERATOR:", font(FONT_BOLD, 34), GOLD, anchor="ma", stroke=2)
    text(d, (300, 104), "RIFT", font(FONT_BOLD, 92), WHITE, anchor="ma", stroke=3)
    text(d, (300, 200), "ASCENT", font(FONT_BOLD, 92), WHITE, anchor="ma", stroke=3)
    accent_bar(d, 200, 316, 200, 6)
    text(d, (300, 340), "INFINITE HEAT", font(FONT_BOLD, 30), GOLD, anchor="ma")
    for i, line in enumerate([
        "Endless synthwave waves",
        "Prestige Cycle — 100-wave loop",
        "Daily seeded challenges",
        "Geo Droids  •  1000 achievements",
        "Local co-op  •  Local leaderboards",
    ]):
        text(d, (300, 648 + i * 32), line, font(FONT_REG, 20), WHITE, anchor="ma")
    text(d, (300, 838), "DEMO FREE  •  FULL GAME $1.99", font(FONT_BOLD, 18), GOLD, anchor="ma")
    img.convert("RGB").save(os.path.join(OUT, "library-capsule-600x900.png"))
    print("wrote library-capsule-600x900.png", flush=True)

if __name__ == "__main__":
    src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        BASE, "screenshots", "05b-infinite-heat-combat-clean.png")
    build(src)

#!/usr/bin/env python3
"""verify-ios-wrapper.py — offline checks for the Rift Ascent iOS wrapper.

Runs on the Linux VM (no Xcode, no swiftc). Checks everything that CAN be
checked without a Mac; anything it cannot check is reported as needing a Mac,
not faked as passing.

Checks:
  1. All expected wrapper files exist.
  2. Bundled game file is byte-identical (SHA-256) to the free source build.
  3. The store bridge contract strings exist in the bundled game.
  4. The cheat bypass is OFF in the bundled game.
  5. No iOS-specific values leaked into the shared game files.
  6. Bridge.js defines __RIFT_STORE.purchase/restore and does NOT define
     __riftStorePurchaseResult (the game owns it).
  7. Swift files are brace/paren/bracket balanced (sanity only, not a compile).
  8. project.pbxproj is balanced and every file it references exists.
  9. Info.plist parses and carries required keys; Contents.json files parse;
     icon PNGs exist at the declared pixel sizes.

Usage:  python3 verify-ios-wrapper.py   (run from ~/workspace/rift-ascent/ios/)
Exit code 0 = all checks passed; 1 = something failed.
"""

import hashlib
import json
import os
import plistlib
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
GAME_DIR = HERE.parent
IOS_APP = HERE / "RiftAscent"
FREE_SRC = GAME_DIR / "itch" / "rift-ascent-free.html"
BUNDLED = IOS_APP / "rift-ascent-free.html"

FAILURES = []
PASSES = []


def check(name, ok, detail=""):
    (PASSES if ok else FAILURES).append(name)
    print(f"  [{'PASS' if ok else 'FAIL'}] {name}" + (f" — {detail}" if detail else ""))


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def balanced(text, pairs):
    """Bracket balance for Swift/JS, with a small real lexer.

    Handles // and /* */ comments, double-quoted strings, Swift triple-quoted
    strings, and backslash-paren interpolation inside multi-line strings (the
    interpolated segment is real Swift code, so its brackets count).
    Apostrophes are NOT string delimiters in Swift (they appear in comments
    like "the game's").
    """
    openers = {o: c for o, c in pairs}
    closers = {c: o for o, c in pairs}
    stack = []
    i, n = 0, len(text)

    def push(ch):
        stack.append(ch)

    def pop(ch):
        if not stack or stack[-1] != closers[ch]:
            return False
        stack.pop()
        return True

    def scan_code(i, end, depth_paren=0):
        """Scan Swift code from i to end; returns (ok, new_i)."""
        while i < end:
            ch = text[i]
            nxt = text[i + 1] if i + 1 < end else ""
            if ch == "/" and nxt == "/":
                while i < end and text[i] != "\n":
                    i += 1
                continue
            if ch == "/" and nxt == "*":
                i += 2
                while i + 1 < end and not (text[i] == "*" and text[i + 1] == "/"):
                    i += 1
                i += 2
                continue
            if text.startswith('"""', i):
                i, ok = scan_ml_string(i, end)
                if not ok:
                    return False, i
                continue
            if ch == '"':
                i, ok = scan_string(i, end)
                if not ok:
                    return False, i
                continue
            if ch in openers:
                push(ch)
            elif ch in closers:
                if not pop(ch):
                    return False, i
            i += 1
        return True, i

    def scan_string(i, end):
        # i points at the opening quote.
        i += 1
        while i < end:
            ch = text[i]
            if ch == "\\":
                i += 2
                continue
            if ch == '"':
                return i + 1, True
            if ch == "\n":
                return i, False
            i += 1
        return i, False

    def scan_ml_string(i, end):
        # i points at the opening """.
        i += 3
        while i < end:
            if text.startswith('"""', i):
                return i + 3, True
            if text.startswith("\\(", i):
                # Interpolation: real code until the matching paren.
                i += 2
                depth = 1
                while i < end and depth > 0:
                    ch = text[i]
                    nxt = text[i + 1] if i + 1 < end else ""
                    if ch == "/" and nxt == "/":
                        while i < end and text[i] != "\n":
                            i += 1
                        continue
                    if ch == "/" and nxt == "*":
                        i += 2
                        while i + 1 < end and not (text[i] == "*" and text[i + 1] == "/"):
                            i += 1
                        i += 2
                        continue
                    if text.startswith('"""', i):
                        i, ok = scan_ml_string(i, end)
                        if not ok:
                            return i, False
                        continue
                    if ch == '"':
                        i, ok = scan_string(i, end)
                        if not ok:
                            return i, False
                        continue
                    if ch == "(":
                        depth += 1
                        push(ch)
                    elif ch == ")":
                        depth -= 1
                        if depth == 0:
                            i += 1
                            break
                        if not pop(ch):
                            return i, False
                    elif ch in openers:
                        push(ch)
                    elif ch in closers:
                        if not pop(ch):
                            return i, False
                    i += 1
                continue
            if text[i] == "\\":
                i += 2
                continue
            i += 1
        return i, False

    ok, _ = scan_code(0, n)
    return ok and not stack


def main():
    print("== 1. Wrapper files exist ==")
    expected = [
        "RiftAscent.xcodeproj/project.pbxproj",
        "RiftAscent.xcodeproj/project.xcworkspace/contents.xcworkspacedata",
        "RiftAscent/AppDelegate.swift",
        "RiftAscent/ViewController.swift",
        "RiftAscent/StoreManager.swift",
        "RiftAscent/Bridge.js",
        "RiftAscent/Info.plist",
        "RiftAscent/RiftAscent.entitlements",
        "RiftAscent/Base.lproj/LaunchScreen.storyboard",
        "RiftAscent/Assets.xcassets/Contents.json",
        "RiftAscent/Assets.xcassets/AppIcon.appiconset/Contents.json",
        "RiftAscent/rift-ascent-free.html",
        "README.md",
        "APP-STORE-CONNECT-VALUES.md",
    ]
    for rel in expected:
        check(f"exists: {rel}", (HERE / rel).is_file())

    print("== 2. Bundled game is identical to the free source build ==")
    if FREE_SRC.is_file() and BUNDLED.is_file():
        s, b = sha256(FREE_SRC), sha256(BUNDLED)
        check("bundled game SHA-256 == source free build", s == b, f"sha256={b[:16]}…")
        check("bundled game size matches source", FREE_SRC.stat().st_size == BUNDLED.stat().st_size,
              f"{BUNDLED.stat().st_size} B")
    else:
        check("bundled game SHA-256 == source free build", False, "missing file")

    print("== 3. Store bridge contract present in the bundled game ==")
    game = BUNDLED.read_text(errors="replace") if BUNDLED.is_file() else ""
    contract = {
        "game reads window.__RIFT_STORE.purchase": "window.__RIFT_STORE" in game and ".purchase" in game,
        "game defines __riftStorePurchaseResult": "__riftStorePurchaseResult" in game,
        "result flips edition to 'full' for unlock_full": "PRODUCT.currentEdition = 'full'" in game,
        "unlock_full product id present": "'unlock_full'" in game or '"unlock_full"' in game,
        "remove_ads product id present": "'remove_ads'" in game or '"remove_ads"' in game,
        "free edition default is infinite_heat": "|| 'infinite_heat'" in game,
        "store copy fixed (§0.5)": "Local leaderboards and local co-op are included in both editions" in game,
        "PLATFORM.type derives mobile from isIOS": "isIOS" in game and "'mobile'" in game,
    }
    for name, ok in contract.items():
        check(name, ok)

    print("== 4. Cheat bypass OFF in the bundled game ==")
    check("RIFT_CHEAT_DEV_BYPASS = false present", "RIFT_CHEAT_DEV_BYPASS = false" in game)
    # A real code assignment to true would be `globalThis.RIFT_CHEAT_DEV_BYPASS = true`
    # outside a comment. The only `= true` mentions in the file are a // comment
    # (the documented dev override) and an HTML title attribute — neither executes.
    code_lines = [ln for ln in game.splitlines()
                  if "RIFT_CHEAT_DEV_BYPASS = true" in ln
                  and not ln.strip().startswith("//")
                  and "title=" not in ln]
    check("no code assignment sets RIFT_CHEAT_DEV_BYPASS = true", not code_lines,
          "; ".join(code_lines) if code_lines else "only comment/title mentions")

    print("== 5. No iOS-specific values leaked into shared game files ==")
    leaked = []
    for path in [GAME_DIR / "RiftAscent-main" / "index.html",
                 GAME_DIR / "itch" / "rift-ascent-free.html",
                 GAME_DIR / "portal" / "rift-ascent-portal.html"]:
        if not path.is_file():
            continue
        text = path.read_text(errors="replace")
        for needle in ["com.garebearproductionz", "com.garebearproductionz.riftascent",
                       "riftascent.unlock_full", "RIFT_IOS_WRAPPER", "AppStore.sync"]:
            if needle in text:
                leaked.append(f"{path.name}: {needle}")
    check("no bundle ID / StoreKit product ID / wrapper markers in game files", not leaked,
          "; ".join(leaked) if leaked else "clean")

    print("== 6. Bridge.js contract ==")
    bridge = (IOS_APP / "Bridge.js").read_text() if (IOS_APP / "Bridge.js").is_file() else ""
    check("Bridge.js sets __RIFT_PLATFORM.isIOS = true", "__RIFT_PLATFORM" in bridge and "isIOS: true" in bridge)
    check("Bridge.js defines __RIFT_STORE.purchase", "__RIFT_STORE" in bridge and "purchase:" in bridge)
    check("Bridge.js defines __RIFT_STORE.restore", "restore:" in bridge)
    check("Bridge.js posts to riftStore message handler", "riftStore" in bridge and "postMessage" in bridge)
    check("Bridge.js does NOT define __riftStorePurchaseResult (game owns it)",
          "__riftStorePurchaseResult =" not in bridge and "__riftStorePurchaseResult:" not in bridge)
    check("Bridge.js hides Google sign-in button", "googleSignInBtn" in bridge)
    check("Bridge.js hides Remove Ads row", "storeBuyRemoveAds" in bridge)
    check("Bridge.js injects Restore Purchases button", "Restore Purchases" in bridge and "riftRestoreBtn" in bridge)
    check("Bridge.js is brace-balanced", balanced(bridge, [("{", "}"), ("(", ")"), ("[", "]")]))

    print("== 7. Swift sanity (balance only — NOT a compile) ==")
    for name in ["AppDelegate.swift", "ViewController.swift", "StoreManager.swift"]:
        text = (IOS_APP / name).read_text()
        check(f"{name} brace/paren/bracket balanced",
              balanced(text, [("{", "}"), ("(", ")"), ("[", "]")]))
    vc = (IOS_APP / "ViewController.swift").read_text()
    sm = (IOS_APP / "StoreManager.swift").read_text()
    check("StoreManager: StoreKit product id is the App Store Connect id",
          "com.garebearproductionz.riftascent.unlock_full" in sm)
    check("StoreManager: only verified transactions grant (.verified path)",
          ".verified(let transaction)" in sm)
    check("StoreManager: restore uses AppStore.sync + currentEntitlements",
          "AppStore.sync()" in sm and "Transaction.currentEntitlements" in sm)
    check("StoreManager: remove_ads has no StoreKit product (notOffered)",
          ".notOffered" in sm)
    check("ViewController: calls __riftStorePurchaseResult via evaluateJavaScript",
          "__riftStorePurchaseResult" in vc and "evaluateJavaScript" in vc)
    check("ViewController: forces iPhone into user agent", "iPhone" in vc and "customUserAgent" in vc)
    check("ViewController: blocks accounts.google.com", "accounts" in vc and "google" in vc.lower())
    check("ViewController: loads bundled rift-ascent-free.html", 'forResource: "rift-ascent-free"' in vc)

    print("== 8. project.pbxproj ==")
    pbx = (HERE / "RiftAscent.xcodeproj" / "project.pbxproj").read_text()
    check("project.pbxproj brace/paren balanced", balanced(pbx, [("{", "}"), ("(", ")")]))
    refs = sorted(set(re.findall(r"path = ([^;]+);", pbx)))
    missing = []
    for ref in refs:
        ref = ref.strip().strip('"')
        if ref.startswith("System/") or ref in ("RiftAscent.app", "RiftAscent"):
            continue  # SDK framework paths, the built product, and the group dir
        candidates = [HERE / "RiftAscent" / ref, HERE / "RiftAscent" / "Base.lproj" / ref]
        if not any(c.exists() for c in candidates):
            missing.append(ref)
    check("all pbxproj file references exist on disk", not missing, "; ".join(missing) if missing else "")
    check("bundle id is com.garebearproductionz.riftascent",
          "com.garebearproductionz.riftascent" in pbx)
    check("deployment target iOS 16.0", "IPHONEOS_DEPLOYMENT_TARGET = 16.0" in pbx)
    check("StoreKit + WebKit linked", "StoreKit.framework" in pbx and "WebKit.framework" in pbx)

    print("== 9. Plists, asset catalog, icons ==")
    try:
        info = plistlib.loads((IOS_APP / "Info.plist").read_bytes())
        check("Info.plist parses", True)
        for key in ["CFBundleDisplayName", "CFBundleIdentifier", "UILaunchStoryboardName",
                    "UIRequiresFullScreen", "ITSAppUsesNonExemptEncryption"]:
            check(f"Info.plist has {key}", key in info, str(info.get(key)))
    except Exception as e:  # noqa: BLE001
        check("Info.plist parses", False, str(e))
    try:
        ent = plistlib.loads((IOS_APP / "RiftAscent.entitlements").read_bytes())
        check("entitlements parse (empty dict — IAP needs no entitlement key)", ent == {})
    except Exception as e:  # noqa: BLE001
        check("entitlements parse", False, str(e))
    try:
        icon_dir = IOS_APP / "Assets.xcassets" / "AppIcon.appiconset"
        contents = json.loads((icon_dir / "Contents.json").read_text())
        check("AppIcon Contents.json parses", True, f"{len(contents['images'])} images")
        from PIL import Image
        bad = []
        for img in contents["images"]:
            p = icon_dir / img["filename"]
            if not p.is_file():
                bad.append(f"{img['filename']} missing")
                continue
            pts = float(img["size"].split("x")[0])
            scale = int(img["scale"].rstrip("x"))
            expect = int(round(pts * scale))
            with Image.open(p) as im:
                if im.size != (expect, expect):
                    bad.append(f"{img['filename']} is {im.size}, expected {expect}x{expect}")
        check("all icon PNGs exist at declared pixel sizes", not bad, "; ".join(bad) if bad else "")
    except Exception as e:  # noqa: BLE001
        check("AppIcon contents/icons", False, str(e))

    print(f"\n{len(PASSES)} passed, {len(FAILURES)} failed.")
    if FAILURES:
        print("FAILURES:")
        for f in FAILURES:
            print(f"  - {f}")
        return 1
    print("All offline checks passed. NOTE: this does NOT verify the Xcode build —")
    print("that needs a Mac (no xcodebuild/swiftc on this VM).")
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Render the README screenshots out of prototype.html.

Why a script: the images in ../assets are generated, not hand-made. Anyone who
changes prototype.html (or the real UI it mirrors) has to regenerate them, and
"headless Chrome + autocrop" is exactly the kind of recipe that silently rots if
it only lives in someone's shell history. Run this file instead of retyping it.

    python3 prototype/render.py                 # rebuild every image
    python3 prototype/render.py --only menu     # rebuild one panel
    python3 prototype/render.py --lang en       # one language only
    python3 prototype/render.py --check         # render and diff against assets
    python3 prototype/render.py --scale 4 --out /tmp/promo   # bigger, elsewhere

Panels and their asset names come from PANELS below. The mapping is one-way:
asset names are what README.md links to, so rename a panel only together with
the references in README.md / README.zh.md / README.zh-TW.md / assets/README.md.
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
PROTOTYPE = ROOT / "prototype" / "prototype.html"
ASSETS = ROOT / "assets"

CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
]

# panel id in prototype.html -> asset basename in ../assets
PANELS = [
    ("states", "01-states"),
    ("menu", "02-menu"),
    ("delete", "03-delete"),
    ("row", "04-row"),
    ("hover", "05-hover"),
    ("bulk", "06-bulk"),
    ("plugin", "07-plugin"),
    ("settings", "08-settings"),
]

# Both languages are rendered from the same panel: ?lang= swaps the text only.
LANGS = ["zh", "en"]

# The page is mostly empty space around the one visible panel; anything within
# this distance of the corner pixel counts as background and gets cropped away.
BG_TOLERANCE = 8
PAD = 30


def find_chrome() -> str:
    for candidate in CHROME_CANDIDATES:
        if Path(candidate).exists():
            return candidate
    found = shutil.which("google-chrome") or shutil.which("chromium")
    if found:
        return found
    sys.exit("找不到 Chrome/Chromium；用 PATH 里的 google-chrome 或改 CHROME_CANDIDATES")


def shoot(chrome: str, panel: str, lang: str, scale: int, width: int, height: int, out: Path) -> None:
    url = f"file://{PROTOTYPE}?panel={panel}&bare=1&lang={lang}"
    cmd = [
        chrome,
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--no-first-run",
        "--no-default-browser-check",
        f"--force-device-scale-factor={scale}",
        f"--window-size={width},{height}",
        "--default-background-color=00000000",
        f"--screenshot={out}",
        url,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if not out.exists():
        sys.stderr.write(result.stdout + result.stderr)
        sys.exit(f"Chrome 没产出截图：panel={panel} lang={lang}")


def autocrop(path: Path) -> tuple[int, int]:
    image = Image.open(path).convert("RGBA")
    before = image.size
    background = image.getpixel((0, 0))
    # A flat background compares equal everywhere, leaving only the panel's own
    # pixels (borders, rounded corners, drop shadows) in the difference map.
    diff = ImageChops.difference(image.convert("RGB"), Image.new("RGB", image.size, background[:3]))
    box = diff.point(lambda value: 255 if value > BG_TOLERANCE else 0).getbbox()
    if box is None:
        return before
    left = max(box[0] - PAD, 0)
    top = max(box[1] - PAD, 0)
    right = min(box[2] + PAD, image.width)
    bottom = min(box[3] + PAD, image.height)
    cropped = image.crop((left, top, right, bottom))
    cropped.save(path)
    return cropped.size


def diff_against(path: Path, reference: Path) -> str:
    if not reference.exists():
        return "还没有这张图"
    new = Image.open(path).convert("RGB")
    old = Image.open(reference).convert("RGB")
    if new.size != old.size:
        return f"尺寸变了 {old.size[0]}x{old.size[1]} → {new.size[0]}x{new.size[1]}"
    diff = ImageChops.difference(new, old)
    pixels = list(diff.getdata())
    total = sum(sum(pixel) for pixel in pixels) / (len(pixels) * 3)
    return f"平均像素差 {total:.2f}/255"


def main() -> None:
    parser = argparse.ArgumentParser(description="从 prototype.html 渲染 README 截图")
    parser.add_argument("--only", help="只渲染这些面板，逗号分隔（states,menu,delete,row,hover,bulk,plugin,settings）")
    parser.add_argument("--lang", choices=LANGS, help="只渲染一种语言")
    parser.add_argument("--scale", type=int, default=3, help="设备像素比，默认 3")
    parser.add_argument("--width", type=int, default=1400, help="窗口宽度（CSS 像素）")
    parser.add_argument("--height", type=int, default=1400, help="窗口高度（CSS 像素）")
    parser.add_argument("--out", type=Path, default=ASSETS, help="输出目录，默认 ../assets")
    parser.add_argument("--check", action="store_true", help="渲染后跟现有文件比像素，不覆盖")
    args = parser.parse_args()

    wanted = PANELS
    if args.only:
        names = {name.strip() for name in args.only.split(",") if name.strip()}
        wanted = [row for row in PANELS if row[0] in names]
        missing = names - {row[0] for row in wanted}
        if missing:
            sys.exit(f"没有这些面板：{', '.join(sorted(missing))}")
    langs = [args.lang] if args.lang else LANGS

    chrome = find_chrome()
    args.out.mkdir(parents=True, exist_ok=True)
    print(f"Chrome: {chrome}")
    print(f"输出到: {args.out}（{args.scale}x，面板 {len(wanted)} 个 × 语言 {len(langs)} 种）")

    with tempfile.TemporaryDirectory() as tmp:
        for panel, basename in wanted:
            for lang in langs:
                target = args.out / f"{basename}.{lang}.png"
                shot = Path(tmp) / f"{basename}.{lang}.png"
                shoot(chrome, panel, lang, args.scale, args.width, args.height, shot)
                size = autocrop(shot)
                note = diff_against(shot, target) if args.check else ""
                if not args.check:
                    shutil.copyfile(shot, target)
                status = "对比" if args.check else "写入"
                print(f"  {status} {target.name:24s} {size[0]}x{size[1]}  {note}")


if __name__ == "__main__":
    main()

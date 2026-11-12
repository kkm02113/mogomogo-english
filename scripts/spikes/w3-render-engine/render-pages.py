"""Render self-authored spike PDFs and make contact sheets for visual review."""

import re
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw

root = Path(sys.argv[1] if len(sys.argv) > 1 else "outputs/w3-render-engine")
for pdf in sorted(root.glob("*.pdf")):
    prefix = root / pdf.stem
    page_pattern = re.compile(re.escape(pdf.stem) + r"-[0-9]+\.png")
    for old in root.glob(pdf.stem + "-*.png"):
        if page_pattern.fullmatch(old.name):
            old.unlink()
    subprocess.run(
        ["pdftoppm", "-r", "90", "-png", str(pdf), str(prefix)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    pages = sorted(
        (p for p in root.glob(pdf.stem + "-*.png") if page_pattern.fullmatch(p.name)),
        key=lambda p: int(p.stem.rsplit("-", 1)[1]),
    )
    sheet = Image.new("RGB", (660, 490 * ((len(pages) + 1) // 2)), "#e9eeeb")
    draw = ImageDraw.Draw(sheet)
    for index, page in enumerate(pages):
        with Image.open(page) as image:
            image.thumbnail((310, 445))
            x = 10 + (index % 2) * 330
            y = 25 + (index // 2) * 490
            sheet.paste(image, (x, y))
        draw.text((x, y - 17), f"{pdf.stem} / {index + 1}", fill="black")
    sheet.save(root / (pdf.stem + "-contact.png"))
    print(pdf.name, len(pages))

"""Create synthetic PDF contact sheets; numeric independent glyph-boundary checks only."""
import json
from pathlib import Path

import pdfplumber
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1] / 'outputs' / 'w3-implementation'
summary = []
prefixes = ('type-', 'mock28-', 'shared5-', 'worksheet-student', 'sixty-answer-key', 'custom-b4-')
for path in sorted(path for path in ROOT.glob('*.pdf') if path.name.startswith(prefixes)):
    with pdfplumber.open(path) as pdf:
        summary.append({
            'file': path.name,
            'pages': len(pdf.pages),
            'outsidePaperGlyphs': sum(
                char['x0'] < -1 or char['x1'] > page.width + 1
                or char['top'] < -1 or char['bottom'] > page.height + 1
                for page in pdf.pages for char in page.chars
            ),
        })
images = sorted(ROOT.glob('*.png'))
images = [path for path in images if path.name.startswith(prefixes)]
for start in range(0, len(images), 16):
    batch = images[start:start + 16]
    sheet = Image.new('RGB', (4 * 330, 4 * 500), 'white')
    draw = ImageDraw.Draw(sheet)
    for index, path in enumerate(batch):
        image = Image.open(path).convert('RGB')
        image.thumbnail((320, 460))
        x, y = (index % 4) * 330, (index // 4) * 500
        draw.text((x + 5, y + 5), path.stem, fill='black')
        sheet.paste(image, (x + 5, y + 30))
    sheet.save(ROOT / f'contact-sheet-{start // 16 + 1:02}.png')
(ROOT / 'independent-geometry.json').write_text(json.dumps(summary, indent=2) + '\n')
print(json.dumps({'pdfs': len(summary), 'pageImages': len(images),
                  'outsidePaperGlyphs': sum(row['outsidePaperGlyphs'] for row in summary)}))

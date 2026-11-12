"""Numeric inspection of self-authored spike PDFs, never private exams."""

import json
import re
import sys
from collections import Counter
from pathlib import Path

import pdfplumber

root = Path(sys.argv[1] if len(sys.argv) > 1 else "outputs/w3-render-engine")
rows = []
for path in sorted(root.glob("*.pdf")):
    with pdfplumber.open(path) as pdf:
        text = "\n".join(page.extract_text(layout=False) or "" for page in pdf.pages)
        expected = 6
        if path.stem.endswith("mock-28"):
            expected = 28
        elif path.stem.endswith("shared-5"):
            expected = 5
        anchors = [int(n) for n in re.findall(r"항목\s*(\d+)\s*:", text)]
        question_pages = {}
        outside, middle, group_pages = [], [], {}
        sizes, gaps, glyphs = Counter(), [], Counter()
        for number, page in enumerate(pdf.pages, 1):
            for anchor in re.findall(r"항목\s*(\d+)\s*:", page.extract_text() or ""):
                question_pages[int(anchor)] = number
            for char in page.chars:
                visible = bool(char.get("text", "").strip())
                outside_page = (
                    char["x0"] < 40
                    or char["x1"] > page.width - 40
                    or char["top"] < 12
                    or char["bottom"] > page.height - 12
                )
                if visible and outside_page:
                    outside.append(number)
                near_center = abs((char["x0"] + char["x1"]) / 2 - page.width / 2) < 8
                # Headers/footers can cross the center; inspect only the body band.
                if visible and near_center and 62 < char["top"] < page.height - 51:
                    middle.append(number)
                sizes[round(char.get("size", 0), 2)] += 1
                glyphs[char.get("text", "")] += 1
            for word in page.extract_words():
                if word["text"] in ("[41~42]", "[43~45]"):
                    group_pages[word["text"]] = number
            # Approximate first-column English body-leading sample.
            ys = sorted({
                round(char["top"], 1)
                for char in page.chars
                if char["text"].isascii()
                and char["text"].isalpha()
                and 45 < char["x0"] < page.width / 2 - 14
                and 70 < char["top"] < page.height - 60
                and 9 < char.get("size", 0) < 10
            })
            gaps.extend(
                round(b - a, 1) for a, b in zip(ys, ys[1:]) if 8 < b - a < 20
            )
        long_groups_kept = None
        if expected == 28:
            long_groups_kept = [
                len({question_pages.get(n) for n in members}) == 1
                for members in [[24, 25], [26, 27, 28]]
            ]
        rows.append({
            "file": path.name,
            "pages": len(pdf.pages),
            "bytes": path.stat().st_size,
            "questionAnchors": len(anchors),
            "missingQuestions": sorted(set(range(1, expected + 1)) - set(anchors)),
            "duplicateQuestions": sorted(
                n for n, count in Counter(anchors).items() if count > 1
            ),
            "outerMarginViolations": len(outside),
            "centerGutterCharacters": len(middle),
            "circledDigits": {c: glyphs[c] for c in "①②③④⑤"},
            "literalEscapingPresent": (
                "<b>plain</b>" in text and "#read(" in text if expected == 6 else None
            ),
            "groupInstructionPages": group_pages,
            "fontSizes": sizes.most_common(4),
            "questionPages": question_pages,
            "longGroupsKeptOnPage": long_groups_kept,
            "bodyLeadingSamples": Counter(gaps).most_common(4),
        })
(root / "inspection.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2))
print(json.dumps(rows, ensure_ascii=False, indent=2))

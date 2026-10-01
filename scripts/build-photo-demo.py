#!/usr/bin/env python3
"""Build the teacher/student demonstration documents from photo-demo-50.md."""

from __future__ import annotations

import re
from collections import Counter
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "photo-demo-50.md"
OUTPUT = ROOT / "deliverables"
FONT_KO = "AppleGothic"
FONT_EN = "AppleGothic"
CHOICE_MARKS = "①②③④⑤"


def parse():
    source = SOURCE.read_text()
    sections = []
    for section in re.split(r"(?=^## 지문)", source, flags=re.M)[1:]:
        title = re.search(r"^## (.+)$", section, flags=re.M).group(1)
        intro, *raw_questions = re.split(r"(?=^### \d+\.)", section, flags=re.M)
        passage = intro.split("\n", 1)[1].strip()
        questions = []
        for raw in raw_questions:
            match = re.search(r"^### (\d+)\. \[([^]]+)\] (.+)$", raw, flags=re.M)
            choices = re.findall(r"^([A-E])\. (.+)$", raw, flags=re.M)
            answer = re.search(r"^정답: ([A-E])$", raw, flags=re.M).group(1)
            explanation = re.search(r"^해설: (.+)$", raw, flags=re.M).group(1)
            evidence = re.search(r"^근거: (.+)$", raw, flags=re.M).group(1)
            questions.append({
                "number": int(match.group(1)),
                "type": match.group(2),
                "stem": match.group(3),
                "choices": [text for _, text in choices],
                "answer": answer,
                "explanation": explanation,
                "evidence": evidence,
            })
        sections.append({"title": title, "passage": passage, "questions": questions})
    numbers = [q["number"] for section in sections for q in section["questions"]]
    assert numbers == list(range(1, 51)), numbers
    assert len(sections) == 6
    assert all(len(q["choices"]) == 5 for s in sections for q in s["questions"])
    assert all(len(set(q["choices"])) == 5 for s in sections for q in s["questions"])
    assert Counter(q["answer"] for s in sections for q in s["questions"]) == Counter({x: 10 for x in "ABCDE"})
    return sections


def font(run, size=None, bold=None):
    run.font.name = FONT_EN
    fonts = run._element.get_or_add_rPr().get_or_add_rFonts()
    fonts.set(qn("w:ascii"), FONT_EN)
    fonts.set(qn("w:hAnsi"), FONT_EN)
    fonts.set(qn("w:eastAsia"), FONT_KO)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    run.font.color.rgb = RGBColor(0, 0, 0)
    return run


def base_document(title, subtitle):
    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.top_margin, sec.bottom_margin = Cm(1.9), Cm(1.8)
    sec.left_margin, sec.right_margin = Cm(2.1), Cm(2.1)

    normal = doc.styles["Normal"]
    normal.font.name = FONT_EN
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), FONT_KO)
    normal.font.size = Pt(9.6)
    normal.font.color.rgb = RGBColor(0, 0, 0)
    normal.paragraph_format.line_spacing = 1.18
    normal.paragraph_format.space_after = Pt(0)

    for style_name, size, before, after in (
        ("Title", 16, 0, 7),
        ("Heading 1", 11.5, 0, 6),
    ):
        style = doc.styles[style_name]
        style.font.name = FONT_EN
        style._element.rPr.rFonts.set(qn("w:eastAsia"), FONT_KO)
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = RGBColor(0, 0, 0)
        style.paragraph_format.space_before = Pt(before)
        style.paragraph_format.space_after = Pt(after)
        style.paragraph_format.keep_with_next = True
        if style_name == "Title":
            ppr = style._element.get_or_add_pPr()
            for border in ppr.findall(qn("w:pBdr")):
                ppr.remove(border)

    doc.add_paragraph(title, "Title")
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(12)
    font(p.add_run(subtitle), 9.2)

    footer = sec.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    font(footer.add_run("모고모고 시연 · "), 8)
    field = OxmlElement("w:fldSimple")
    field.set(qn("w:instr"), "PAGE")
    footer._p.append(field)
    return doc


def add_passage(doc, title, passage, start_new):
    heading = doc.add_paragraph(title, "Heading 1")
    heading.paragraph_format.page_break_before = start_new
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.3)
    p.paragraph_format.right_indent = Cm(0.3)
    p.paragraph_format.space_after = Pt(14)
    p.paragraph_format.line_spacing = 1.3
    p.paragraph_format.keep_together = True
    font(p.add_run(passage), 10.1)


def build_student(sections):
    doc = base_document(
        "사진 자료 기반 고2 영어 독해 50문항",
        "첨부 사진 6장의 핵심 내용을 바탕으로 새로 작성한 시연 문제지입니다. 각 문항에서 가장 적절한 답 하나를 고르세요.",
    )
    for section_idx, section in enumerate(sections):
        add_passage(doc, section["title"], section["passage"], section_idx > 0)
        for q in section["questions"]:
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(8)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.keep_with_next = True
            font(p.add_run(f'{q["number"]:02d}  {q["stem"]}'), 9.7, True)
            for i, option in enumerate(q["choices"]):
                p = doc.add_paragraph()
                p.paragraph_format.left_indent = Cm(0.65)
                p.paragraph_format.first_line_indent = Cm(-0.45)
                p.paragraph_format.space_after = Pt(2)
                p.paragraph_format.keep_with_next = i < 4
                font(p.add_run(f"{CHOICE_MARKS[i]}  {option}"), 9.35)
    path = OUTPUT / "mogomogo-photo-demo-50-student.docx"
    doc.save(path)
    return path


def build_teacher(sections):
    doc = base_document(
        "사진 자료 기반 고2 영어 독해 정답과 해설",
        "50문항의 정답, 판단 이유, 지문 근거를 확인하는 교사용 시연 자료입니다. 배포 전 지문과 난도를 검토하세요.",
    )
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(12)
    font(p.add_run("정답 한눈에 보기"), 10.5, True)
    qs = [q for section in sections for q in section["questions"]]
    for start in range(0, 50, 10):
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.keep_together = True
        line = "    ".join(
            f'{q["number"]:02d} {CHOICE_MARKS[ord(q["answer"]) - 65]}'
            for q in qs[start : start + 10]
        )
        font(p.add_run(line), 9.3)
    for section in sections:
        add_passage(doc, section["title"], section["passage"], False)
        for q in section["questions"]:
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(8)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.keep_with_next = True
            mark = CHOICE_MARKS[ord(q["answer"]) - 65]
            font(p.add_run(f'{q["number"]:02d}  {q["type"]}  정답 {mark}'), 9.8, True)
            p = doc.add_paragraph()
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.keep_with_next = True
            font(p.add_run("해설  " + q["explanation"]), 9.2)
            p = doc.add_paragraph()
            p.paragraph_format.space_after = Pt(4)
            font(p.add_run("근거  " + q["evidence"]), 8.8)
    path = OUTPUT / "mogomogo-photo-demo-50-teacher.docx"
    doc.save(path)
    return path


if __name__ == "__main__":
    OUTPUT.mkdir(exist_ok=True)
    sections = parse()
    for path in (build_student(sections), build_teacher(sections)):
        print(path)

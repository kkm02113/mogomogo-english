// Values enter Typst through a JSON shadow file, never through eval/string interpolation.
export function typstSource(document, profile) {
  const { page, columns } = profile;
  return `#let d = json("/document.json")
#set document(title: d.title, author: "모고모고 · W3 비교")
#set page(width: ${page.widthMm}mm, height: ${page.heightMm}mm,
  margin: (top: ${page.margin.top}mm, bottom: ${page.margin.bottom}mm, left: ${page.margin.left}mm, right: ${page.margin.right}mm),
  header: align(center, text(size: 9pt, d.header)),
  footer: context align(center, text(size: 8pt, counter(page).display("1 / 1", both: true))),
  background: place(top + center, dy: ${page.margin.top}mm, line(start: (0pt, 0pt), end: (0pt, ${page.heightMm - page.margin.top - page.margin.bottom}mm), stroke: ${columns.dividerPt}pt)),
)
#set text(font: ("NanumGothic", "Noto Sans Symbols"), size: ${profile.bodyPt}pt, lang: "ko", top-edge: .8em, bottom-edge: .2em)
#set par(justify: false, leading: ${profile.leadingPt - profile.bodyPt * 0.8}pt, spacing: 5pt)
#let rich(runs) = {
  for r in runs {
    if r.at("underline", default: false) { underline(stroke: .5pt, offset: 2pt, text(r.text)) } else { text(r.text) }
  }
}
#columns(2, gutter: ${columns.gapMm}mm)[
#for b in d.blocks {
  let count = b.paragraphs.map(p => p.runs.map(r => r.text.len()).sum()).sum()
  block(breakable: count > 1500, above: 0pt, below: ${profile.questionGapPt}pt)[
    #for p in b.paragraphs {
      let role = p.at("role", default: "body")
      let content = text(size: if role == "stem" { ${profile.stemPt}pt } else if role == "gloss" { 8pt } else { ${profile.bodyPt}pt }, rich(p.runs))
      if p.at("box", default: false) { block(width: 100%, inset: 5pt, stroke: .5pt, content) }
      else if role == "gloss" { align(right, content) }
      else { content }
      if role == "answer" { v(8pt) }
      parbreak()
    }
  ]
}
]
`;
}

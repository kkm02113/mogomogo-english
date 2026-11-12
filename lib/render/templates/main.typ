#let input = json("/input.json")
#let d = input.document
#let p = input.profile
#let m = p.metrics
#let continuing = state("continuing-block", false)
#let mm(v) = v * 1mm
#let pt(v) = v * 1pt
#let al(v) = if v == "left" { left } else if v == "right" { right } else { center }
#let header-line(line) = {
  let values = ("{학원명}": d.headerValues.academyName, "{학년}": d.headerValues.grade, "{과목}": d.headerValues.subject, "{회차}": d.headerValues.round, "{제목}": d.headerValues.title, "{쪽}": str(counter(page).get().first()))
  let value = line.template.replace(regex("\\{(학원명|학년|과목|회차|제목|쪽)\\}"), match => values.at(match.text))
  let content = text(size: pt(line.sizePt), value)
  let width = mm(p.page.widthMm - p.page.margin.left - p.page.margin.right)
  let measured = measure(content).width
  align(al(line.align), scale(x: 100% * calc.min(1.0, width / calc.max(measured, 1pt)), reflow: true, content))
}
#set document(title: d.title, author: "모고모고")
#set page(width: mm(p.page.widthMm), height: mm(p.page.heightMm), margin: (top: mm(p.page.margin.top), bottom: mm(p.page.margin.bottom), left: mm(p.page.margin.left), right: mm(p.page.margin.right)),
  header-ascent: mm(m.headerGapMm), footer-descent: mm(m.footerGapMm),
  header: context {
    for line in p.header.lines { header-line(line); parbreak() }
    if p.studentBox.show and input.variant == "student" {
      align(right, box(height: mm(m.studentBoxHeightMm), p.studentBox.fields.map(x => if x == "name" { "이름: __________" } else if x == "number" { "번호: ______" } else { "반: ______" }).join("  ")))
    }
    if p.header.rule { line(length: 100%, stroke: pt(m.boxStrokePt)) }
  },
  footer: context {
    if continuing.get() { place(left, text(size: pt(p.footer.sizePt), "다음 쪽에 계속")) }
    if p.footer.pageNumber != "none" {
      let label = if p.footer.pageNumber == "n/total" { counter(page).display("1 / 1", both: true) } else if p.footer.pageNumber == "- n -" { [#text("- ")#counter(page).display()#text(" -")] } else { counter(page).display() }
      align(al(p.footer.align), text(size: pt(p.footer.sizePt), label))
    }
  },
  background: if input.variant != "answer-key" and p.columns.count == 2 and p.columns.divider.show { place(top + center, dy: mm(p.page.margin.top), line(end: (0pt, mm(p.page.heightMm - p.page.margin.top - p.page.margin.bottom)), stroke: pt(p.columns.divider.widthPt))) } else { none },
)
#set text(font: (if p.type.body.family == "serif" { "NanumMyeongjo" } else { "NanumGothic" }, "Noto Sans Symbols"), size: pt(p.type.body.sizePt), lang: "ko", top-edge: .8em, bottom-edge: .2em)
#set par(leading: pt(p.type.body.leading - p.type.body.sizePt * .8), spacing: mm(m.paragraphGapMm))
#let break-long(value) = value.replace(regex("[^\\s]{24}"), match => match.text + "\u{200b}")
#let rich(runs) = {
  for r in runs {
    // Discretionary breaks keep arbitrary long URLs inside the column.
    let safe-text = break-long(r.text)
    let s = text(safe-text)
    if r.at("bold", default: false) { s = strong(s) }
    if r.at("underline", default: false) { s = underline(stroke: pt(m.underlineWidthPt), s) }
    if r.at("blank", default: false) { s = line(length: mm(m.blankLengthMm), stroke: pt(m.blankWidthPt)) }
    s
  }
}
#let para(item) = {
  let role = item.role
  let content = rich(item.runs)
  if role == "stem" {
    let num = str(item.number)
    let label = if p.type.number.format == "n." { num + "." } else if p.type.number.format == "n)" { num + ")" } else { "[" + num + "]" }
    let points = if item.at("points", default: none) == none or p.points.format == "none" { "" } else if p.points.format == "[n점]" { " [" + str(item.points) + "점]" } else { " (" + str(item.points) + "점)" }
    text(size: pt(p.type.number.sizePt), weight: if p.type.number.bold { "bold" } else { "regular" }, label + " ")
    text(size: pt(p.type.stem.sizePt), weight: if p.type.stem.bold { "bold" } else { "regular" }, content + text(points))
  } else if role == "answer" {
    line(length: 100%, stroke: pt(m.blankWidthPt)); v(mm(m.answerLineMm))
    line(length: 100%, stroke: pt(m.blankWidthPt))
  } else if (role == "given" and p.boxes.givenSentence) or (role == "summary" and p.boxes.summary) or (role == "group" and p.groupHeader.boxed) {
    block(width: 100%, inset: mm(m.boxInsetMm), stroke: pt(m.boxStrokePt), content)
  } else if role == "gloss" { align(al(p.gloss.align), text(size: pt(p.gloss.sizePt), content)) }
  else if role == "body" { set par(first-line-indent: (amount: mm(m.bodyIndentMm), all: true)); content }
  else { content }
}
#if input.variant == "answer-key" {
  let i = 0
  while i < d.answers.len() {
    if d.answers.at(i).answer.split("").len() - 2 <= p.choices.inlineMaxChars {
      let short = ()
      while i < d.answers.len() and d.answers.at(i).answer.split("").len() - 2 <= p.choices.inlineMaxChars {
        short.push(d.answers.at(i))
        i += 1
      }
      grid(columns: (1fr, 1fr, 1fr, 1fr, 1fr), gutter: mm(m.choiceGapMm), ..short.map(a => block(breakable: false, [#a.number. #a.answer])))
    } else {
      let answer = d.answers.at(i)
      [#answer.number. #break-long(answer.answer)]
      parbreak()
      i += 1
    }
  }
} else {
  columns(p.columns.count, gutter: mm(p.columns.gapMm))[
    #for b in d.blocks {
      let content = [
        #for (i, item) in b.paragraphs.enumerate() {
          if item.role == "choice" {
            if i == 0 or b.paragraphs.at(i - 1).role != "choice" {
              let choices = ()
              let n = i
              while n < b.paragraphs.len() and b.paragraphs.at(n).role == "choice" {
                choices.push(b.paragraphs.at(n))
                n += 1
              }
              if choices.all(x => x.runs.map(r => r.text.split("").len() - 2).sum() <= p.choices.inlineMaxChars) {
                for choice in choices { para(choice); h(mm(m.choiceGapMm)) }
                parbreak()
              } else {
                for choice in choices { para(choice); parbreak() }
              }
            }
          } else {
            if item.role == "stem" { block(sticky: true, para(item)) } else { para(item) }
            parbreak()
          }
        }
      ]
      context {
        let height = measure(block(width: 100%, content)).height
        let page-height = mm(p.page.heightMm - p.page.margin.top - p.page.margin.bottom)
        let oversized = height > page-height
        if oversized { continuing.update(true) }
        block(breakable: oversized or (b.group and not p.question.keepGroupOnPage), below: mm(p.question.gapMm), content)
        if oversized { continuing.update(false) }
      }
    }
  ]
}

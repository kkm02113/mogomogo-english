#import "school-layout.typ": school-flow
#let input = json("/input.json")
#let d = input.document
#let p = input.profile
#let m = p.metrics
#let school = d.at("school", default: false)
#let continuing = state("continuing-block", false)
#let mm(v) = v * 1mm
#let pt(v) = v * 1pt
#let al(v) = if v == "left" { left } else if v == "right" { right } else { center }
#let header-line(line) = {
  set text(size: pt(line.sizePt))
  let values = ("{학원명}": d.headerValues.academyName, "{학년}": d.headerValues.grade, "{과목}": d.headerValues.subject, "{회차}": d.headerValues.round, "{제목}": d.headerValues.title, "{쪽}": str(counter(page).get().first()))
  let value = line.template.replace(regex("\\{(학원명|학년|과목|회차|제목|쪽)\\}"), match => values.at(match.text))
  let content = text(size: pt(line.sizePt), top-edge: pt(line.sizePt * .8), bottom-edge: pt(line.sizePt * .2), value.replace(regex("\\s+"), " "))
  let width = mm(p.page.widthMm - p.page.margin.left - p.page.margin.right)
  let measured = measure(content).width
  align(al(line.align), scale(x: 100% * calc.min(1.0, width / calc.max(measured, 1pt)), reflow: true, content))
}
#set document(title: d.title, author: "모고모고")
#set page(width: mm(p.page.widthMm), height: mm(p.page.heightMm), margin: (top: mm(p.page.margin.top), bottom: mm(p.page.margin.bottom), left: mm(p.page.margin.left), right: mm(p.page.margin.right)),
  columns: if input.variant == "answer-key" { 1 } else { p.columns.count },
  header-ascent: mm(m.headerGapMm), footer-descent: mm(m.footerGapMm),
  header: context {
    set par(leading: 0pt, spacing: 0pt)
    stack(dir: ttb, spacing: 0pt, ..p.header.lines.map(line =>
      block(width: 100%, height: pt(line.sizePt * m.headerLineHeightRatio), above: 0pt, below: 0pt, header-line(line))))
    if p.studentBox.show and input.variant == "student" {
      align(right, box(height: mm(m.studentBoxHeightMm), p.studentBox.fields.map(x => if x == "name" { "이름: __________" } else if x == "number" { "번호: ______" } else { "반: ______" }).join("  ")))
    }
    if p.header.rule {
      let last-size = if p.studentBox.show and input.variant == "student" { p.type.body.sizePt } else if p.header.lines.len() > 0 { p.header.lines.last().sizePt } else { 0 }
      if last-size > 0 {
        v(pt(last-size * .2 + m.boxStrokePt / 2))
      }
      block(above: 0pt, below: 0pt, line(length: 100%, stroke: pt(m.boxStrokePt)))
    }
  },
  footer: context {
    set par(leading: 0pt, spacing: 0pt)
    if continuing.get() { place(if p.footer.align == "left" { right } else { left }, text(size: pt(p.footer.sizePt), "다음 쪽에 계속")) }
    if p.footer.pageNumber != "none" {
      let label = if p.footer.pageNumber == "n/total" { counter(page).display("1 / 1", both: true) } else if p.footer.pageNumber == "- n -" { [#text("- ")#counter(page).display()#text(" -")] } else { counter(page).display() }
      align(al(p.footer.align), text(size: pt(p.footer.sizePt), label))
    }
  },
  background: if input.variant != "answer-key" and p.columns.count == 2 and p.columns.divider.show { place(top + center, dy: mm(p.page.margin.top), line(end: (0pt, mm(p.page.heightMm - p.page.margin.top - p.page.margin.bottom)), stroke: pt(p.columns.divider.widthPt))) } else { none },
)
#set text(font: (if p.type.body.family == "serif" { "NanumMyeongjo" } else { "NanumGothic" }, "Noto Sans Symbols"), size: pt(p.type.body.sizePt), lang: "ko", top-edge: .8em, bottom-edge: .2em)
#set par(leading: pt(p.type.body.leading - p.type.body.sizePt * .8), spacing: mm(m.paragraphGapMm))
#set columns(gutter: mm(p.columns.gapMm))
#let page-width = mm(p.page.widthMm - p.page.margin.left - p.page.margin.right)
#let column-width = (page-width - mm((p.columns.count - 1) * p.columns.gapMm)) / p.columns.count
#let break-long(value, width: page-width) = context {
  for token in value.matches(regex("\\s+|\\S+")) {
    if measure(text(token.text)).width <= width {
      text(token.text)
    } else {
      // Hard line breaks preserve Unicode text; invisible Unicode separators can
      // lose Hangul during PDF text extraction in the pinned WASM compiler.
      linebreak()
      let chunk = ""
      for character in token.text.clusters() {
        if chunk != "" and measure(text(chunk + character)).width > width {
          text(chunk)
          linebreak()
          chunk = ""
        }
        chunk += character
      }
      text(chunk)
      linebreak()
    }
  }
}
#let rich(runs, width) = context {
  let tail = ""
  for r in runs {
    let cut = r.at("break", default: none)
    if cut != none {
      if cut == "line" { linebreak() } else { parbreak() }
      tail = ""
      continue
    }
    let prefix = r.text.match(regex("^\\S+"))
    if tail != "" and prefix != none and measure(text(tail + prefix.text)).width > width {
      linebreak()
      tail = ""
    }
    // Discretionary breaks keep arbitrary long URLs inside the column.
    let safe-text = break-long(r.text, width: width)
    let s = safe-text
    if r.at("bold", default: false) { s = strong(s) }
    if r.at("underline", default: false) { s = underline(stroke: pt(m.underlineWidthPt), s) }
    if r.at("blank", default: false) {
      s = if school { box(width: calc.min(mm(m.blankLengthMm), width), line(length: 100%, stroke: pt(m.blankWidthPt))) } else { line(length: mm(m.blankLengthMm), stroke: pt(m.blankWidthPt)) }
    }
    s
    if r.at("blank", default: false) { tail = "" }
    else if r.text.contains(regex("\\s")) {
      let suffix = r.text.match(regex("\\S+$"))
      tail = if suffix == none { "" } else { suffix.text }
    } else { tail += r.text }
  }
}
#let visual-text(value, width, weight: "regular") = {
  set text(weight: weight)
  break-long(value, width: width)
}
#let chart-bar(ratio, width) = {
  // The SVG receives only a computed width. Titles and labels remain PDF text.
  let bar = str(calc.round(1000 * ratio))
  let svg = (
    "<svg xmlns='http://www.w3.org/2000/svg' width='1000' height='85' viewBox='0 0 1000 85'>",
    "<rect width='1000' height='85' fill='#eeeeee'/>",
    "<rect width='" + bar + "' height='85' fill='#505050'/></svg>",
  ).join("")
  image(bytes(svg), width: width, format: "svg")
}
#let chart(data) = context {
  let gap = calc.min(mm(m.boxInsetMm), column-width / 20)
  let bar-width = column-width * .4
  let value-width = calc.min(column-width * .28, calc.max(..data.rows.map(row => measure(text(row.displayValue)).width)))
  let label-width = column-width - bar-width - value-width - 2 * gap
  let maximum = calc.max(..data.rows.map(row => row.value))
  align(center, visual-text(data.title, column-width, weight: "bold"))
  align(center, visual-text("(" + data.unit + ")", column-width))
  grid(
    columns: (label-width, bar-width, value-width),
    column-gutter: gap,
    row-gutter: gap / 2,
    align: (left + horizon, left + horizon, right + horizon),
    ..data.rows.map(row => (
      visual-text(row.label, label-width),
      chart-bar(if maximum == 0 { 0 } else { row.value / maximum }, bar-width),
      visual-text(row.displayValue, value-width),
    )).flatten(),
  )
}
#let notice-box(data) = {
  let inset = mm(m.boxInsetMm)
  let width = column-width - 2 * inset
  block(width: 100%, inset: inset, stroke: pt(m.boxStrokePt), {
    align(center, visual-text(data.title, width, weight: "bold"))
    for item in data.items {
      parbreak()
      visual-text(item.label + ": ", width, weight: "bold")
      visual-text(item.value, width)
    }
  })
}
#let para(item, width: column-width) = {
  let role = item.role
  if role == "chart" { return chart(item.data) }
  if role == "notice" { return notice-box(item.data) }
  if role == "stem" { set text(size: pt(p.type.stem.sizePt), weight: if p.type.stem.bold { "bold" } else { "regular" }) }
  if role == "gloss" { set text(size: pt(p.gloss.sizePt)) }
  let boxed = (role == "given" and p.boxes.givenSentence) or (role == "summary" and p.boxes.summary) or (role == "group" and p.groupHeader.boxed)
  let indent = if school { calc.min(mm(m.bodyIndentMm), width / 4) } else { mm(m.bodyIndentMm) }
  let inset = if boxed { mm(m.boxInsetMm * 2) } else if role == "stem" { pt(p.type.number.sizePt * 4) } else { indent }
  let content = rich(item.runs, calc.max(width - inset, 1pt))
  if role == "stem" {
    let num = str(item.number)
    let label = if p.type.number.format == "n." { num + "." } else if p.type.number.format == "n)" { num + ")" } else { "[" + num + "]" }
    let points = if item.at("points", default: none) == none or p.points.format == "none" { "" } else if p.points.format == "[n점]" { " [" + str(item.points) + "점]" } else { " (" + str(item.points) + "점)" }
    text(size: pt(p.type.number.sizePt), weight: if p.type.number.bold { "bold" } else { "regular" }, label + " ")
    text(size: pt(p.type.stem.sizePt), weight: if p.type.stem.bold { "bold" } else { "regular" }, content + if points == "" { [] } else { [ #box(text(points.trim()))] })
  } else if school and role == "choice" {
    context {
      let hanger = calc.min(width / 3, calc.max(indent, measure(text(item.choiceMarker)).width + mm(m.choiceGapMm)))
      par(hanging-indent: hanger, box(width: hanger, item.choiceMarker) + rich(item.runs, width - hanger))
    }
  } else if role == "answer" {
    let answer-lines = item.at("answerLines", default: none)
    if school or answer-lines != none { block(above: mm(m.choiceGapMm), below: mm(m.choiceGapMm), strong("답안")) }
    if answer-lines != 1 { line(length: 100%, stroke: pt(m.blankWidthPt)) }
    v(mm(m.answerLineMm))
    line(length: if answer-lines == 1 { calc.min(mm(m.blankLengthMm * 2), width) } else { 100% }, stroke: pt(m.blankWidthPt))
  } else if boxed {
    block(width: 100%, inset: mm(m.boxInsetMm), stroke: pt(m.boxStrokePt), content)
  } else if role == "gloss" { align(al(p.gloss.align), text(size: pt(p.gloss.sizePt), content)) }
  else if role == "body" { set par(first-line-indent: (amount: indent, all: true)); content }
  else { content }
}
#if input.variant == "answer-key" {
  context {
  let cell-width = (page-width - mm(m.choiceGapMm * (m.answerKeyColumns - 1))) / m.answerKeyColumns
  let fits-cell(answer) = answer.answer.clusters().len() <= p.choices.inlineMaxChars and measure([#answer.number. #answer.answer]).width <= cell-width
  let i = 0
  while i < d.answers.len() {
    if fits-cell(d.answers.at(i)) {
      let short = ()
      while i < d.answers.len() and fits-cell(d.answers.at(i)) {
        short.push(d.answers.at(i))
        i += 1
      }
      grid(columns: range(m.answerKeyColumns).map(_ => 1fr), gutter: mm(m.choiceGapMm), ..short.map(a => block(breakable: false, [#a.number. #a.answer])))
    } else {
      let answer = d.answers.at(i)
      [#answer.number. #break-long(answer.answer)]
      parbreak()
      i += 1
    }
  }
  }
} else if school {
  for b in d.blocks {
    school-flow(b.paragraphs, para, column-width, mm(p.page.heightMm - p.page.margin.top - p.page.margin.bottom), mm(p.question.gapMm), calc.min(mm(m.boxInsetMm * 2), column-width / 10), pt(m.boxStrokePt), continuing)
  }
} else {
    for b in d.blocks {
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
        let height = measure(content, width: column-width).height
        let page-height = mm(p.page.heightMm - p.page.margin.top - p.page.margin.bottom)
        let oversized = height > page-height
        if b.group and p.question.keepGroupOnPage and oversized and height <= page-height * p.columns.count {
          pagebreak(weak: true)
        }
        if oversized { continuing.update(true) }
        block(breakable: oversized or (b.group and not p.question.keepGroupOnPage), below: mm(p.question.gapMm), content)
        if oversized { continuing.update(false) }
      }
    }
}

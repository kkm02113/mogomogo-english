#let school-flow(items, para, column-width, page-height, gap, inset, stroke, continuing) = context {
  let starts = items.enumerate().filter(pair => pair.last().role == "stem").map(pair => pair.first())
  let content(items, width: column-width) = {
    for item in items {
      let paragraph = para(item, width: width)
      if item.role == "stem" { block(sticky: true, paragraph) } else { paragraph }
      parbreak()
    }
  }
  let height(body) = measure(body, width: column-width).height
  let place-unit(body) = {
    let oversized = height(body) > page-height
    if oversized { continuing.update(true) }
    block(width: 100%, breakable: oversized, above: 0pt, below: gap, body)
    if oversized { continuing.update(false) }
  }

  if starts.len() == 0 {
    place-unit(content(items))
  } else {
    let first = starts.first()
    let opening = if first > 0 {
      block(width: 100%, above: 0pt, below: gap, inset: inset, stroke: stroke, fill: luma(249), {
        let width = column-width - 2 * inset
        block(sticky: true, strong(para(items.first(), width: width)))
        content(items.slice(1, first), width: width)
      })
    }
    for (index, start) in starts.enumerate() {
      let end = starts.at(index + 1, default: items.len())
      let question = content(items.slice(start, end))
      if index == 0 and opening != none {
        let together = opening + question
        if height(together) <= page-height {
          place-unit(together)
        } else {
          place-unit(opening)
          place-unit(question)
        }
      } else {
        place-unit(question)
      }
    }
  }
}

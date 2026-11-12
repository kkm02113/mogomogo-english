import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
export async function renderPdfLib(document, profile, fontBytes, symbolBytes) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: false });
  const symbolFont = await doc.embedFont(symbolBytes, { subset: false });
  const fontFor = (text) => (/^[①②③④⑤]$/u.test(text) ? symbolFont : font);
  doc.setTitle(document.title);
  doc.setAuthor('모고모고 · W3 비교');
  const pt = (mm) => (mm * 72) / 25.4;
  const width = pt(profile.page.widthMm),
    height = pt(profile.page.heightMm);
  const left = pt(profile.page.margin.left),
    top = pt(profile.page.margin.top);
  const bottom = height - pt(profile.page.margin.bottom),
    gap = pt(profile.columns.gapMm);
  const columnWidth = (width - left - pt(profile.page.margin.right) - gap) / 2;
  let page,
    column = 0,
    y = top;
  const ink = rgb(0.08, 0.1, 0.09);
  function addPage() {
    page = doc.addPage([width, height]);
    column = 0;
    y = top;
    page.drawText(document.header, {
      font,
      size: 9,
      x: (width - font.widthOfTextAtSize(document.header, 9)) / 2,
      y: height - 36,
      color: ink,
    });
    page.drawLine({
      start: { x: width / 2, y: height - top },
      end: { x: width / 2, y: height - bottom },
      thickness: profile.columns.dividerPt,
      color: rgb(0.4, 0.4, 0.4),
    });
  }
  function nextColumn() {
    if (column === 0) {
      column = 1;
      y = top;
    } else addPage();
  }
  function layoutParagraph(p) {
    const size = p.role === 'stem' ? profile.stemPt : p.role === 'gloss' ? 8 : profile.bodyPt;
    const step = p.role === 'answer' ? 20 : profile.leadingPt;
    const pad = p.box ? 5 : 0;
    const max = columnWidth - 2 * pad;
    const lines = [];
    let current = [],
      used = 0;
    const flush = () => {
      lines.push(current);
      current = [];
      used = 0;
    };
    const push = (text, underline) => {
      const selected = fontFor(text);
      const w = selected.widthOfTextAtSize(text, size);
      current.push({ text, underline, x: used, width: w, font: selected });
      used += w;
    };
    for (const run of p.runs)
      for (const token of run.text
        .replaceAll('\u00a0', ' ')
        .match(/\n|[^\S\n]+|[A-Za-z0-9'";:,./<>#()=-]+|./gu) || []) {
        if (token === '\n') {
          flush();
          continue;
        }
        const w = fontFor(token).widthOfTextAtSize(token, size);
        if (used + w > max && used > 0) flush();
        if (w > max) {
          for (const char of token) {
            if (used + font.widthOfTextAtSize(char, size) > max) flush();
            push(char, run.underline);
          }
        } else push(token, run.underline);
      }
    if (current.length) flush();
    const gap = p.role === 'choice' ? 2 : 5;
    return {
      lines,
      size,
      step,
      pad,
      gap,
      height: lines.length * step + pad * 2 + gap,
      box: p.box,
      align: p.role === 'gloss' ? 'right' : 'left',
    };
  }
  addPage();
  for (const block of document.blocks) {
    const paragraphs = block.paragraphs.map(layoutParagraph);
    const needed = paragraphs.reduce((sum, p) => sum + p.height, 0) + profile.questionGapPt;
    if (needed <= bottom - top && y + needed > bottom) nextColumn();
    for (const p of paragraphs) {
      if (y + p.height > bottom && p.height <= bottom - top) nextColumn();
      const x = left + column * (columnWidth + gap);
      let boxStart = y;
      y += p.pad;
      for (const line of p.lines) {
        if (y + p.step > bottom) {
          nextColumn();
          boxStart = y;
        }
        const usedWidth = line.at(-1) ? line.at(-1).x + line.at(-1).width : 0;
        const lineX =
          left +
          column * (columnWidth + gap) +
          p.pad +
          (p.align === 'right' ? columnWidth - 2 * p.pad - usedWidth : 0);
        for (const token of line) {
          page.drawText(token.text, {
            font: token.font,
            size: p.size,
            x: lineX + token.x,
            y: height - y - p.size,
            color: ink,
          });
          if (token.underline)
            page.drawLine({
              start: { x: lineX + token.x, y: height - y - p.size - 1 },
              end: { x: lineX + token.x + token.width, y: height - y - p.size - 1 },
              thickness: 0.5,
              color: ink,
            });
        }
        y += p.step;
      }
      y += p.pad;
      if (p.box)
        page.drawRectangle({
          x,
          y: height - y,
          width: columnWidth,
          height: y - boxStart,
          borderWidth: 0.5,
          borderColor: ink,
        });
      y += p.gap;
    }
    y += profile.questionGapPt;
  }
  for (const [i, p] of doc.getPages().entries())
    p.drawText(`${i + 1} / ${doc.getPageCount()}`, {
      font,
      size: 8,
      x: width / 2 - 12,
      y: 26,
      color: ink,
    });
  return doc.save();
}

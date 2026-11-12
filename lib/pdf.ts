import { PDFDocument, rgb, type PDFPage, type PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { canExport, type Exam } from './exam.ts';
const printable = (value: string) =>
  value
    .replace(/[①②③④⑤]/g, (c) => '(' + ('①②③④⑤'.indexOf(c) + 1) + ')')
    .replace(/[–—]/g, '-')
    .replace(/→/g, '->')
    .replace(/\t/g, '    ');
function wrap(value: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  for (const paragraph of printable(value).split('\n')) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const token of paragraph.split(/(\s+)/u)) {
      if (font.widthOfTextAtSize(line + token, size) <= width) {
        line += token;
        continue;
      }
      if (line.trim()) {
        lines.push(line.trimEnd());
        line = '';
      }
      if (!token.trim()) continue;
      for (const char of token) {
        if (font.widthOfTextAtSize(line + char, size) > width && line) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
    }
    if (line.trim()) lines.push(line.trimEnd());
  }
  return lines;
}
export async function buildPdf(exam: Exam, answers: boolean, fontBytes: Uint8Array) {
  if (!canExport(exam)) throw new Error('모든 문항의 검토를 완료해 주세요.');
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: false });
  doc.setTitle(exam.title + (answers ? ' - 정답 및 해설' : ''));
  doc.setAuthor('모고모고');
  const width = 595.28,
    height = 841.89,
    left = 42,
    right = 42,
    bottom = 52;
  const textWidth = width - left - right;
  let page: PDFPage;
  let y = height - 53;
  const ink = rgb(0.13, 0.16, 0.14),
    gray = rgb(0.46, 0.5, 0.47);
  const addPage = () => {
    page = doc.addPage([width, height]);
    y = height - 53;
    page.drawText('고2 영어 · 모고모고' + (exam.sample ? ' · 예시 시험지' : ''), {
      x: left,
      y: height - 27,
      size: 8,
      font,
      color: gray,
    });
  };
  const drawLine = (line: string, size: number, step: number) => {
    if (y - step < bottom) addPage();
    if (line) page.drawText(line, { x: left, y: y - size, size, font, color: ink });
    y -= step;
  };
  const paragraph = (text: string, size = 10, step = 16, gap = 10) => {
    for (const line of wrap(text, font, size, textWidth)) drawLine(line, size, step);
    y -= gap;
  };
  addPage();
  paragraph(exam.title + (answers ? ' - 정답 및 해설' : ''), 19, 27, 15);
  if (!answers) {
    paragraph('학년: 2학년     반: ______     번호: ______     이름: ______________', 10, 17, 12);
    page!.drawLine({
      start: { x: left, y },
      end: { x: width - right, y },
      thickness: 0.6,
      color: rgb(0.8, 0.82, 0.8),
    });
    y -= 22;
  }
  for (const [i, q] of exam.questions.entries()) {
    const parts = answers
      ? [
          { text: `${q.number ?? i + 1}. ${q.prompt}`, size: 11, step: 18, gap: 10 },
          { text: `정답: ${q.answer}`, size: 10, step: 16, gap: 8 },
          { text: `해설: ${q.explanation}`, size: 10, step: 16, gap: 8 },
          { text: `근거: ${q.evidence}`, size: 10, step: 16, gap: 0 },
        ]
      : [
          { text: `${q.number ?? i + 1}. ${q.prompt}`, size: 11, step: 18, gap: 10 },
          { text: q.passage, size: 10, step: 16, gap: 12 },
          ...q.choices.map((c, j) => ({ text: `(${j + 1}) ${c}`, size: 10, step: 16, gap: 3 })),
          ...(!q.choices.length
            ? [
                {
                  text: '\n답: __________________________________________________\n______________________________________________________',
                  size: 10,
                  step: 20,
                  gap: 0,
                },
              ]
            : []),
        ];
    const needed =
      parts.reduce(
        (sum, p) => sum + wrap(p.text, font, p.size, textWidth).length * p.step + p.gap,
        0,
      ) + 24;
    // An ordinary question stays together. Very long questions continue with margins intact.
    if (y - needed < bottom && needed <= height - 53 - bottom) addPage();
    if (y - bottom < 65) addPage();
    for (const p of parts) paragraph(p.text, p.size, p.step, p.gap);
    y -= 24;
  }
  for (const [i, p] of doc.getPages().entries()) {
    const label = `${i + 1} / ${doc.getPageCount()}`;
    p.drawText(label, {
      x: (width - font.widthOfTextAtSize(label, 8)) / 2,
      y: 23,
      size: 8,
      font,
      color: gray,
    });
  }
  return doc.save();
}
export async function downloadPdf(exam: Exam, answers: boolean) {
  const response = await fetch('/fonts/NanumGothic-Regular.ttf');
  if (!response.ok) throw new Error('출력 글꼴을 불러오지 못했습니다.');
  const bytes = await buildPdf(exam, answers, new Uint8Array(await response.arrayBuffer()));
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download =
    exam.title.replace(/[\\/:*?"<>|]/g, '_') + (answers ? '_정답해설' : '_시험지') + '.pdf';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

import {
  fontExtents,
  fontFamilyCode,
  mode,
  point,
  readVectors,
  type Rectangle,
  type Segment,
} from './geometry.ts';

export type TextRun = {
  text: string;
  x: number;
  y: number;
  baseline: number;
  width: number;
  height: number;
  size: number;
  familyCode: number;
  boldCode: number | null;
  fontMetricsFallback?: boolean;
};
export type PdfLine = TextRun & { column: number; runs: TextRun[] };
export type TextPdfPage = {
  number: number;
  width: number;
  height: number;
  rotation: number;
  runs: TextRun[];
  lines: PdfLine[];
  segments: Segment[];
  rectangles: Rectangle[];
};
export type TextPdfDocument = { pages: TextPdfPage[] };

export function groupTextRuns(runs: TextRun[], width: number): PdfLine[] {
  const groups: { column: number; baseline: number; runs: TextRun[] }[] = [];
  for (const run of [...runs].sort((a, b) => a.baseline - b.baseline || a.x - b.x)) {
    const column =
      run.x < width / 2 && run.x + run.width > width / 2 ? 2 : Number(run.x >= width / 2);
    let group = groups.find(
      (group) =>
        group.column === column &&
        Math.abs(group.baseline - run.baseline) <=
          Math.max(run.size, ...group.runs.map((r) => r.size)) * 0.3,
    );
    if (!group) {
      group = { column, baseline: run.baseline, runs: [] };
      groups.push(group);
    }
    group.runs.push(run);
  }
  return groups
    .map((group) => {
      const ordered = group.runs.sort((a, b) => a.x - b.x);
      let text = '';
      for (const [index, run] of ordered.entries()) {
        const previous = ordered[index - 1];
        if (previous && run.x - previous.x - previous.width > run.size * 0.12 && !/\s$/.test(text))
          text += ' ';
        text += run.text;
      }
      const x = Math.min(...ordered.map((r) => r.x));
      const y = Math.min(...ordered.map((r) => r.y));
      return {
        text: text.trim(),
        x,
        y,
        baseline: group.baseline,
        width: Math.max(...ordered.map((r) => r.x + r.width)) - x,
        height: Math.max(...ordered.map((r) => r.y + r.height)) - y,
        size: mode(ordered.map((r) => r.size)) || 0,
        familyCode: mode(ordered.map((r) => r.familyCode)) || 0,
        boldCode: mode(ordered.flatMap((r) => (r.boldCode === null ? [] : [r.boldCode]))),
        column: group.column,
        runs: ordered,
      };
    })
    .sort((a, b) => a.column - b.column || a.y - b.y);
}

/** Raw text never leaves the in-memory analysis boundary; do not serialize this value. */
export async function readTextPdf(bytes: Uint8Array): Promise<TextPdfDocument> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({
    data: Uint8Array.from(bytes),
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });
  const pages: TextPdfPage[] = [];
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 100) throw new RangeError('PDF_PAGE_LIMIT');
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const operators = await page.getOperatorList();
      const runs: TextRun[] = [];
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const style = content.styles[item.fontName];
        const font = page.commonObjs.has(item.fontName)
          ? (page.commonObjs.get(item.fontName) as {
              name?: string;
              fallbackName?: string;
              bold?: boolean;
            })
          : null;
        const familyCode = fontFamilyCode(font?.name || '');
        const size = Math.hypot(item.transform[2], item.transform[3]) * page.userUnit;
        const origin = point(viewport.transform, item.transform[4], item.transform[5]);
        const { ascent, descent, fallback } = fontExtents(style?.ascent, style?.descent);
        const corners = [
          point(
            viewport.transform,
            item.transform[4],
            item.transform[5] + (ascent * size) / page.userUnit,
          ),
          point(
            viewport.transform,
            item.transform[4] + item.width,
            item.transform[5] + (descent * size) / page.userUnit,
          ),
        ];
        const x = Math.min(corners[0][0], corners[1][0]);
        const y = Math.min(corners[0][1], corners[1][1]);
        runs.push({
          text: item.str,
          x,
          y,
          baseline: origin[1],
          width: Math.abs(corners[1][0] - corners[0][0]),
          height: Math.abs(corners[1][1] - corners[0][1]),
          size,
          familyCode,
          boldCode: typeof font?.bold === 'boolean' ? Number(font.bold) : null,
          fontMetricsFallback: fallback,
        });
      }
      pages.push({
        number,
        width: viewport.width,
        height: viewport.height,
        rotation: page.rotate,
        runs,
        lines: groupTextRuns(runs, viewport.width),
        ...readVectors(operators, pdfjs.OPS, viewport.transform),
      });
    }
    return { pages };
  } finally {
    await task.destroy();
  }
}

import {
  fontExtents,
  fontFamilyCode,
  mode,
  point,
  readVectors,
  type Rectangle,
  type Segment,
} from './geometry.ts';
import { loadServerPdfJs, serverPdfWasmUrl } from './pdfjs-server.ts';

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
  hasNonHorizontalText?: boolean;
  runs: TextRun[];
  lines: PdfLine[];
  segments: Segment[];
  rectangles: Rectangle[];
  largestRasterArea?: number;
};
export type TextPdfDocument = { pages: TextPdfPage[] };

export function groupTextRuns(
  runs: TextRun[],
  width: number,
  splitAt: number | null = width / 2,
): PdfLine[] {
  const groups: { column: number; baseline: number; runs: TextRun[] }[] = [];
  for (const run of [...runs].sort((a, b) => a.baseline - b.baseline || a.x - b.x)) {
    const column =
      splitAt === null
        ? 0
        : run.x < splitAt && run.x + run.width > splitAt
          ? 2
          : Number(run.x >= splitAt);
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
export async function readTextPdf(
  bytes: Uint8Array,
  options: {
    pages?: number;
    itemsPerPage?: number;
    operatorsPerPage?: number;
    inferFontWeight?: boolean;
  } = {},
): Promise<TextPdfDocument> {
  const pdfjs = await loadServerPdfJs();
  const task = pdfjs.getDocument({
    data: Uint8Array.from(bytes),
    wasmUrl: serverPdfWasmUrl(),
    useWorkerFetch: false,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });
  const pages: TextPdfPage[] = [];
  try {
    const pdf = await task.promise;
    if (pdf.numPages > (options.pages ?? 100)) throw new RangeError('PDF_PAGE_LIMIT');
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      if (options.itemsPerPage && content.items.length > options.itemsPerPage)
        throw new RangeError('PDF_COMPLEXITY_LIMIT');
      const operators = await page.getOperatorList();
      if (options.operatorsPerPage && operators.fnArray.length > options.operatorsPerPage)
        throw new RangeError('PDF_COMPLEXITY_LIMIT');
      const runs: TextRun[] = [];
      let hasNonHorizontalText = false;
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
        const [a, b, c, d, e, f] = item.transform;
        const size = (Math.abs(b) < 0.001 ? Math.abs(d) : Math.hypot(c, d)) * page.userUnit;
        const advanceScale = Math.hypot(a, b);
        // Horizontal italic shear changes glyph bounds, but retains readable line flow.
        if (Math.abs(b) > 0.001 || a <= 0 || d <= 0 || item.dir === 'ttb')
          hasNonHorizontalText = true;
        const origin = point(viewport.transform, e, f);
        const { ascent, descent, fallback } = fontExtents(style?.ascent, style?.descent);
        const corners = [0, item.width].flatMap((advance) =>
          [ascent, descent].map((height) =>
            point(
              viewport.transform,
              e + (advance * a) / (advanceScale || 1) + c * height,
              f + (advance * b) / (advanceScale || 1) + d * height,
            ),
          ),
        );
        const x = Math.min(...corners.map((corner) => corner[0]));
        const y = Math.min(...corners.map((corner) => corner[1]));
        runs.push({
          text: item.str,
          x,
          y,
          baseline: origin[1],
          width: Math.max(...corners.map((corner) => corner[0])) - x,
          height: Math.max(...corners.map((corner) => corner[1])) - y,
          size,
          familyCode,
          boldCode:
            options.inferFontWeight && /bold|black|heavy/i.test(font?.name ?? '')
              ? 1
              : typeof font?.bold === 'boolean'
                ? Number(font.bold)
                : options.inferFontWeight && /regular|normal|book|roman/i.test(font?.name ?? '')
                  ? 0
                  : null,
          fontMetricsFallback: fallback,
        });
      }
      pages.push({
        number,
        width: viewport.width,
        height: viewport.height,
        rotation: page.rotate,
        hasNonHorizontalText,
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

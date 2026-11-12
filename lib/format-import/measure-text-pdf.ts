import {
  layoutMetricKeys,
  layoutMeasurementSchema,
  type LayoutMeasurement,
  type LayoutValues,
} from '../calibration/schema.ts';
import { percentile, round } from '../calibration/statistics.ts';
import { mm, mode } from './geometry.ts';
import { countGlossEntries } from './gloss.ts';
import { readTextPdf, type PdfLine, type TextPdfDocument } from './text-pdf.ts';

const median = (values: number[]) => percentile(values, 50);
const numberOf = (line: PdfLine) => Number(line.text.match(/^\s*(\d{1,2})\./)?.[1]) || null;
const isGloss = (line: PdfLine) => countGlossEntries(line.text) > 0;
const hasEnglish = (line: PdfLine) =>
  /[A-Za-z]{2}/.test(line.text) && !/[가-힣]/.test(line.text) && !isGloss(line);
const groupHeader = (line: PdfLine) => line.text.match(/^\[\s*(\d{1,2})\s*[~～-]\s*(\d{1,2})\s*\]/);

/** Pure aggregate; arbitrary source text and original font names cannot enter the output schema. */
export function measureDocumentLayout(document: TextPdfDocument): LayoutMeasurement {
  const pages = document.pages;
  const values = Object.fromEntries(layoutMetricKeys.map((key) => [key, null])) as LayoutValues;
  const unmeasured: LayoutMeasurement['unmeasured'] = [
    'PHYSICAL_PRINT_SCALE',
    'LINE_ROLE_REVIEW',
    'CROSS_PAGE_FLOW_REVIEW',
    'POINTS_POSITION_REVIEW',
    'BOX_ROLE_REVIEW',
  ];
  values.pageWidthMm = median(pages.map((page) => mm(page.width)));
  values.pageHeightMm = median(pages.map((page) => mm(page.height)));
  values.pageSizeVariants = new Set(
    pages.map((page) => `${round(page.width, 2)}:${round(page.height, 2)}`),
  ).size;
  const textPages = pages.filter((page) => page.runs.length);
  if (pages.some((page) => page.runs.some((run) => run.fontMetricsFallback)))
    unmeasured.push('FONT_METRICS_FALLBACK');
  if (!textPages.length) unmeasured.push('NO_TEXT_LAYER');
  if (pages.some((page) => page.rotation !== 0)) unmeasured.push('ROTATED_TEXT_LAYOUT');
  if (pages.some((page) => page.hasNonHorizontalText)) unmeasured.push('TRANSFORMED_TEXT_LAYOUT');
  const margins = textPages.map((page) => ({
    left: Math.min(...page.runs.map((run) => run.x)),
    right: Math.max(0, page.width - Math.max(...page.runs.map((run) => run.x + run.width))),
    top: Math.min(...page.runs.map((run) => run.y)),
    bottom: Math.max(0, page.height - Math.max(...page.runs.map((run) => run.y + run.height))),
  }));
  for (const [field, key] of [
    ['marginLeftMm', 'left'],
    ['marginRightMm', 'right'],
    ['marginTopMm', 'top'],
    ['marginBottomMm', 'bottom'],
  ] as const)
    values[field] = median(margins.map((m) => mm(m[key])));
  if (
    !unmeasured.includes('ROTATED_TEXT_LAYOUT') &&
    !unmeasured.includes('TRANSFORMED_TEXT_LAYOUT')
  ) {
    const lines = pages.flatMap((page) =>
      page.lines
        .filter((line) => line.baseline > page.height * 0.14 && line.baseline < page.height * 0.95)
        .map((line) => ({ line, page })),
    );
    const bodies = lines.filter(
      ({ line }) => hasEnglish(line) && !numberOf(line) && !/^[①②③④⑤]/.test(line.text),
    );
    const bodyRuns = bodies.flatMap(({ line }) => line.runs);
    values.bodySizePt = mode(
      bodyRuns.flatMap((run) =>
        Array(Math.min(100, run.text.replace(/[^A-Za-z]/g, '').length)).fill(round(run.size, 2)),
      ),
    );
    values.bodyFamilyCode = mode(
      bodyRuns.filter((run) => run.familyCode > 0).map((run) => run.familyCode),
    );
    if (values.bodyFamilyCode === null && bodies.length) unmeasured.push('FONT_FAMILY_UNKNOWN');
    const stems = lines.filter(({ line }) => numberOf(line) !== null).map(({ line }) => line);
    values.stemSizePt = mode(stems.map((line) => line.size));
    values.numberSizePt = mode(
      stems.flatMap((line) =>
        line.runs.filter((run) => /^\s*\d{1,2}\./.test(run.text)).map((run) => run.size),
      ),
    );
    if (stems.length) values.numberFormatCode = 1;
    values.stemBoldCode = mode(
      stems.flatMap((line) => (line.boldCode === null ? [] : [line.boldCode])),
    );
    const leading: number[] = [],
      gaps: number[] = [],
      indents: number[] = [];
    const columnCounts: number[] = [],
      dividerWidths: number[] = [];
    const headerLines: PdfLine[] = [],
      footerLines: PdfLine[] = [];
    const glosses: { line: PdfLine; right: number }[] = [];
    for (const page of textPages) {
      const eligible = bodies.filter((item) => item.page === page).map((item) => item.line);
      const anchors = stems.filter((line) => page.lines.includes(line));
      const counts = [0, 1].map(
        (column) => anchors.filter((line) => line.column === column).length,
      );
      columnCounts.push(counts.every((count) => count > 0) ? 2 : 1);
      const left = eligible.filter((line) => line.column === 0),
        right = eligible.filter((line) => line.column === 1);
      if (left.length && right.length)
        gaps.push(
          Math.max(
            0,
            Math.min(...right.map((l) => l.x)) - Math.max(...left.map((l) => l.x + l.width)),
          ),
        );
      for (const column of [0, 1]) {
        const ordered = eligible
          .filter((line) => line.column === column)
          .sort((a, b) => a.baseline - b.baseline);
        for (let i = 1; i < ordered.length; i++) {
          const gap = ordered[i].baseline - ordered[i - 1].baseline;
          if (values.bodySizePt && gap > values.bodySizePt * 0.75 && gap < values.bodySizePt * 1.8)
            leading.push(gap);
        }
        const edge = mode(ordered.map((line) => line.x));
        if (edge !== null)
          for (const anchor of anchors.filter((line) => line.column === column)) {
            const first = ordered.find((line) => line.y > anchor.y);
            if (first) indents.push(Math.max(0, first.x - edge));
          }
      }
      dividerWidths.push(
        ...page.segments
          .filter(
            (segment) =>
              Math.abs(segment.x1 - segment.x2) < 0.5 &&
              Math.abs(segment.x1 - page.width / 2) < page.width * 0.07 &&
              Math.abs(segment.y2 - segment.y1) > page.height * 0.25,
          )
          .map((segment) => segment.widthPt),
      );
      headerLines.push(...page.lines.filter((line) => line.baseline < page.height * 0.14));
      footerLines.push(...page.lines.filter((line) => line.baseline > page.height * 0.95));
      for (const line of page.lines.filter(isGloss))
        glosses.push({
          line,
          right:
            line.column === 0
              ? Math.max(...left.map((l) => l.x + l.width), page.width * 0.47)
              : page.width - Math.min(...margins.map((m) => m.right)),
        });
    }
    if (textPages.length) values.columnCount = mode(columnCounts);
    values.columnGapMm = gaps.length ? mm(median(gaps)!) : null;
    values.dividerWidthPt = median(dividerWidths);
    values.bodyLeadingPt = median(leading);
    values.bodyIndentMm = indents.length ? mm(median(indents)!) : null;
    values.headerTopMm = headerLines.length
      ? mm(Math.min(...headerLines.map((line) => line.y)))
      : null;
    values.headerSizePt = mode(headerLines.map((line) => line.size));
    values.headerLineCount = headerLines.length
      ? round(headerLines.length / textPages.length, 3)
      : null;
    values.footerBottomMm = footerLines.length
      ? median(
          pages.flatMap((page) =>
            page.lines
              .filter((line) => line.baseline > page.height * 0.95)
              .map((line) => mm(Math.max(0, page.height - line.baseline))),
          ),
        )
      : null;
    values.footerSizePt = mode(footerLines.map((line) => line.size));
    values.glossSizePt = mode(glosses.map(({ line }) => line.size));
    values.glossRightAlignedRate = glosses.length
      ? round(
          glosses.filter(({ line, right }) => Math.abs(line.x + line.width - right) < 10).length /
            glosses.length,
        )
      : null;
    const choiceLines = lines
      .filter(({ line }) => /[①②③④⑤]/.test(line.text))
      .map(({ line }) => line);
    values.choiceMarkerCode = choiceLines.length ? 1 : null;
    values.choiceInlineRate = choiceLines.length
      ? round(
          choiceLines.filter((line) => (line.text.match(/[①②③④⑤]/g) || []).length > 1).length /
            choiceLines.length,
        )
      : null;
    values.pointsMarkCount = lines.reduce(
      (count, { line }) => count + (line.text.match(/\[\s*[23]\s*점\s*\]/g) || []).length,
      0,
    );
    values.boxCount = pages.reduce((count, page) => count + page.rectangles.length, 0);
    values.groupBoxCount = pages.reduce(
      (count, page) =>
        count +
        page.rectangles.filter((box) =>
          page.lines.some(
            (line) =>
              groupHeader(line) &&
              line.x >= box.x - 3 &&
              line.y >= box.y - 3 &&
              line.x + line.width <= box.x + box.width + 3 &&
              line.y + line.height <= box.y + box.height + 3,
          ),
        ).length,
      0,
    );
    values.horizontalRuleWidthPt = median(
      pages.flatMap((page) =>
        page.segments
          .filter((line) => Math.abs(line.y2 - line.y1) < 0.5 && Math.abs(line.x2 - line.x1) > 10)
          .map((line) => line.widthPt),
      ),
    );
    const groups = pages.flatMap((page) =>
      page.lines.flatMap((line) => {
        const match = groupHeader(line);
        if (!match) return [];
        const first = Number(match[1]),
          last = Number(match[2]);
        return [
          Array.from({ length: last - first + 1 }, (_, index) => first + index).every((number) =>
            page.lines.some((line) => numberOf(line) === number),
          )
            ? 1
            : 0,
        ];
      }),
    );
    values.groupsKeptOnPageRate = groups.length
      ? round(groups.reduce((a, b) => a + b, 0) / groups.length)
      : null;
  }
  return layoutMeasurementSchema.parse({
    pages: pages.length,
    textPages: textPages.length,
    values,
    unmeasured,
  });
}

export async function measureTextPdf(bytes: Uint8Array): Promise<LayoutMeasurement> {
  return measureDocumentLayout(await readTextPdf(bytes));
}

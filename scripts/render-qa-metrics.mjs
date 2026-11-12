import { readFile } from 'node:fs/promises';
export const round = (number) => Math.round(number * 100) / 100;
export const pt = (mm) => (mm * 72) / 25.4;

/** Stable actual PDF coordinates and text, without IDs, dates or binary metadata. */
export function semanticSnapshot(document) {
  return document.pages.map((page) => ({
    size: [round(page.width), round(page.height)],
    runs: page.runs.map((r) =>
      [r.text, r.x, r.y, r.baseline, r.width, r.size, r.familyCode, r.boldCode].map((v) =>
        typeof v === 'number' ? round(v) : v,
      ),
    ),
    lines: page.lines.map((l) => [l.text, round(l.x), round(l.baseline), l.column]),
    segments: page.segments.map((s) => Object.values(s).map(round)),
    rectangles: page.rectangles.map((r) => Object.values(r).map(round)),
  }));
}

export function geometry(document, profile, variant) {
  const violations = [];
  const edges = [];
  let columnOverflowRunCount = 0;
  for (const page of document.pages) {
    const left = pt(profile.page.margin.left),
      right = page.width - pt(profile.page.margin.right);
    // Header/footer intentionally occupy reserved margins; all glyphs must remain on paper.
    for (const run of page.runs) {
      if (
        profile.columns.count === 2 &&
        variant !== 'answer-key' &&
        run.y >= pt(profile.page.margin.top) - 1 &&
        run.y + run.height <= page.height - pt(profile.page.margin.bottom) + 1
      ) {
        const mid = page.width / 2,
          gap = pt(profile.columns.gapMm) / 2;
        if (
          (run.x < mid && run.x + run.width > mid - gap + 1) ||
          (run.x >= mid && run.x < mid + gap - 1)
        )
          columnOverflowRunCount++;
      }
      if (
        run.x < left - 1 ||
        run.x + run.width > right + 1 ||
        run.y < -1 ||
        run.y + run.height > page.height + 1
      )
        violations.push(page.number);
    }
    edges.push({
      page: page.number,
      leftPt: round(Math.min(...page.runs.map((r) => r.x))),
      rightPt: round(Math.max(...page.runs.map((r) => r.x + r.width))),
      topPt: round(Math.min(...page.runs.map((r) => r.y))),
      bottomPt: round(Math.max(...page.runs.map((r) => r.y + r.height))),
    });
  }
  return {
    overflowRunCount: violations.length,
    columnOverflowRunCount,
    overflowPages: [...new Set(violations)],
    edges,
  };
}

export async function w1Comparison(measured) {
  const spec = await readFile('docs/specs/mock-layout-measured.md', 'utf8');
  const direct = new Set([
    'bodySizePt',
    'stemSizePt',
    'numberSizePt',
    'bodyLeadingPt',
    'bodyIndentMm',
    'dividerWidthPt',
    'glossSizePt',
    'horizontalRuleWidthPt',
  ]);
  const categorical = new Set([
    'pageSizeVariants',
    'columnCount',
    'bodyFamilyCode',
    'numberFormatCode',
    'choiceMarkerCode',
  ]);
  return spec.split('\n').flatMap((line) => {
    const match = line.match(/^\|.*\((\w+)\)\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|$/);
    if (!match) return [];
    const [, key, ...raw] = match;
    const references = raw.map((v) => (Number.isFinite(Number(v)) ? Number(v) : null));
    const actual = measured.values[key] ?? null;
    const exact = categorical.has(key) && actual !== null && references.every((v) => v !== null);
    const comparable = direct.has(key) && actual !== null && references.every((v) => v !== null);
    const scale = key === 'bodyIndentMm' ? pt(1) : 1;
    const deltasPt = comparable ? references.map((v) => round(Math.abs(actual - v) * scale)) : null;
    return [
      {
        key,
        references,
        actual,
        deltasPt,
        status: exact
          ? references.every((v) => v === actual)
            ? 'category-matched'
            : 'category-mismatch'
          : comparable
            ? deltasPt.every((v) => v <= 1)
              ? 'within-1pt'
              : 'outside-1pt'
            : references.every((v) => v === null)
              ? 'reference-unmeasured'
              : 'not-comparable',
        reason: exact
          ? 'Categorical structure match, independent of physical print scale.'
          : comparable
            ? 'Direct PDF coordinate measurement; physical print scale remains unknown.'
            : 'Different paper/content or unresolved reference role; no equivalence claimed.',
      },
    ];
  });
}

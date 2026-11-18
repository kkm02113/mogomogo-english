import { defaultExamSettings } from '../domain/exam-v2.ts';
import { defaultLayoutProfile } from '../render/defaults.ts';
import { layoutProfileSchema, type LayoutProfile } from '../render/profile.ts';
import { mm } from './geometry.ts';
import { measureDocumentLayout } from './measure-text-pdf.ts';
import { importMedian, pageEvidence } from './layout-page-evidence.ts';
import { footerStyle, headerStyle, typeProfileFields } from './layout-profile-settings.ts';
import { questionEvidence } from './layout-question-evidence.ts';
import { readTextPdf, type TextPdfDocument, type TextPdfPage } from './text-pdf.ts';

const reviewThreshold = 0.7;
export const maxTextLayoutPdfBytes = 12 * 1024 * 1024;
const maxPages = 20;
type ImportError =
  | 'PDF_SIZE_LIMIT'
  | 'PDF_INVALID'
  | 'PDF_PAGE_LIMIT'
  | 'PDF_COMPLEXITY_LIMIT'
  | 'NO_TEXT_LAYER'
  | 'MIXED_TEXT_LAYER'
  | 'UNSUPPORTED_LAYOUT'
  | 'MIXED_PAGE_SIZE';

export class TextLayoutImportError extends Error {
  readonly code: ImportError;
  constructor(code: ImportError) {
    super(code);
    this.name = 'TextLayoutImportError';
    this.code = code;
  }
}

type ImportNotice = 'OFFICIAL_HEADER_REPLACED' | 'GEOMETRY_DEFAULTED' | 'SUITABILITY_REVIEW';

function hasTextLayer(page: TextPdfPage) {
  if (!page.runs.length) return false;
  if ((page.largestRasterArea ?? 0) < page.width * page.height * 0.5) return true;
  const bodyCharacters = page.runs
    .filter(({ baseline }) => baseline >= page.height * 0.15 && baseline <= page.height * 0.9)
    .reduce((sum, { text }) => sum + text.replace(/\s/g, '').length, 0);
  return bodyCharacters >= 30;
}

export function profileFromTextDocument(document: TextPdfDocument, analyzedAt: string) {
  const first = document.pages[0];
  const textPages = document.pages.filter(hasTextLayer).length;
  if (!first || textPages === 0) throw new TextLayoutImportError('NO_TEXT_LAYER');
  if (textPages !== document.pages.length) throw new TextLayoutImportError('MIXED_TEXT_LAYER');
  if (document.pages.some((page) => page.rotation || page.hasNonHorizontalText))
    throw new TextLayoutImportError('UNSUPPORTED_LAYOUT');
  if (
    document.pages.some(
      (page) => Math.abs(page.width - first.width) > 1 || Math.abs(page.height - first.height) > 1,
    )
  )
    throw new TextLayoutImportError('MIXED_PAGE_SIZE');

  const measured = document.pages.map((page) => pageEvidence(page));
  if (measured.some((page) => page.extraColumns))
    throw new TextLayoutImportError('UNSUPPORTED_LAYOUT');
  const columnEvidence = measured.some((p) => p.columns === 2)
    ? 2
    : measured.some((p) => p.columns === 1)
      ? 1
      : null;
  const columns = columnEvidence ?? 2;
  const pages = columns === 1 ? document.pages.map((page) => pageEvidence(page, true)) : measured;
  const question = questionEvidence(pages, columns);
  const aggregate = measureDocumentLayout(document).values;
  const widthMm = mm(first.width);
  const heightMm = mm(first.height);
  const fallback = defaultLayoutProfile(
    {
      ...defaultExamSettings,
      paper: Math.abs(widthMm - 257) <= 1 && Math.abs(heightMm - 364) <= 1 ? 'B4' : 'A4',
      columns,
    },
    columns === 1 ? 'worksheet' : 'mock',
  );
  const confidence: LayoutProfile['confidence'] = {};
  const notices: ImportNotice[] = [];
  const field = <T>(
    key: string,
    observed: T | null | undefined,
    score: number,
    defaultValue: T,
  ): T => {
    const exists =
      observed !== null &&
      observed !== undefined &&
      (typeof observed !== 'number' || Number.isFinite(observed));
    confidence[key] = exists ? score : 0;
    return exists && score >= reviewThreshold ? observed : defaultValue;
  };
  const median = (values: (number | null)[]) =>
    importMedian(values.flatMap((v) => (v === null ? [] : [v])));
  const headers = headerStyle(pages);
  const footer = footerStyle(pages, fallback.footer);
  const rules = pages.filter((p) => p.rule);
  const dividers = pages.filter((p) => p.divider);
  const headSeen = (key: 'rule' | 'divider', n: number) =>
    n >= Math.ceil(pages.length * 0.6) ? true : pages.some((p) => p[key]) ? null : false;
  const fields = pages.find((p) => p.studentFields.length)?.studentFields;
  const leftEstimates = pages.map((p) => p.leftMm);
  const rightEstimates = pages.map((p) => p.rightMm);
  const fieldsProfile = {
    ...fallback,
    page: {
      widthMm: field('page.widthMm', widthMm, 1, fallback.page.widthMm),
      heightMm: field('page.heightMm', heightMm, 1, fallback.page.heightMm),
      margin: {
        left: field(
          'page.margin.left',
          median(leftEstimates),
          rules.length ? 0.96 : 0.6,
          fallback.page.margin.left,
        ),
        right: field('page.margin.right', median(rightEstimates), 0.96, fallback.page.margin.right),
        top: field(
          'page.margin.top',
          median(pages.map((p) => p.topMm)),
          0.94,
          fallback.page.margin.top,
        ),
        bottom: field(
          'page.margin.bottom',
          median(pages.map((p) => p.bottomMm)),
          0.94,
          fallback.page.margin.bottom,
        ),
      },
    },
    columns: {
      count: field(
        'columns.count',
        columnEvidence,
        dividers.length ? 0.98 : pages.some((p) => p.anchors.length >= 2) ? 0.86 : 0.55,
        fallback.columns.count,
      ),
      gapMm: field(
        'columns.gapMm',
        columns === 2 ? median(pages.map((p) => p.gapMm)) : null,
        0.9,
        fallback.columns.gapMm,
      ),
      divider: {
        show: field(
          'columns.divider.show',
          columns === 2 ? headSeen('divider', dividers.length) : false,
          columnEvidence ? 0.9 : 0.5,
          fallback.columns.divider.show,
        ),
        widthPt: field(
          'columns.divider.widthPt',
          importMedian(dividers.map((p) => p.divider!.widthPt).filter((w) => w > 0)),
          0.95,
          fallback.columns.divider.widthPt,
        ),
      },
    },
    header: {
      lines: field(
        'header.lines',
        headers.lines,
        headers.repeated ? 0.92 : rules.length ? 0.75 : 0.55,
        fallback.header.lines,
      ),
      rule: field(
        'header.rule',
        headSeen('rule', rules.length),
        question.questions ? 0.85 : 0.5,
        fallback.header.rule,
      ),
    },
    footer: field('footer', footer, pages.length > 1 ? 0.9 : 0.75, fallback.footer),
    studentBox: field(
      'studentBox',
      fields
        ? { show: true, fields }
        : question.questions && pages.length > 1
          ? { show: false, fields: fallback.studentBox.fields }
          : null,
      0.82,
      fallback.studentBox,
    ),
    ...typeProfileFields(question, aggregate, fallback, field),
    confidence,
    source: { kind: 'text-pdf' as const, pages: pages.length, analyzedAt },
  };
  confidence['question.gapMm'] = 0;
  confidence['question.keepGroupOnPage'] = 0;
  confidence.metrics = 0;
  if (headers.official) notices.push('OFFICIAL_HEADER_REPLACED');
  const candidate = layoutProfileSchema.safeParse(fieldsProfile);
  let profile = candidate.success ? candidate.data : undefined;
  if (!profile) {
    notices.push('GEOMETRY_DEFAULTED');
    const neutralHeader = layoutProfileSchema.safeParse({
      ...fieldsProfile,
      header: { ...fieldsProfile.header, lines: fallback.header.lines },
      confidence: { ...confidence, 'header.lines': 0 },
    });
    if (neutralHeader.success) profile = neutralHeader.data;
    else {
      // Keep physical page dimensions if they fit the default content box.
      const safeBox = layoutProfileSchema.safeParse({
        ...fallback,
        page: { ...fieldsProfile.page, margin: fallback.page.margin },
      });
      for (const key of Object.keys(confidence))
        if (!/^(?:choices\.|points\.|groupHeader\.|boxes\.)/.test(key)) confidence[key] = 0;
      if (safeBox.success) {
        confidence['page.widthMm'] = 1;
        confidence['page.heightMm'] = 1;
      }
      profile = layoutProfileSchema.parse({
        ...fallback,
        page: safeBox.success ? safeBox.data.page : fallback.page,
        choices: fieldsProfile.choices,
        points: fieldsProfile.points,
        groupHeader: fieldsProfile.groupHeader,
        boxes: fieldsProfile.boxes,
        confidence,
        source: fieldsProfile.source,
      });
    }
  }
  const reviewFields = Object.keys(profile.confidence).filter(
    (key) => profile.confidence[key] < reviewThreshold,
  );
  if (reviewFields.length) notices.push('SUITABILITY_REVIEW');
  return { profile, reviewFields, notices, blueprint: question.blueprint };
}

export async function importTextPdfLayout(
  bytes: Uint8Array,
  { analyzedAt = new Date().toISOString() } = {},
) {
  if (!bytes.length || bytes.length > maxTextLayoutPdfBytes)
    throw new TextLayoutImportError('PDF_SIZE_LIMIT');
  if (!new TextDecoder().decode(bytes.subarray(0, 1024)).includes('%PDF-'))
    throw new TextLayoutImportError('PDF_INVALID');
  let document: TextPdfDocument;
  try {
    document = await readTextPdf(bytes, {
      pages: maxPages,
      itemsPerPage: 2500,
      operatorsPerPage: 20000,
      inferFontWeight: true,
    });
  } catch (error) {
    if (
      error instanceof RangeError &&
      (error.message === 'PDF_PAGE_LIMIT' || error.message === 'PDF_COMPLEXITY_LIMIT')
    )
      throw new TextLayoutImportError(error.message);
    throw new TextLayoutImportError('PDF_INVALID');
  }
  return profileFromTextDocument(document, analyzedAt);
}

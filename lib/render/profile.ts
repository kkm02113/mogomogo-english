import { z } from 'zod';

const mm = z.number().finite().nonnegative().max(1000);
const pt = z.number().finite().positive().max(100);
const align = z.enum(['left', 'center', 'right']);
const officialBrand = /교육청|평가원|전국\s*연합\s*학력\s*평가|EBSi|한국교육방송공사/i;
export const neutralPrintTextSchema = z.string().refine((text) => !officialBrand.test(text), {
  message: 'OFFICIAL_BRANDING_NOT_ALLOWED',
});
const templateSchema = neutralPrintTextSchema
  .pipe(z.string().max(500))
  .refine((text) => !/[{}]/.test(text.replace(/\{(?:학원명|학년|과목|회차|쪽|제목)\}/g, '')), {
    message: 'UNKNOWN_HEADER_PLACEHOLDER',
  });
export const defaultPrintMetrics = {
  answerKeyColumns: 5,
  bodyIndentMm: 3.8,
  underlineWidthPt: 0.36,
  blankWidthPt: 0.36,
  blankLengthMm: 24,
  boxInsetMm: 2,
  boxStrokePt: 0.36,
  answerLineMm: 10,
  headerLineHeightRatio: 1.2,
  headerGapMm: 4,
  footerGapMm: 4,
  paragraphGapMm: 2,
  choiceGapMm: 1,
  studentBoxHeightMm: 8,
};
const metricsSchema = z
  .object({
    answerKeyColumns: z.number().int().min(1).max(10).default(defaultPrintMetrics.answerKeyColumns),
    bodyIndentMm: mm.default(defaultPrintMetrics.bodyIndentMm),
    underlineWidthPt: pt.default(defaultPrintMetrics.underlineWidthPt),
    blankWidthPt: pt.default(defaultPrintMetrics.blankWidthPt),
    blankLengthMm: mm.positive().default(defaultPrintMetrics.blankLengthMm),
    boxInsetMm: mm.default(defaultPrintMetrics.boxInsetMm),
    boxStrokePt: pt.default(defaultPrintMetrics.boxStrokePt),
    answerLineMm: mm.positive().default(defaultPrintMetrics.answerLineMm),
    headerLineHeightRatio: z
      .number()
      .min(1.2)
      .max(3)
      .default(defaultPrintMetrics.headerLineHeightRatio),
    headerGapMm: mm.default(defaultPrintMetrics.headerGapMm),
    footerGapMm: mm.default(defaultPrintMetrics.footerGapMm),
    paragraphGapMm: mm.default(defaultPrintMetrics.paragraphGapMm),
    choiceGapMm: mm.default(defaultPrintMetrics.choiceGapMm),
    studentBoxHeightMm: mm.positive().default(defaultPrintMetrics.studentBoxHeightMm),
  })
  .strict();

export const layoutProfileSchema = z
  .object({
    version: z.literal(1),
    family: z.enum(['mock', 'worksheet']),
    page: z
      .object({
        widthMm: mm.positive(),
        heightMm: mm.positive(),
        margin: z.object({ top: mm, bottom: mm, left: mm, right: mm }).strict(),
      })
      .strict(),
    columns: z
      .object({
        count: z.union([z.literal(1), z.literal(2)]),
        gapMm: mm,
        divider: z.object({ show: z.boolean(), widthPt: pt }).strict(),
      })
      .strict(),
    header: z
      .object({
        lines: z.array(z.object({ align, template: templateSchema, sizePt: pt }).strict()).max(8),
        rule: z.boolean(),
      })
      .strict(),
    footer: z
      .object({
        pageNumber: z.enum(['n', 'n/total', '- n -', 'none']),
        align,
        sizePt: pt,
      })
      .strict(),
    studentBox: z
      .object({
        show: z.boolean(),
        fields: z
          .array(z.enum(['name', 'number', 'class']))
          .max(3)
          .refine((fields) => new Set(fields).size === fields.length),
      })
      .strict(),
    type: z
      .object({
        body: z.object({ family: z.enum(['serif', 'sans']), sizePt: pt, leading: pt }).strict(),
        stem: z.object({ sizePt: pt, bold: z.boolean() }).strict(),
        number: z
          .object({
            format: z.enum(['n.', 'n)', '[n]']),
            bold: z.boolean(),
            sizePt: pt.default(14),
          })
          .strict(),
      })
      .strict(),
    question: z.object({ gapMm: mm, keepGroupOnPage: z.boolean() }).strict(),
    choices: z
      .object({
        marker: z.enum(['circled', 'paren', 'alpha']),
        inlineMaxChars: z.number().int().min(0).max(1000),
      })
      .strict(),
    points: z
      .object({
        format: z.enum(['[n점]', '(n점)', 'none']),
        position: z.literal('stem-end'),
      })
      .strict(),
    groupHeader: z.object({ boxed: z.boolean() }).strict(),
    gloss: z.object({ align: z.enum(['left', 'right']), sizePt: pt }).strict(),
    boxes: z.object({ givenSentence: z.boolean(), summary: z.boolean() }).strict(),
    confidence: z.record(z.number().finite().min(0).max(1)),
    source: z
      .object({
        kind: z.enum(['text-pdf', 'scan-pdf', 'photo']),
        pages: z.number().int().min(0).max(10000),
        analyzedAt: z.string().datetime(),
      })
      .strict(),
    metrics: metricsSchema.default({}),
  })
  .strict()
  .superRefine((profile, ctx) => {
    const { page, columns, metrics } = profile;
    const width = page.widthMm - page.margin.left - page.margin.right;
    const columnWidth = (width - (columns.count - 1) * columns.gapMm) / columns.count;
    const height = page.heightMm - page.margin.top - page.margin.bottom;
    const header =
      (profile.header.lines.reduce((sum, line) => sum + line.sizePt, 0) *
        metrics.headerLineHeightRatio *
        25.4) /
        72 +
      (profile.header.rule
        ? ((Math.max(
            profile.header.lines.at(-1)?.sizePt ?? 0,
            profile.studentBox.show ? profile.type.body.sizePt : 0,
          ) *
            0.2 +
            metrics.boxStrokePt / 2) *
            25.4) /
          72
        : 0) +
      metrics.headerGapMm +
      (profile.studentBox.show ? metrics.studentBoxHeightMm : 0);
    const footer =
      profile.footer.pageNumber === 'none'
        ? 0
        : (profile.footer.sizePt * 25.4) / 72 + metrics.footerGapMm;
    if (columnWidth < 30 || height < 50 || header > page.margin.top || footer > page.margin.bottom)
      ctx.addIssue({ code: 'custom', message: 'INVALID_PAGE_GEOMETRY', path: ['page'] });
    if (profile.type.body.leading < profile.type.body.sizePt)
      ctx.addIssue({ code: 'custom', message: 'INVALID_BODY_LEADING', path: ['type', 'body'] });
    if (
      metrics.bodyIndentMm >= columnWidth ||
      metrics.boxInsetMm * 2 >= columnWidth ||
      metrics.blankLengthMm > columnWidth
    )
      ctx.addIssue({ code: 'custom', message: 'INVALID_CONTENT_GEOMETRY', path: ['metrics'] });
  });
export type LayoutProfile = z.infer<typeof layoutProfileSchema>;

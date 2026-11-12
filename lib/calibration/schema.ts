import { z } from 'zod';

const count = z.number().finite().int().nonnegative();
const value = z.number().finite().nonnegative();
const flag = z.union([z.literal(0), z.literal(1)]).nullable();

export const difficultyMetricsSchema = z
  .object({
    wordCount: count,
    sentenceCount: count,
    meanSentenceLength: value,
    outsideBasicVocabularyRatio: value.max(1).nullable(),
    glossCount: count,
    clauseMarkerCount: count,
    choiceLengthMean: value.nullable(),
    choiceLengthStdDev: value.nullable(),
    choiceLengthRange: value.nullable(),
    answerUniqueLongest: flag,
    answerUniqueFormat: flag,
  })
  .strict();

export type DifficultyMetrics = z.infer<typeof difficultyMetricsSchema>;
export const layoutMetricKeys = [
  'pageWidthMm',
  'pageHeightMm',
  'pageSizeVariants',
  'marginTopMm',
  'marginBottomMm',
  'marginLeftMm',
  'marginRightMm',
  'columnCount',
  'columnGapMm',
  'dividerWidthPt',
  'headerTopMm',
  'headerSizePt',
  'headerLineCount',
  'footerBottomMm',
  'footerSizePt',
  'bodySizePt',
  'bodyLeadingPt',
  'bodyIndentMm',
  'bodyFamilyCode',
  'stemSizePt',
  'stemBoldCode',
  'numberSizePt',
  'numberFormatCode',
  'pointsMarkCount',
  'pointsAfterStemRate',
  'choiceMarkerCode',
  'choiceInlineRate',
  'groupBoxCount',
  'givenBoxCount',
  'summaryBoxCount',
  'boxCount',
  'horizontalRuleWidthPt',
  'underlineWidthPt',
  'underlineLengthMm',
  'blankWidthPt',
  'blankLengthMm',
  'glossSizePt',
  'glossRightAlignedRate',
  'questionSplitCount',
  'groupsKeptOnPageRate',
] as const;
export type LayoutValues = Record<(typeof layoutMetricKeys)[number], number | null>;
const layoutShape = Object.fromEntries(
  layoutMetricKeys.map((key) => [key, value.nullable()]),
) as Record<(typeof layoutMetricKeys)[number], z.ZodNullable<z.ZodNumber>>;
export const layoutValuesSchema = z.object(layoutShape).strict();
export const layoutMeasurementSchema = z
  .object({
    pages: count.positive(),
    textPages: count,
    values: layoutValuesSchema,
    unmeasured: z.array(
      z.enum([
        'PHYSICAL_PRINT_SCALE',
        'LINE_ROLE_REVIEW',
        'CROSS_PAGE_FLOW_REVIEW',
        'FONT_FAMILY_UNKNOWN',
        'NO_TEXT_LAYER',
        'ROTATED_TEXT_LAYOUT',
        'TRANSFORMED_TEXT_LAYOUT',
        'POINTS_POSITION_REVIEW',
        'BOX_ROLE_REVIEW',
        'FONT_METRICS_FALLBACK',
      ]),
    ),
  })
  .strict();
export type LayoutMeasurement = z.infer<typeof layoutMeasurementSchema>;
export const difficultyMetricKeys = Object.keys(
  difficultyMetricsSchema.shape,
) as (keyof DifficultyMetrics)[];

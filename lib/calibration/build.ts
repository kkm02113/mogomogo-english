import { z } from 'zod';
import { measureDifficulty } from '../difficulty/metrics.ts';
import { difficultyMetricKeys, type DifficultyMetrics } from './schema.ts';
import { typeForNumber, type ReadingItem } from './reading-items.ts';
import { percentile } from './statistics.ts';

const count = z.number().finite().int().nonnegative();
const rangeSchema = z
  .object({
    count,
    p10: z.number().finite().nonnegative().nullable(),
    p90: z.number().finite().nonnegative().nullable(),
  })
  .strict()
  .refine((row) =>
    row.count === 0
      ? row.p10 === null && row.p90 === null
      : row.p10 !== null && row.p90 !== null && row.p10 <= row.p90,
  );
const metricsSchema = z
  .object(
    Object.fromEntries(difficultyMetricKeys.map((key) => [key, rangeSchema])) as Record<
      keyof DifficultyMetrics,
      typeof rangeSchema
    >,
  )
  .strict();
const typeSchema = z.enum([
  ...new Set(Array.from({ length: 28 }, (_, i) => typeForNumber(i + 18))),
] as [ReadingItem['typeId'], ...ReadingItem['typeId'][]]);
const rowShape = { typeId: typeSchema, sampleCount: count, metrics: metricsSchema };
export const calibrationSchema = z
  .object({
    version: z.literal(1),
    percentileCodes: z.tuple([z.literal(10), z.literal(90)]),
    interpolationCode: z.literal('linear'),
    sources: z.array(
      z
        .object({
          code: z.string().regex(/^r\d{2}$/),
          questionSha256: z.string().regex(/^[a-f0-9]{64}$/),
          answerSha256: z.string().regex(/^[a-f0-9]{64}$/),
          questionPages: count.positive(),
          answerPages: count.positive(),
          answerKeyCount: count.max(45),
          readingItems: count.max(28),
          completeChoices: count.max(28),
        })
        .strict(),
    ),
    byNumber: z.array(z.object({ number: count.min(18).max(45), ...rowShape }).strict()),
    byType: z.array(z.object(rowShape).strict()),
    unmeasuredCodes: z.array(
      z.enum([
        'VOCABULARY_NOT_APPROVED',
        'VISUAL_ITEM',
        'INLINE_CHOICES',
        'MISSING_PASSAGE',
        'MISSING_ANSWER',
      ]),
    ),
  })
  .strict();
export type Calibration = z.infer<typeof calibrationSchema>;
export type CalibrationSource = {
  code: string;
  questionSha256: string;
  answerSha256: string;
  questionPages: number;
  answerPages: number;
  answerKeyCount: number;
  items: ReadingItem[];
};
type Sample = { sourceCode: string; item: ReadingItem; metrics: DifficultyMetrics | null };

/** No passages, choices, answers, filenames or arbitrary metadata survive this boundary. */
export function buildCalibration(sources: CalibrationSource[]): Calibration {
  const ordered = [...sources].sort((a, b) => a.code.localeCompare(b.code));
  const samples: Sample[] = ordered.flatMap((source) =>
    [...source.items]
      .sort((a, b) => a.number - b.number)
      .map((item) => ({
        sourceCode: source.code,
        item,
        metrics: item.visualOnly || !item.passage.trim() ? null : measureDifficulty(item),
      })),
  );
  const aggregate = (rows: Sample[]) => ({
    sampleCount: rows.length,
    metrics: Object.fromEntries(
      difficultyMetricKeys.map((key) => {
        const values = rows.map((row) => row.metrics?.[key] ?? null);
        return [
          key,
          {
            count: values.filter((value) => value !== null).length,
            p10: percentile(values, 10),
            p90: percentile(values, 90),
          },
        ];
      }),
    ),
  });
  return calibrationSchema.parse({
    version: 1,
    percentileCodes: [10, 90],
    interpolationCode: 'linear',
    sources: ordered.map(({ items, ...source }) => ({
      ...source,
      readingItems: items.length,
      completeChoices: items.filter((item) => item.choices.length === 5).length,
    })),
    byNumber: Array.from({ length: 28 }, (_, index) => index + 18).map((number) => ({
      number,
      typeId: typeForNumber(number),
      ...aggregate(samples.filter((row) => row.item.number === number)),
    })),
    byType: [...new Set(samples.map((row) => row.item.typeId))].sort().map((typeId) => {
      const seen = new Set<string>();
      const rows = samples.filter((row) => {
        if (row.item.typeId !== typeId) return false;
        const key = `${row.sourceCode}:${row.item.sharedPassageKey}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return { typeId, ...aggregate(rows) };
    }),
    unmeasuredCodes: [
      'VOCABULARY_NOT_APPROVED',
      ...(samples.some((row) => row.item.visualOnly) ? ['VISUAL_ITEM'] : []),
      ...(samples.some((row) => row.item.choices.length !== 5) ? ['INLINE_CHOICES'] : []),
      ...(samples.some((row) => !row.item.passage.trim()) ? ['MISSING_PASSAGE'] : []),
      ...(samples.some((row) => row.item.choices.length === 5 && row.item.answer === undefined)
        ? ['MISSING_ANSWER']
        : []),
    ],
  });
}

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
export const difficultyMetricKeys = Object.keys(
  difficultyMetricsSchema.shape,
) as (keyof DifficultyMetrics)[];

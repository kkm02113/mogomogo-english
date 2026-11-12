import { z } from 'zod';
import { difficultyMetricsSchema } from '../calibration/schema.ts';
import { isOfficialEbsiUrl } from '../generation/official-sources.ts';
import { idSchema } from './annotations.ts';

export const difficultyLevelSchema = z.enum(['기본', '보통', '심화']);
const options = z
  .array(z.number().int().min(1).max(5))
  .max(5)
  .refine((items) => new Set(items).size === items.length);
const span = z
  .tuple([z.number().int().nonnegative(), z.number().int().positive()])
  .refine(([start, end]) => end > start);
export const solverVoteSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('choice'),
      chosen: z.number().int().min(1).max(5).nullable(),
      validOptions: options,
    })
    .strict(),
  z
    .object({
      kind: z.literal('brackets'),
      spans: z.array(span).max(100).nullable(),
      sentenceIntact: z.boolean(),
    })
    .strict(),
]);
export const verificationSchema = z
  .object({
    verdict: z.enum(['pass', 'review', 'fail']),
    votes: z.array(solverVoteSchema).max(3),
    agreed: z.boolean(),
    reasons: z.array(z.string().max(300)).max(5),
  })
  .strict();
export const questionVerdictSchema = verificationSchema.extend({
  index: z.number().int().min(0).max(59),
  questionId: idSchema,
});
export const provenanceSchema = z
  .object({
    origin: z.enum(['teacher', 'approved-reference', 'open-license', 'ai-draft']),
    documentId: z.string().uuid().optional(),
    page: z.number().int().positive().nullable().optional(),
    url: z.string().url().max(2000).optional(),
    license: z.string().min(1).max(300).optional(),
    model: z.string().max(120).optional(),
    seed: z.string().max(12000).optional(),
  })
  .strict();
export const generationSchema = z
  .object({
    model: z.string().max(120),
    generatedAt: z.string().datetime(),
    references: z
      .array(
        z
          .object({ documentId: z.string().uuid(), page: z.number().int().positive().nullable() })
          .strict(),
      )
      .max(60),
    webSources: z
      .array(
        z
          .object({
            title: z.string().min(1).max(180),
            url: z.string().url().refine(isOfficialEbsiUrl),
          })
          .strict(),
      )
      .max(4)
      .optional(),
  })
  .strict();
export const qualityWarningSchema = z
  .object({
    id: idSchema,
    questionId: idSchema,
    reason: z.string().min(1).max(1000),
    evidence: z.string().max(3000),
    acknowledgedAt: z.string().datetime().nullable(),
  })
  .strict();
export const difficultyInfoSchema = z
  .object({
    target: difficultyLevelSchema,
    metrics: difficultyMetricsSchema.optional(),
    warnings: z.array(z.string().max(300)).max(20).optional(),
  })
  .strict();
export const standardCodesSchema = z.array(z.string().min(1).max(120)).max(20);

import { z } from 'zod';

export const assessmentRubricSchema = z
  .array(
    z
      .object({
        points: z.number().int().min(1).max(3),
        criterion: z.string().trim().min(1).max(400),
      })
      .strict(),
  )
  .min(1)
  .max(3);

export const schoolWritingConstraintsSchema = z
  .object({
    wordRange: z
      .object({
        min: z.number().int().min(6).max(60),
        max: z.number().int().min(6).max(60),
      })
      .strict(),
    requiredWords: z
      .array(
        z
          .string()
          .trim()
          .regex(/^[a-zA-Z]+$/)
          .max(30),
      )
      .max(6),
  })
  .strict();

export type SchoolWritingConstraints = z.infer<typeof schoolWritingConstraintsSchema>;
const responseFormat = z.object({
  conditions: z.array(z.string().trim().min(1).max(300)).min(1).max(4),
  rubric: assessmentRubricSchema,
});

export const schoolAssessmentSchema = z.discriminatedUnion('kind', [
  responseFormat
    .extend({ kind: z.literal('short'), wordCount: z.number().int().min(1).max(5).optional() })
    .strict(),
  responseFormat
    .extend({
      kind: z.literal('written'),
      writingConstraints: schoolWritingConstraintsSchema.optional(),
    })
    .strict(),
]);

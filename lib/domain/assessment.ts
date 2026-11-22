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

export const schoolAssessmentSchema = z
  .object({
    kind: z.enum(['short', 'written']),
    conditions: z.array(z.string().trim().min(1).max(300)).min(1).max(4),
    rubric: assessmentRubricSchema,
  })
  .strict();

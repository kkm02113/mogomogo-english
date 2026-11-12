import { z } from 'zod';
import { legacyTypes } from '../question-types/common.ts';
import {
  generationSchema,
  difficultyLevelSchema,
  qualityWarningSchema,
  verificationSchema,
  questionVerdictSchema,
  provenanceSchema,
  standardCodesSchema,
  difficultyInfoSchema,
} from './metadata.ts';

const text = z
  .string()
  .min(1)
  .max(16000)
  .refine((value) => !!value.trim());
export const legacyQuestionInputSchema = z
  .object({
    id: z.string().uuid(),
    type: z.enum(legacyTypes),
    prompt: text,
    passage: text,
    choices: z.array(z.string().min(1).max(2000)).max(5),
    answer: text,
    explanation: text,
    evidence: text,
    reviewed: z.boolean(),
    number: z.number().int().min(1).max(999).optional(),
    points: z.union([z.literal(2), z.literal(3)]).optional(),
    standardCodes: standardCodesSchema.optional(),
    verification: verificationSchema.optional(),
    provenance: provenanceSchema.optional(),
    difficulty: difficultyInfoSchema.optional(),
    glosses: z
      .array(
        z
          .object({ term: z.string().min(1).max(200), meaning: z.string().min(1).max(1000) })
          .strict(),
      )
      .max(100)
      .optional(),
  })
  .strict();
export const legacyExamSchema = z
  .object({
    id: z.string().uuid(),
    title: z
      .string()
      .min(1)
      .max(100)
      .refine((value) => !!value.trim()),
    passage: z.string().max(12000),
    difficulty: difficultyLevelSchema,
    questions: z.array(legacyQuestionInputSchema).min(1).max(60),
    createdAt: z.string().datetime(),
    sample: z.boolean(),
    generation: generationSchema.optional(),
    qualityWarnings: z.array(qualityWarningSchema).max(600).optional(),
    verification: z.array(questionVerdictSchema).max(60).optional(),
    provenance: provenanceSchema.optional(),
  })
  .strict();
export type LegacyQuestionInput = z.infer<typeof legacyQuestionInputSchema>;
export type LegacyExamInput = z.infer<typeof legacyExamSchema>;

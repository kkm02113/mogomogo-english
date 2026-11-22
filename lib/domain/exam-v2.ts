import { z } from 'zod';
import { idSchema, segmentsSchema } from './annotations.ts';
import {
  difficultyLevelSchema,
  generationSchema,
  provenanceSchema,
  qualityWarningSchema,
  questionVerdictSchema,
} from './metadata.ts';
import { questionSchema } from '../question-types/index.ts';
import { validateExamGraph } from './exam-validation.ts';

export const defaultExamSettings = {
  academyName: '',
  grade: 2,
  round: 1,
  paper: 'A4',
  columns: 2,
  startNumber: 18,
  showPoints: true,
} as const;
export const examSettingsSchema = z
  .object({
    academyName: z.string().max(100),
    grade: z.number().int().min(1).max(3),
    round: z.number().int().min(1).max(999),
    paper: z.enum(['A4', 'B4']),
    columns: z.union([z.literal(1), z.literal(2)]),
    startNumber: z.number().int().min(1).max(999),
    showPoints: z.boolean(),
    layoutProfileId: z.string().uuid().optional(),
  })
  .strict();
export const passageSchema = z
  .object({ id: idSchema, segments: segmentsSchema, provenance: provenanceSchema.optional() })
  .strict();
export const groupSchema = z
  .object({
    id: idSchema,
    passageId: idSchema,
    questionIds: z.array(idSchema).min(1).max(60),
    instruction: z.string().min(1).max(16000),
  })
  .strict();
export const examV2ObjectSchema = z
  .object({
    schemaVersion: z.literal(2),
    id: z.string().uuid(),
    title: z
      .string()
      .min(1)
      .max(100)
      .refine((value) => !!value.trim()),
    settings: examSettingsSchema,
    passages: z.array(passageSchema).max(61),
    groups: z.array(groupSchema).max(60),
    questions: z.array(questionSchema).min(1).max(60),
    difficulty: difficultyLevelSchema,
    createdAt: z.string().datetime(),
    sample: z.boolean(),
    generation: generationSchema.optional(),
    qualityWarnings: z.array(qualityWarningSchema).max(600).optional(),
    verification: z.array(questionVerdictSchema).max(60).optional(),
    provenance: provenanceSchema.optional(),
    compatibility: z.object({ sourcePassageId: idSchema.nullable() }).strict().optional(),
  })
  .strict();
export type ExamV2 = z.infer<typeof examV2ObjectSchema>;
export type PassageV2 = z.infer<typeof passageSchema>;
export const examV2Schema = examV2ObjectSchema.superRefine(validateExamGraph);

export function canExportV2(input: unknown): boolean {
  const result = examV2Schema.safeParse(input);
  return (
    result.success &&
    result.data.questions.every((question) => question.reviewed) &&
    !(result.data.qualityWarnings || []).some((warning) => warning.acknowledgedAt === null)
  );
}

import { z } from 'zod';
import { isVisualQuestionType, type VisualQuestionData } from './visual-data.ts';
import {
  idSchema,
  segmentsSchema,
  partSchema,
  evidenceSchema,
  summaryDataSchema,
} from '../domain/annotations.ts';
import {
  difficultyInfoSchema,
  verificationSchema,
  standardCodesSchema,
  provenanceSchema,
} from '../domain/metadata.ts';

export const legacyTypes = ['order', 'grammar', 'topic', 'content', 'bracket', 'writing'] as const;
export const choiceSchema = z
  .string()
  .min(1)
  .max(2000)
  .refine((text) => !!text.trim());
export const questionBase = z
  .object({
    id: idSchema,
    typeId: z.string(),
    number: z.number().int().min(1).max(999).optional(),
    points: z.union([z.literal(2), z.literal(3)]),
    stem: z
      .string()
      .min(1)
      .max(16000)
      .refine((text) => !!text.trim()),
    passageId: idSchema.optional(),
    segments: segmentsSchema.optional(),
    given: z.string().min(1).max(16000).optional(),
    parts: z.array(partSchema).min(1).max(4).optional(),
    choices: z.array(choiceSchema).max(5),
    answer: z.union([z.number().int().min(1).max(5), z.string().min(1).max(16000)]),
    explanation: z
      .string()
      .min(1)
      .max(16000)
      .refine((text) => !!text.trim()),
    evidence: z.array(evidenceSchema).min(1).max(20),
    glosses: z
      .array(
        z
          .object({ term: z.string().min(1).max(200), meaning: z.string().min(1).max(1000) })
          .strict(),
      )
      .max(100)
      .optional(),
    data: summaryDataSchema.optional(),
    difficulty: difficultyInfoSchema.optional(),
    verification: verificationSchema.optional(),
    standardCodes: standardCodesSchema.optional(),
    provenance: provenanceSchema.optional(),
    reviewed: z.boolean(),
  })
  .strict();
type BaseQuestion = z.infer<typeof questionBase>;
export type CommonQuestion = Omit<BaseQuestion, 'data'> & {
  data?: BaseQuestion['data'] | VisualQuestionData;
};
export type Rule = (question: CommonQuestion, ctx: z.RefinementCtx) => void;
export const issue = (ctx: z.RefinementCtx, message: string, path: (string | number)[] = []) =>
  ctx.addIssue({ code: 'custom', message, path });
export function nativeQuestionSchema<const T extends string>(typeId: T) {
  return questionBase.extend({
    typeId: z.literal(typeId),
    choices: z.array(choiceSchema).length(5),
    answer: z.number().int().min(1).max(5),
  });
}
export function withRules(...rules: Rule[]): Rule {
  return (question, ctx) => {
    const visual = isVisualQuestionType(question.typeId);
    if (visual && (question.segments || question.given || question.parts))
      issue(ctx, 'UNEXPECTED_VISUAL_SOURCE');
    if (!visual && !question.passageId && !question.segments) issue(ctx, 'MISSING_PASSAGE');
    if (
      question.typeId !== 'legacy' &&
      !['order', 'long_order'].includes(question.typeId) &&
      question.segments &&
      !question.segments.some((segment) => !!segment.text.trim())
    )
      issue(ctx, 'EMPTY_PASSAGE', ['segments']);
    const keys = question.choices.map((choice) => {
      const normalized = choice.trim().toLowerCase();
      return question.typeId === 'legacy' ? normalized : normalized.replace(/\s+/g, ' ');
    });
    if (new Set(keys).size !== keys.length) issue(ctx, 'DUPLICATE_CHOICES', ['choices']);
    if (!visual && question.typeId !== 'summary' && question.data !== undefined)
      issue(ctx, 'UNEXPECTED_TYPE_DATA', ['data']);
    for (const rule of rules) rule(question, ctx);
  };
}
export function defineType<const T extends string, S extends z.ZodTypeAny>(
  id: T,
  label: string,
  stemTemplate: string,
  defaultPoints: 2 | 3,
  promptFragment: string,
  schema: S,
) {
  return { id, label, stemTemplate, defaultPoints, promptFragment, schema };
}

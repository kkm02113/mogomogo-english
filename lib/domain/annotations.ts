import { z } from 'zod';

export const idSchema = z.string().min(1).max(100);
const index = z.number().int().min(1).max(5);
export const markSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('circled'), index }).strict(),
  z
    .object({ kind: z.literal('letter'), index, letterCase: z.enum(['upper', 'lower']).optional() })
    .strict(),
  z.object({ kind: z.literal('slot'), index }).strict(),
]);
export const segmentSchema = z
  .object({
    text: z
      .string()
      .max(16000)
      .refine((text) => !/[①②③④⑤]|\([A-Ea-e]\)/.test(text)),
    mark: markSchema.optional(),
    style: z.enum(['underline', 'blank']).optional(),
  })
  .strict()
  .superRefine((segment, ctx) => {
    if (!segment.text.length && !segment.mark && segment.style !== 'blank')
      ctx.addIssue({ code: 'custom', message: 'EMPTY_SEGMENT' });
    if (segment.style === 'blank' && segment.text !== '')
      ctx.addIssue({ code: 'custom', message: 'BLANK_CONTAINS_TEXT' });
    if (segment.style === 'underline' && !segment.text.trim())
      ctx.addIssue({ code: 'custom', message: 'EMPTY_UNDERLINE' });
  });
export const segmentsSchema = z
  .array(segmentSchema)
  .min(1)
  .max(500)
  .refine((segments) => segments.reduce((sum, segment) => sum + segment.text.length, 0) <= 16000);
export type Segment = z.infer<typeof segmentSchema>;
export const evidenceSchema = z
  .object({
    quote: z
      .string()
      .min(1)
      .max(16000)
      .refine((text) => !!text.trim()),
    start: z.number().int().nonnegative().optional(),
    end: z.number().int().positive().optional(),
  })
  .strict()
  .refine(
    (item) =>
      (item.start === undefined && item.end === undefined) ||
      (item.start !== undefined && item.end !== undefined && item.end > item.start),
  );
export const partSchema = z
  .object({ label: z.enum(['A', 'B', 'C', 'D']), segments: segmentsSchema })
  .strict();
export const summaryDataSchema = z.object({ summary: segmentsSchema }).strict();

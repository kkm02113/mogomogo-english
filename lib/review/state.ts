import { z } from 'zod';
import { examSettingsSchema } from '../domain/exam-v2.ts';
import { layoutProfileSchema } from '../render/profile.ts';

const id = z.string().max(100);
export const reviewPrefsSchema = z
  .object({
    activeId: id.default(''),
    status: z.enum(['all', 'unreviewed', 'warnings', 'verification', 'modified']).default('all'),
    type: z.string().max(120).default('all'),
    passageId: id.default('all'),
    modifiedIds: z.array(id).max(150).default([]),
    selectedIds: z.array(id).max(150).default([]),
    editing: z.boolean().default(false),
  })
  .strict();
export type ReviewPrefs = z.infer<typeof reviewPrefsSchema>;
export const createReviewPrefs = (): ReviewPrefs => reviewPrefsSchema.parse({});
export const printPrefsSchema = z
  .object({
    settings: examSettingsSchema,
    profile: layoutProfileSchema,
    variant: z.enum(['student', 'answer-key', 'teacher']).default('student'),
  })
  .strict();
export type PrintPrefs = z.infer<typeof printPrefsSchema>;
export const workspaceUiSchema = z
  .object({
    review: z.record(z.string().uuid(), reviewPrefsSchema).default({}),
    print: z.record(z.string().uuid(), printPrefsSchema).default({}),
  })
  .strict();
export type WorkspaceUi = z.infer<typeof workspaceUiSchema>;
export const createWorkspaceUi = (): WorkspaceUi => ({ review: {}, print: {} });

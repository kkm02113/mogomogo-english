import { z } from 'zod';
import { isOfficialEbsiUrl } from '../generation/official-sources.ts';
import { mockSlots, wizardSteps } from './catalog.ts';

const id = z.string().min(1).max(120);
const sourceSchema = z
  .object({ title: z.string().min(1).max(180), url: z.string().url().refine(isOfficialEbsiUrl) })
  .strict();
export const mockPassageSchema = z
  .object({
    id,
    label: z.string().max(160),
    text: z.string().max(12000),
    sourceName: z.string().max(1000),
    webSources: z.array(sourceSchema).max(4),
  })
  .strict();
export const mockDraftSchema = z
  .object({
    version: z.literal(1),
    step: z.enum(wizardSteps),
    preset: z.enum(['full', 'hard', 'custom']),
    migratedLegacy: z.boolean().optional(),
    activePassageId: id,
    passages: z.array(mockPassageSchema).min(1).max(28),
    rows: z
      .array(
        z
          .object({
            number: z.number().int().min(18).max(45),
            enabled: z.boolean(),
            passageId: z.string().max(120),
            points: z.union([z.literal(2), z.literal(3)]),
          })
          .strict(),
      )
      .length(28),
    paper: z.enum(['A4', 'B4']),
    numbering: z.enum(['original', 'sequential']),
    result: z
      .object({
        examId: z.string().uuid(),
        expected: z.number().int().min(1).max(60),
        generated: z.number().int().min(1).max(60),
        failed: z.number().int().min(0).max(60),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((draft, ctx) => {
    const fail = () => ctx.addIssue({ code: 'custom', message: '구성표 초안을 확인해 주세요.' });
    const ids = new Set(draft.passages.map((passage) => passage.id));
    if (ids.size !== draft.passages.length || !ids.has(draft.activePassageId)) fail();
    if (new Set(draft.rows.map((row) => row.number)).size !== 28) fail();
    const groups = new Map<string, string>();
    for (const row of draft.rows) {
      const slot = mockSlots.find((item) => item.number === row.number)!;
      if (row.passageId && !ids.has(row.passageId)) fail();
      if (!slot.group) continue;
      if (groups.has(slot.group) && groups.get(slot.group) !== row.passageId) fail();
      groups.set(slot.group, row.passageId);
    }
  })
  .transform((draft) =>
    draft.preset === 'full' && draft.rows.some((row) => !row.enabled)
      ? { ...draft, preset: 'custom' as const }
      : draft,
  );
export type MockDraft = z.infer<typeof mockDraftSchema>;
export type MockPassage = z.infer<typeof mockPassageSchema>;
export type MockPreset = MockDraft['preset'];

export function createMockDraft(text = ''): MockDraft {
  return {
    version: 1,
    step: 'passages',
    preset: 'full',
    activePassageId: 'passage-1',
    passages: [{ id: 'passage-1', label: '지문 1', text, sourceName: '', webSources: [] }],
    rows: mockSlots.map((slot) => ({
      number: slot.number,
      enabled: true,
      passageId: 'passage-1',
      points: slot.points,
    })),
    paper: 'A4',
    numbering: 'original',
  };
}
export function applyPreset(draft: MockDraft, preset: MockPreset): MockDraft {
  return {
    ...draft,
    preset,
    migratedLegacy: false,
    rows: draft.rows.map((row) => {
      const slot = mockSlots.find((item) => item.number === row.number)!;
      return {
        ...row,
        enabled:
          preset === 'full' ||
          (preset === 'hard' && ['blank', 'order', 'insertion'].includes(slot.typeId)),
      };
    }),
  };
}
export function updateRowPassage(draft: MockDraft, number: number, passageId: string): MockDraft {
  if (passageId && !draft.passages.some((passage) => passage.id === passageId))
    throw new Error('연결할 지문을 확인해 주세요.');
  const target = mockSlots.find((slot) => slot.number === number);
  if (!target) return draft;
  return {
    ...draft,
    rows: draft.rows.map((row) => {
      const slot = mockSlots.find((item) => item.number === row.number)!;
      return row.number === number || (target.group && slot.group === target.group)
        ? { ...row, passageId }
        : row;
    }),
  };
}
export function removePassage(draft: MockDraft, id: string): MockDraft {
  if (draft.passages.length === 1) return draft;
  const passages = draft.passages.filter((passage) => passage.id !== id);
  return {
    ...draft,
    passages,
    activePassageId: draft.activePassageId === id ? passages[0].id : draft.activePassageId,
    rows: draft.rows.map((row) => (row.passageId === id ? { ...row, passageId: '' } : row)),
  };
}

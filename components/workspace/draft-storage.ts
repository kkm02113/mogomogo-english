import { z } from 'zod';
import { readExamDraft, type Exam } from '@/lib/exam';
import { mockDraftSchema } from '@/lib/mock-exam/draft';
import { workspaceUiSchema } from '@/lib/review/state';

export const formSchema = z.object({
  passage: z.string().max(12000),
  title: z.string().max(100),
  types: z.array(z.enum(['order', 'grammar', 'topic', 'content', 'bracket', 'writing'])).max(6),
  difficulty: z.enum(['기본', '보통', '심화']),
  count: z.enum(['3', '5', '10']),
  mock: mockDraftSchema.optional().catch(undefined),
  loginTarget: z.enum(['mock', 'review']).optional(),
  ui: workspaceUiSchema.optional().catch(undefined),
});
const snapshotSchema = z.object({
  version: z.literal(1),
  owner: z.string().nullable(),
  form: formSchema,
  passageFile: z.string().max(1000),
  webSources: z.array(z.object({ title: z.string(), url: z.string().url() })).max(50),
  exam: z.unknown(),
  examDrafts: z.record(z.unknown()).default({}),
  ui: workspaceUiSchema.optional().catch(undefined),
});
export type WorkspaceSnapshot = Omit<z.infer<typeof snapshotSchema>, 'exam' | 'examDrafts'> & {
  exam: Exam | null;
  examDrafts: Record<string, Exam>;
};
const storageKey = 'mogo_workspace_v1';

export function clearWorkspaceStorage() {
  for (const key of [storageKey, 'mogo_draft', 'mogo_form']) {
    try {
      sessionStorage.removeItem(key);
    } catch {}
  }
}

export function readWorkspaceStorage(owner: string | null) {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const value = snapshotSchema.parse(JSON.parse(raw));
    if (value.owner !== owner) {
      clearWorkspaceStorage();
      return null;
    }
    const examDrafts = Object.fromEntries(
      Object.entries(value.examDrafts).flatMap(([id, raw]) => {
        try {
          const exam = readExamDraft(raw);
          return exam.id === id ? [[id, exam]] : [];
        } catch {
          return [];
        }
      }),
    );
    return { ...value, exam: value.exam ? readExamDraft(value.exam) : null, examDrafts };
  } catch {
    clearWorkspaceStorage();
    return null;
  }
}

export function writeWorkspaceStorage(value: WorkspaceSnapshot) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function readLoginDraft() {
  try {
    const exam = sessionStorage.getItem('mogo_draft');
    const form = sessionStorage.getItem('mogo_form');
    sessionStorage.removeItem('mogo_draft');
    sessionStorage.removeItem('mogo_form');
    return {
      exam: exam ? readExamDraft(JSON.parse(exam)) : null,
      form: form ? formSchema.parse(JSON.parse(form)) : null,
    };
  } catch {
    return { exam: null, form: null };
  }
}

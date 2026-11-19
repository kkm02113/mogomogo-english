import { z } from 'zod';
import type {
  GenerationBackend,
  GenerationRequest,
  GenerationUnit,
  StyleReference,
} from '../contracts/generation.ts';
import { examV2Schema, type ExamV2 } from '../domain/exam-v2.ts';
import type { QuestionV2 } from '../question-types/index.ts';
import { isVisualQuestionType } from '../question-types/visual-data.ts';
import { questionEvidenceText } from '../domain/question-body.ts';
import { projectQuestion } from '../domain/question-view.ts';
import { checkQuestionEvidence } from './quality.ts';
import { verifyQuestion } from './verify/index.ts';
import type { GenerationTrace } from './scheduler.ts';

export type Warning = NonNullable<ExamV2['qualityWarnings']>[number];
export type UnitResult = { questions: QuestionV2[]; warnings: Warning[]; failed: boolean };
export function warning(questionId: string, reason: string): Warning {
  return {
    id: crypto.randomUUID(),
    questionId,
    reason: reason.slice(0, 1000),
    evidence: '',
    acknowledgedAt: null,
  };
}
export function examShell(request: GenerationRequest): ExamV2 {
  return {
    schemaVersion: 2,
    id: request.requestId,
    title: request.title,
    settings: request.settings,
    passages: request.passages,
    difficulty: request.difficulty,
    createdAt: new Date().toISOString(),
    sample: false,
    groups: [],
    questions: [],
  };
}
const critiqueSchema = z
  .object({
    warnings: z
      .array(
        z
          .object({
            questionId: z.string().optional(),
            reason: z.string().trim().min(1).max(1000),
            evidence: z.string().max(3000).optional(),
          })
          .strict(),
      )
      .max(30),
  })
  .strict();
export async function generateUnit(
  request: GenerationRequest,
  unit: GenerationUnit,
  attempt: number,
  avoidChoices: string[],
  backend: GenerationBackend,
  signal: AbortSignal,
  trace: (value: GenerationTrace) => void,
  styleReferences: StyleReference[] = [],
): Promise<UnitResult> {
  signal.throwIfAborted();
  const result = await backend.draft(
    {
      request,
      slots: unit.slots,
      attempt,
      avoidChoices,
      styleReferences: styleReferences.slice(0, 5).map((reference) => ({
        documentId: reference.documentId,
        page: reference.page,
        excerpt: reference.excerpt.slice(0, 2500),
      })),
    },
    { signal },
  );
  if (
    !Array.isArray(result.value) ||
    !result.value.length ||
    result.value.length > unit.slots.length
  )
    throw new Error('INVALID_DRAFT_COUNT');
  const questions = result.value.flatMap((raw, i) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
    const slot = unit.slots[i];
    const candidate = {
      ...raw,
      id: slot.id,
      typeId: slot.typeId,
      passageId: slot.passageId,
      number: slot.number,
      points: slot.points,
      reviewed: false,
      provenance: { origin: 'ai-draft', ...(result.model ? { model: result.model } : {}) },
    };
    for (const field of ['verification', 'difficulty', 'standardCodes', 'legacyType'])
      delete candidate[field];
    if (slot.legacyType) candidate.legacyType = slot.legacyType;
    const parsed = examV2Schema.safeParse({ ...examShell(request), questions: [candidate] });
    return parsed.success ? parsed.data.questions : [];
  });
  const warnings: Warning[] = [];
  await Promise.all(
    questions.map(async (question) => {
      const source = request.passages.find((p) => p.id === question.passageId)!;
      const view = projectQuestion(question, source, question.number!);
      const checks = checkQuestionEvidence(
        {
          ...view,
          type:
            question.typeId === 'legacy'
              ? question.legacyType
              : question.typeId === 'grammar'
                ? 'grammar'
                : 'topic',
        },
        isVisualQuestionType(question.typeId)
          ? questionEvidenceText(question)
          : source.segments.map((s) => s.text).join(''),
      );
      if (checks.length)
        warnings.push(warning(question.id, [...new Set(checks.map((w) => w.reason))].join(' ')));
      question.verification = await verifyQuestion({
        question,
        source,
        requestId: request.requestId,
        draftModel: result.model,
        backend,
        signal,
      });
      if (signal.aborted) return;
      try {
        if (!backend.critique) throw new Error('MISSING_CRITIQUE');
        const response = await backend.critique({ question, source }, { signal });
        const parsed = critiqueSchema.parse(response.value);
        if (parsed.warnings.some((w) => w.questionId && w.questionId !== question.id))
          throw new Error('WRONG_CRITIQUE_ID');
        if (parsed.warnings.length) {
          warnings.push(warning(question.id, parsed.warnings.map((w) => w.reason).join(' ')));
          if (question.verification.verdict === 'pass')
            question.verification = {
              ...question.verification,
              verdict: 'review',
              agreed: false,
              reasons: ['의미 검토 경고를 확인해 주세요.'],
            };
        }
      } catch {
        warnings.push(warning(question.id, '의미 검토 결과를 확인하지 못했습니다.'));
        if (question.verification.verdict !== 'fail')
          question.verification = {
            ...question.verification,
            verdict: 'review',
            agreed: false,
            reasons: ['의미 검토 결과를 확인하지 못했습니다.'],
          };
      }
      trace({
        type: 'verdict',
        questionId: question.id,
        verdict: question.verification.verdict,
        attempt,
      });
    }),
  );
  signal.throwIfAborted();
  return {
    questions,
    warnings,
    failed:
      questions.length < unit.slots.length ||
      questions.some((q) => q.verification?.verdict === 'fail'),
  };
}

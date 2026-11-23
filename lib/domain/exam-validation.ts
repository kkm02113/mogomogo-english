import type { z } from 'zod';
import type { ExamV2 } from './exam-v2.ts';
import { questionSchema } from '../question-types/index.ts';
import { isVisualQuestionType } from '../question-types/visual-data.ts';
import { schoolAssessmentModel } from '../school/assessment-kind.ts';
import { groundAssessmentEvidence } from '../school/assessment-validation.ts';
import { effectiveSegments, questionEvidenceText } from './question-body.ts';

export function validateExamGraph(exam: ExamV2, ctx: z.RefinementCtx) {
  const fail = (message: string, path: (string | number)[]) =>
    ctx.addIssue({ code: 'custom', message, path });
  const unique = (ids: string[], path: string) => {
    if (new Set(ids).size !== ids.length) fail('DUPLICATE_ID', [path]);
  };
  unique(
    exam.passages.map((p) => p.id),
    'passages',
  );
  unique(
    exam.questions.map((q) => q.id),
    'questions',
  );
  unique(
    exam.groups.map((g) => g.id),
    'groups',
  );
  unique(
    (exam.qualityWarnings || []).map((w) => w.id),
    'qualityWarnings',
  );
  unique(
    (exam.verification || []).map((v) => v.questionId),
    'verification',
  );
  const passages = new Map(exam.passages.map((p) => [p.id, p]));
  const questions = new Map(exam.questions.map((q) => [q.id, q]));
  const numbers = new Set<number>();
  exam.questions.forEach((question, index) => {
    const path = ['questions', index];
    if (question.passageId && !passages.has(question.passageId))
      fail('MISSING_PASSAGE', [...path, 'passageId']);
    const number = question.number ?? exam.settings.startNumber + index;
    if (numbers.has(number) || number > 999) fail('INVALID_QUESTION_NUMBER', [...path, 'number']);
    numbers.add(number);
    const passage = question.passageId ? passages.get(question.passageId) : undefined;
    if (!isVisualQuestionType(question.typeId) && !question.segments && passage) {
      const resolved = questionSchema.safeParse({
        ...question,
        segments: effectiveSegments(question, passage),
      });
      if (!resolved.success)
        for (const issue of resolved.error.issues)
          ctx.addIssue({ ...issue, path: [...path, ...issue.path] });
    }
    const text = questionEvidenceText(question, passage);
    if (
      question.provenance?.model === schoolAssessmentModel &&
      !groundAssessmentEvidence(
        effectiveSegments(question, passage),
        question.evidence.map(({ quote }) => quote),
      )
    )
      fail('INVALID_SCHOOL_ASSESSMENT_EVIDENCE', [...path, 'evidence']);
    question.evidence.forEach((evidence, evidenceIndex) => {
      if (
        evidence.start !== undefined &&
        evidence.end !== undefined &&
        (evidence.end > text.length || text.slice(evidence.start, evidence.end) !== evidence.quote)
      )
        fail('INVALID_EVIDENCE_SPAN', [...path, 'evidence', evidenceIndex]);
    });
  });
  const grouped = new Set<string>();
  exam.groups.forEach((group, index) => {
    if (!passages.has(group.passageId))
      fail('MISSING_GROUP_PASSAGE', ['groups', index, 'passageId']);
    for (const id of group.questionIds) {
      const question = questions.get(id);
      if (!question || question.passageId !== group.passageId || grouped.has(id))
        fail('INVALID_GROUP_MEMBERSHIP', ['groups', index, 'questionIds']);
      grouped.add(id);
    }
  });
  for (const [index, warning] of (exam.qualityWarnings || []).entries())
    if (!questions.has(warning.questionId))
      fail('MISSING_WARNING_QUESTION', ['qualityWarnings', index]);
  for (const [index, verdict] of (exam.verification || []).entries())
    if (exam.questions[verdict.index]?.id !== verdict.questionId)
      fail('INVALID_VERIFICATION_REFERENCE', ['verification', index]);
  if (exam.compatibility?.sourcePassageId && !passages.has(exam.compatibility.sourcePassageId))
    fail('MISSING_LEGACY_SOURCE', ['compatibility']);
}

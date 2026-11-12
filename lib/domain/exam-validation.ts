import type { z } from 'zod';
import type { ExamV2 } from './exam-v2.ts';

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
    const source = question.passageId
      ? passages.get(question.passageId)?.segments
      : question.segments;
    const text = (source || []).map((segment) => segment.text).join('');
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

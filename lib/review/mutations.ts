import type { Exam, Question } from '../exam.ts';
import type { ExamV2 } from '../domain/exam-v2.ts';
import { deletionReviewReason, editedQuestionReason, isSetWideWarning } from './warnings.ts';

export function editQuestion(exam: Exam, id: string, patch: Partial<Question>): Exam {
  const question = exam.questions.find((q) => q.id === id);
  if (!question) return exam;
  const changed = Object.keys(patch).some((key) => key !== 'reviewed');
  const warnings = (exam.qualityWarnings || []).map((w) =>
    w.questionId === id ? { ...w, acknowledgedAt: null } : w,
  );
  if (changed && !warnings.some((w) => w.questionId === id && w.reason === editedQuestionReason))
    warnings.push({
      id: crypto.randomUUID(),
      questionId: id,
      reason: editedQuestionReason,
      evidence: '',
      acknowledgedAt: null,
    });
  return {
    ...exam,
    questions: exam.questions.map((q) =>
      q.id === id ? { ...q, ...patch, reviewed: changed ? false : (patch.reviewed ?? false) } : q,
    ),
    qualityWarnings: warnings,
  };
}

export function deleteQuestions(exam: Exam, ids: string[]): Exam {
  const removed = new Set(ids);
  if (!ids.length || ids.some((id) => !exam.questions.some((q) => q.id === id)))
    throw new Error('삭제할 문항을 확인해 주세요.');
  const retained = exam.questions.flatMap((q, index) =>
    removed.has(q.id)
      ? []
      : [{ ...q, number: q.number ?? (exam.sourceV2?.settings.startNumber ?? 1) + index }],
  );
  if (!retained.length) throw new Error('시험지에는 문항이 하나 이상 필요합니다.');
  const warnings = (exam.qualityWarnings || []).flatMap((w) => {
    if (!removed.has(w.questionId))
      return [w.reason === deletionReviewReason ? { ...w, acknowledgedAt: null } : w];
    return isSetWideWarning(w) ? [{ ...w, questionId: retained[0].id, acknowledgedAt: null }] : [];
  });
  if (!warnings.some((w) => w.reason === deletionReviewReason))
    warnings.push({
      id: crypto.randomUUID(),
      questionId: retained[0].id,
      reason: deletionReviewReason,
      evidence: '',
      acknowledgedAt: null,
    });
  const verification = exam.verification
    ?.filter((v) => !removed.has(v.questionId))
    .map((v) => ({ ...v, index: retained.findIndex((q) => q.id === v.questionId) }));
  const source = exam.sourceV2;
  // Materialize numbers before removing array positions. Keep immutable source
  // snapshots in the view identical to the newly numbered canonical source.
  const sourceQuestions = source?.questions.flatMap((q, index) =>
    removed.has(q.id)
      ? []
      : [
          {
            ...q,
            number:
              exam.questions.find((view) => view.id === q.id)?.number ??
              q.number ??
              source.settings.startNumber + index,
          },
        ],
  );
  const byId = new Map(sourceQuestions?.map((q) => [q.id, q]));
  const questions = retained.map((q) =>
    q.sourceV2 && byId.has(q.id)
      ? { ...q, sourceV2: { ...q.sourceV2, question: byId.get(q.id)! } }
      : q,
  );
  const sourceV2: ExamV2 | undefined = source
    ? {
        ...source,
        questions: sourceQuestions!,
        groups: source.groups
          .map((g) => ({ ...g, questionIds: g.questionIds.filter((id) => !removed.has(id)) }))
          .filter((g) => g.questionIds.length),
        qualityWarnings: warnings,
        ...(source.verification
          ? {
              verification: source.verification
                .filter((v) => !removed.has(v.questionId))
                .map((v) => ({ ...v, index: questions.findIndex((q) => q.id === v.questionId) })),
            }
          : {}),
      }
    : undefined;
  return {
    ...exam,
    questions,
    qualityWarnings: warnings,
    ...(verification ? { verification } : {}),
    ...(sourceV2 ? { sourceV2 } : {}),
  };
}

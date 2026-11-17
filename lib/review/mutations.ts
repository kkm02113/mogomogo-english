import type { Exam } from '../exam.ts';
import type { ExamV2 } from '../domain/exam-v2.ts';

export function deleteQuestions(exam: Exam, ids: string[]): Exam {
  const removed = new Set(ids);
  if (!ids.length || ids.some((id) => !exam.questions.some((q) => q.id === id)))
    throw new Error('삭제할 문항을 확인해 주세요.');
  const questions = exam.questions.filter((q) => !removed.has(q.id));
  if (!questions.length) throw new Error('시험지에는 문항이 하나 이상 필요합니다.');
  const warnings = (exam.qualityWarnings || []).filter((w) => !removed.has(w.questionId));
  warnings.push({
    id: crypto.randomUUID(),
    questionId: questions[0].id,
    reason: '문항 삭제 후 남은 문항의 번호·누락·정답 분포를 다시 확인해 주세요.',
    evidence: '',
    acknowledgedAt: null,
  });
  const verification = exam.verification
    ?.filter((v) => !removed.has(v.questionId))
    .map((v) => ({ ...v, index: questions.findIndex((q) => q.id === v.questionId) }));
  const source = exam.sourceV2;
  const sourceV2: ExamV2 | undefined = source
    ? {
        ...source,
        questions: source.questions.filter((q) => !removed.has(q.id)),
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

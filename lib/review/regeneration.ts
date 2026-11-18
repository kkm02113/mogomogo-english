import {
  regenerationReviewReason,
  regeneratedQuestionReason,
  deduplicateWarnings,
} from './warnings.ts';
import { toExamV2, toExamView, type Exam } from '../exam.ts';
import { examV2Schema, type ExamV2 } from '../domain/exam-v2.ts';
import { displayPassage } from '../domain/question-view.ts';
import { parseLegacySegments } from '../domain/legacy-segments.ts';
import type { GenerationRequest } from '../contracts/generation.ts';

function expandedIds(
  exam: { questions: { id: string }[]; groups: { questionIds: string[] }[] },
  ids: string[],
): Set<string> {
  if (!ids.length || ids.some((id) => !exam.questions.some((q) => q.id === id)))
    throw new Error('다시 만들 문항을 확인해 주세요.');
  const selected = new Set(ids);
  for (const group of exam.groups)
    if (group.questionIds.some((id) => selected.has(id)))
      group.questionIds.forEach((id) => selected.add(id));
  return selected;
}

export function regenerationIds(exam: Exam, ids: string[]): string[] {
  return [...expandedIds({ questions: exam.questions, groups: exam.sourceV2?.groups || [] }, ids)];
}

export function buildRegenerationRequest(
  exam: Exam,
  ids: string[],
): GenerationRequest & { schemaVersion: 2 } {
  const canonical = toExamV2(exam);
  const selected = expandedIds(canonical, ids);
  const passages = [...canonical.passages];
  const slots: GenerationRequest['slots'] = canonical.questions.flatMap((q, index) => {
    if (!selected.has(q.id)) return [];
    const passageId = q.passageId || crypto.randomUUID();
    if (!q.passageId)
      passages.push({ id: passageId, segments: parseLegacySegments(displayPassage(q, undefined)) });
    const group = canonical.groups.find((g) => g.questionIds.includes(q.id));
    return [
      {
        id: q.id,
        typeId: q.typeId,
        ...(q.typeId === 'legacy' ? { legacyType: q.legacyType } : {}),
        passageId,
        number: q.number ?? canonical.settings.startNumber + index,
        points: q.points,
        ...(group ? { groupId: group.id, groupInstruction: group.instruction } : {}),
      },
    ];
  });
  const used = new Set(slots.map((slot) => slot.passageId));
  const request = {
    schemaVersion: 2 as const,
    requestId: crypto.randomUUID(),
    title: canonical.title,
    difficulty: canonical.difficulty,
    settings: canonical.settings,
    passages: passages.filter((p) => used.has(p.id)),
    slots,
  };
  if (new TextEncoder().encode(JSON.stringify(request)).length > 200000)
    throw new Error('요청 크기가 너무 큽니다. 문항을 나눠 다시 만들어 주세요.');
  return request;
}

export function mergeRegeneration(exam: Exam, result: Exam, ids: string[]): Exam {
  const original = toExamV2(exam);
  let replacement: ExamV2;
  try {
    replacement = toExamV2(result);
  } catch {
    throw new Error('응답 문항을 모두 확인할 수 없어 원래 문항을 유지했습니다.');
  }
  const selected = expandedIds(original, ids);
  if (
    replacement.questions.length !== selected.size ||
    replacement.questions.some((q) => !selected.has(q.id))
  )
    throw new Error('선택한 묶음이 모두 생성되지 않아 원래 문항을 유지했습니다.');
  const replacements = new Map(replacement.questions.map((q) => [q.id, q]));
  for (const old of original.questions)
    if (selected.has(old.id)) {
      const next = replacements.get(old.id)!;
      if (next.typeId !== old.typeId || (old.passageId && old.passageId !== next.passageId))
        throw new Error('문항 형식이 달라 원래 문항을 유지했습니다.');
    }
  const passages = new Map(original.passages.map((p) => [p.id, p]));
  for (const p of replacement.passages) if (!passages.has(p.id)) passages.set(p.id, p);
  const warnings = (original.qualityWarnings || []).map((w) =>
    selected.has(w.questionId) ? { ...w, acknowledgedAt: null } : w,
  );
  warnings.push(
    ...(replacement.qualityWarnings || []).map((w) => ({
      ...w,
      id: crypto.randomUUID(),
      acknowledgedAt: null,
    })),
  );
  warnings.push({
    id: crypto.randomUUID(),
    questionId: [...selected][0],
    reason: regenerationReviewReason,
    evidence: '',
    acknowledgedAt: null,
  });
  for (const id of selected)
    warnings.push({
      id: crypto.randomUUID(),
      questionId: id,
      reason: regeneratedQuestionReason,
      evidence: '',
      acknowledgedAt: null,
    });
  const questions = original.questions.map((q) =>
    selected.has(q.id) ? { ...replacements.get(q.id)!, reviewed: false } : q,
  );
  return toExamView(
    examV2Schema.parse({
      ...original,
      sample: false,
      generation: original.generation || replacement.generation,
      passages: [...passages.values()],
      questions,
      qualityWarnings: deduplicateWarnings(warnings),
      verification: questions.flatMap((q, index) => {
        const records = selected.has(q.id) ? replacement.verification : original.verification;
        const record = records?.find((record) => record.questionId === q.id) || q.verification;
        return record ? [{ ...record, questionId: q.id, index }] : [];
      }),
    }),
  );
}

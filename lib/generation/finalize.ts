import type { GenerationRequest } from '../contracts/generation.ts';
import { examV2Schema } from '../domain/exam-v2.ts';
import { assessDifficulty, balanceAnswers, findEvidenceOverlap } from './postprocess/index.ts';
import { examShell, warning, type UnitResult } from './candidate.ts';

export function finalize(request: GenerationRequest, results: UnitResult[]) {
  const found = new Map(results.flatMap((r) => r.questions).map((q) => [q.id, q]));
  const ordered = request.slots.flatMap((slot) =>
    found.has(slot.id) ? [found.get(slot.id)!] : [],
  );
  const failedSlots = request.slots.filter((slot) => !found.has(slot.id)).map((slot) => slot.id);
  if (!ordered.length) throw new Error('ALL_DRAFTS_FAILED');
  const balanced = balanceAnswers(ordered, request.passages);
  const warnings = results.flatMap((r) => r.warnings);
  const overlapIds = new Set(
    findEvidenceOverlap(balanced.questions, request.passages).flatMap((pair) => [
      pair.firstId,
      pair.secondId,
    ]),
  );
  for (const q of balanced.questions) {
    const source = request.passages.find((p) => p.id === q.passageId)!;
    if (q.typeId !== 'chart') {
      const {
        target,
        metrics,
        warnings: findings,
      } = assessDifficulty(q, source, request.difficulty);
      q.difficulty = { target, metrics, warnings: findings };
      if (findings.length) warnings.push(warning(q.id, `난이도 지표 검토: ${findings.join(', ')}`));
    }
    if (overlapIds.has(q.id)) warnings.push(warning(q.id, '다른 문항과 정답 근거가 겹칩니다.'));
    if (q.verification?.verdict === 'fail')
      q.verification = {
        ...q.verification,
        verdict: 'review',
        agreed: false,
        reasons: ['재생성 후에도 독립 풀이 불일치가 남았습니다.'],
      };
    if (q.verification?.verdict !== 'pass')
      warnings.push(warning(q.id, q.verification?.reasons.join(' ') || '문항 검토가 필요합니다.'));
  }
  warnings.push(...balanced.warnings.map((w) => warning(w.questionId, w.reason)));
  if (failedSlots.length)
    warnings.push(
      warning(ordered[0].id, `생성 누락 ${failedSlots.length}문항: ${failedSlots.join(', ')}`),
    );
  const groups = new Map<
    string,
    { id: string; passageId: string; questionIds: string[]; instruction: string }
  >();
  for (const slot of request.slots)
    if (slot.groupId && found.has(slot.id)) {
      if (!groups.has(slot.groupId))
        groups.set(slot.groupId, {
          id: slot.groupId,
          passageId: slot.passageId,
          questionIds: [],
          instruction: slot.groupInstruction!,
        });
      groups.get(slot.groupId)!.questionIds.push(slot.id);
    }
  const exam = examV2Schema.parse({
    ...examShell(request),
    groups: [...groups.values()],
    questions: balanced.questions,
    qualityWarnings: warnings,
    generation: {
      model: [...new Set(ordered.map((q) => q.provenance?.model ?? 'unknown'))]
        .join(',')
        .slice(0, 120),
      generatedAt: new Date().toISOString(),
      references: [],
    },
    verification: balanced.questions.map((q, index) => ({
      ...q.verification!,
      questionId: q.id,
      index,
    })),
  });
  return { exam, partial: failedSlots.length > 0, failedSlots };
}

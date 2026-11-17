import calibrationData from '../../../data/calibration/high2-reading.json' with { type: 'json' };
import { calibrationSchema } from '../../calibration/build.ts';
import { difficultyMetricKeys } from '../../calibration/schema.ts';
import { measureDifficulty } from '../../difficulty/metrics.ts';
import type { PassageV2 } from '../../domain/exam-v2.ts';
import type { QuestionV2 } from '../../question-types/index.ts';
import { canPermute } from '../verify/safety.ts';
import { questionEvidenceText } from '../../domain/question-body.ts';
import { hasAmbiguousReference, remapReferences } from './references.ts';

export function findEvidenceOverlap(
  questions: readonly QuestionV2[],
  sources: readonly PassageV2[] = [],
): { firstId: string; secondId: string }[] {
  const normalized = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  const overlaps: { firstId: string; secondId: string }[] = [];
  for (let i = 0; i < questions.length; i++)
    for (let j = i + 1; j < questions.length; j++) {
      const first = questions[i];
      const second = questions[j];
      if (first.passageId !== second.passageId) continue;
      const source = sources.find((entry) => entry.id === first.passageId);
      const body = (question: QuestionV2): string | undefined => {
        if (
          question.typeId === 'order' ||
          question.typeId === 'long_order' ||
          question.segments ||
          source
        )
          return questionEvidenceText(question, source);
        return undefined;
      };
      const firstBody = body(first);
      const secondBody = body(second);
      if (firstBody !== undefined && secondBody !== undefined && firstBody !== secondBody) continue;
      const sameBody =
        (firstBody !== undefined && firstBody === secondBody) ||
        (firstBody === undefined &&
          secondBody === undefined &&
          !!first.passageId &&
          !first.given &&
          !second.given);
      if (
        questions[i].evidence.some((a) =>
          questions[j].evidence.some((b) => {
            if (
              sameBody &&
              a.start !== undefined &&
              a.end !== undefined &&
              b.start !== undefined &&
              b.end !== undefined
            )
              return Math.max(a.start, b.start) < Math.min(a.end, b.end);
            const x = normalized(a.quote);
            const y = normalized(b.quote);
            return !!x && !!y && (` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `));
          }),
        )
      )
        overlaps.push({ firstId: questions[i].id, secondId: questions[j].id });
    }
  return overlaps;
}
export function assessDifficulty(
  question: QuestionV2,
  source: PassageV2,
  target: '기본' | '보통' | '심화',
  basicVocabulary?: ReadonlySet<string>,
) {
  const answer = Number(question.answer);
  const metrics = measureDifficulty({
    passage: questionEvidenceText(question, source),
    choices: question.choices,
    ...(Number.isInteger(answer) && answer >= 1 && answer <= question.choices.length
      ? { answer }
      : {}),
    glossCount: question.glosses?.length ?? 0,
    basicVocabulary,
  });
  const calibration = calibrationSchema.parse(calibrationData);
  const legacyTypes: Record<string, string> = {
    topic: 'topic',
    grammar: 'grammar',
    order: 'order',
    content: 'content_mismatch',
  };
  const type = question.typeId === 'legacy' ? legacyTypes[question.legacyType] : question.typeId;
  const row = calibration.byType.find((entry) => entry.typeId === type);
  const warnings: string[] = [];
  if (row)
    for (const key of difficultyMetricKeys) {
      const value = metrics[key];
      const range = row.metrics[key];
      if (
        value !== null &&
        range.p10 !== null &&
        range.p90 !== null &&
        (value < range.p10 || value > range.p90)
      )
        warnings.push(`${key}: 기준 구간 밖`);
    }
  if (!row) warnings.push('해당 유형의 난이도 기준을 사용할 수 없습니다.');
  return { target, metrics, warnings, calibrationAvailable: !!row };
}
export function balanceAnswers(
  questions: readonly QuestionV2[],
  sources: readonly PassageV2[] = [],
): {
  questions: QuestionV2[];
  warnings: { questionId: string; reason: string }[];
} {
  const counts = [0, 0, 0, 0, 0];
  const warnings: { questionId: string; reason: string }[] = [];
  const movable = (q: QuestionV2) =>
    q.choices.length === 5 &&
    /^[1-5]$/.test(String(q.answer)) &&
    canPermute(
      q,
      sources.find((source) => source.id === q.passageId),
    ) &&
    !hasAmbiguousReference(q.explanation);
  for (const q of questions)
    if (!movable(q) && q.choices.length === 5 && /^[1-5]$/.test(String(q.answer)))
      counts[Number(q.answer) - 1]++;
  const result = questions.map((q): QuestionV2 => {
    if (!movable(q)) {
      if (q.choices.length === 5)
        warnings.push({
          questionId: q.id,
          reason: '선택지와 표시의 관계를 보존하기 위해 순서를 유지했습니다.',
        });
      return { ...q, reviewed: false };
    }
    const old = Number(q.answer) - 1;
    const target = counts.indexOf(Math.min(...counts));
    counts[target]++;
    const order = [0, 1, 2, 3, 4];
    [order[old], order[target]] = [order[target], order[old]];
    const map = (n: number) => order.indexOf(n - 1) + 1;
    const verification = q.verification
      ? {
          ...q.verification,
          votes: q.verification.votes.map((vote) =>
            vote.kind === 'choice'
              ? {
                  ...vote,
                  chosen: vote.chosen === null ? null : map(vote.chosen),
                  validOptions: vote.validOptions.map(map),
                }
              : vote,
          ),
        }
      : undefined;
    return {
      ...q,
      choices: order.map((i) => q.choices[i]),
      explanation: remapReferences(q.explanation, map),
      answer: q.typeId === 'legacy' ? String(target + 1) : target + 1,
      ...(verification ? { verification } : {}),
      reviewed: false,
    } as QuestionV2;
  });
  return { questions: result, warnings };
}

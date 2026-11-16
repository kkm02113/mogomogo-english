import type { PassageV2 } from '../../domain/exam-v2.ts';
import type { QuestionV2 } from '../../question-types/index.ts';
const reference = /[①-⑤]|\b[1-5]\s*번|\boption\s*[1-5]\b/i;
export function canPermute(question: QuestionV2, source?: PassageV2): boolean {
  const body = question.segments ?? source?.segments;
  const order =
    question.typeId === 'order' ||
    question.typeId === 'long_order' ||
    (question.typeId === 'legacy' && question.legacyType === 'order');
  const summary = question.typeId === 'summary';
  const segments = [
    ...(body ?? []),
    ...(question.parts ?? []).flatMap((part) => part.segments),
    ...(question.data?.summary ?? []),
  ];
  // A/B/C labels name passage parts or summary blanks, never option positions.
  // Circled/slot markers and explicit numeric references still pin their choices.
  return (
    !!body &&
    (!question.parts || order) &&
    (!question.given || order) &&
    (!question.data || summary) &&
    !segments.some(
      (s) =>
        (s.mark && !(s.mark.kind === 'letter' && (order || summary))) || reference.test(s.text),
    ) &&
    !reference.test(question.given ?? '') &&
    !reference.test(question.stem) &&
    !question.choices.some(
      (c) => reference.test(c) || (!(order || summary) && /\([A-Ea-e]\)/.test(c)),
    )
  );
}

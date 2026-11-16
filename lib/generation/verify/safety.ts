import type { PassageV2 } from '../../domain/exam-v2.ts';
import type { QuestionV2 } from '../../question-types/index.ts';
const reference = /[①-⑤]|\b[1-5]\s*번|\boption\s*[1-5]\b/i;
export function canPermute(question: QuestionV2, source?: PassageV2): boolean {
  const body = question.segments ?? source?.segments;
  return (
    !!body &&
    !question.parts &&
    !question.data &&
    !question.given &&
    !body.some((s) => !!s.mark || reference.test(s.text)) &&
    !reference.test(question.stem) &&
    !question.choices.some((c) => reference.test(c) || /\([A-Ea-e]\)/.test(c))
  );
}

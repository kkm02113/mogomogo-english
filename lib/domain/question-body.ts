import type { CommonQuestion } from '../question-types/common.ts';
import { isVisualQuestionType, visualDataText } from '../question-types/visual-data.ts';
import type { Segment } from './annotations.ts';

type PassageBody = { segments: Segment[] };
export function effectiveSegments(
  question: Pick<CommonQuestion, 'segments'>,
  passage?: PassageBody,
) {
  return question.segments ?? passage?.segments ?? [];
}

// Offsets are UTF-16 positions in unmarked text. Order parts omit their labels;
// given/parts are separated by two newlines. Summary prompts are not source text.
export function questionEvidenceText(question: CommonQuestion, passage?: PassageBody): string {
  if (
    isVisualQuestionType(question.typeId) &&
    question.data &&
    ('chart' in question.data || 'notice' in question.data)
  )
    return visualDataText(question.data);
  if (question.typeId === 'order' || question.typeId === 'long_order')
    return [
      question.given,
      ...(question.parts || []).map((part) => part.segments.map((s) => s.text).join('')),
    ]
      .filter((value) => value !== undefined)
      .join('\n\n');
  const body = effectiveSegments(question, passage)
    .map((segment) => segment.text)
    .join('');
  return question.typeId === 'insertion' ? `${question.given}\n\n${body}` : body;
}

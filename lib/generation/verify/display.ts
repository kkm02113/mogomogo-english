import type { Segment } from '../../domain/annotations.ts';
import type { PassageV2 } from '../../domain/exam-v2.ts';
import { questionEvidenceText } from '../../domain/question-body.ts';
import { isVisualQuestionType } from '../../question-types/visual-data.ts';
import type { QuestionV2 } from '../../question-types/index.ts';

function clean(segment: Segment): Segment {
  return {
    text: segment.text,
    ...(segment.style ? { style: segment.style } : {}),
    ...(segment.mark
      ? {
          mark:
            segment.mark.kind === 'letter'
              ? {
                  kind: 'letter',
                  index: segment.mark.index,
                  ...(segment.mark.letterCase ? { letterCase: segment.mark.letterCase } : {}),
                }
              : { kind: segment.mark.kind, index: segment.mark.index },
        }
      : {}),
  };
}
export function displayedBody(question: QuestionV2, source: PassageV2): Segment[] {
  if (isVisualQuestionType(question.typeId)) return [{ text: questionEvidenceText(question) }];
  const body = (question.segments ?? source.segments).map(clean);
  const given = question.given ? [{ text: `Given: ${question.given}\n` }] : [];
  const parts = (question.parts ?? []).flatMap((part) => [
    { text: `\n${part.label}: ` },
    ...part.segments.map(clean),
  ]);
  const summary =
    question.typeId === 'summary' && question.data
      ? [{ text: '\nSummary: ' }, ...question.data.summary.map(clean)]
      : [];
  if (question.typeId === 'order' || question.typeId === 'long_order') return [...given, ...parts];
  return [...given, ...body, ...summary];
}

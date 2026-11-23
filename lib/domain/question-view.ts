import { z } from 'zod';
import { questionSchema, registry, type QuestionV2, type TypeId } from '../question-types/index.ts';
import { legacyTypes } from '../question-types/common.ts';
import { idSchema } from './annotations.ts';
import { legacyQuestionInputSchema, type LegacyQuestionInput } from './exam-v1-schema.ts';
import { passageSchema, type PassageV2 } from './exam-v2.ts';
import { parseLegacySegments, renderSegments } from './legacy-segments.ts';
import { effectiveSegments, questionEvidenceText } from './question-body.ts';
import { isVisualQuestionType } from '../question-types/visual-data.ts';
import { schoolAssessmentModel } from '../school/assessment-kind.ts';
import { groundAssessmentEvidence } from '../school/assessment-validation.ts';

export type QuestionView = Omit<LegacyQuestionInput, 'type'> & {
  type: LegacyQuestionInput['type'] | TypeId;
  sourceV2?: { question: QuestionV2; passage?: PassageV2 };
};
export function displayPassage(question: QuestionV2, passage?: PassageV2): string {
  if (isVisualQuestionType(question.typeId)) return questionEvidenceText(question);
  if (question.typeId === 'order' || question.typeId === 'long_order') {
    return [
      question.given,
      ...(question.parts || []).map((part) => `(${part.label}) ${renderSegments(part.segments)}`),
    ]
      .filter((value) => value !== undefined)
      .join('\n\n');
  }
  const body = renderSegments(effectiveSegments(question, passage));
  if (question.typeId === 'insertion') return `${question.given}\n\n${body}`;
  if (question.typeId === 'summary')
    return `${body}\n\n${renderSegments(question.data?.summary || [], 'upper')}`;
  return body;
}
const metadataKeys = [
  'standardCodes',
  'verification',
  'provenance',
  'difficulty',
  'glosses',
] as const;
function metadata(question: QuestionV2) {
  return Object.fromEntries(
    metadataKeys.filter((key) => question[key] !== undefined).map((key) => [key, question[key]]),
  );
}
export function projectQuestion(
  question: QuestionV2,
  passage: PassageV2 | undefined,
  number: number,
): QuestionView {
  return {
    id: question.id,
    type: question.typeId === 'legacy' ? question.legacyType : question.typeId,
    prompt: question.stem,
    passage: displayPassage(question, passage),
    choices: [...question.choices],
    answer: String(question.answer),
    explanation: question.explanation,
    evidence: question.evidence.map((item) => item.quote).join('\n'),
    reviewed: question.reviewed,
    number,
    points: question.points,
    ...metadata(question),
    sourceV2: { question, ...(passage ? { passage } : {}) },
  };
}

export function mergeQuestionView(
  view: QuestionView,
  original: QuestionV2,
  passage?: PassageV2,
  number?: number,
): QuestionV2 {
  const expectedType = original.typeId === 'legacy' ? original.legacyType : original.typeId;
  if (view.id !== original.id || view.type !== expectedType)
    throw new Error('QUESTION_IDENTITY_CHANGED');
  const answer =
    original.typeId === 'legacy'
      ? view.answer
      : /^[1-5]$/.test(view.answer)
        ? Number(view.answer)
        : NaN;
  const candidate = {
    ...original,
    ...metadata(view.sourceV2?.question || original),
    stem: view.prompt,
    choices: view.choices,
    answer,
    explanation: view.explanation,
    reviewed: view.reviewed,
    points: view.points ?? original.points,
  };
  const importedAssessment = original.provenance?.model === schoolAssessmentModel;
  if (view.evidence !== original.evidence.map((item) => item.quote).join('\n')) {
    if (importedAssessment) {
      const segments = effectiveSegments(original, passage);
      const evidence = view.evidence.trim();
      const grounded =
        groundAssessmentEvidence(segments, [evidence]) ??
        groundAssessmentEvidence(
          segments,
          evidence
            .split(/\n+/)
            .map((quote) => quote.trim())
            .filter(Boolean),
        );
      if (!grounded) throw new Error('INVALID_SCHOOL_ASSESSMENT_EVIDENCE');
      candidate.evidence = grounded;
    } else {
      candidate.evidence = [{ quote: view.evidence }];
    }
  }
  if (view.number !== undefined && view.number !== number) candidate.number = view.number;
  if (view.passage !== displayPassage(original, passage)) {
    if (importedAssessment) throw new Error('SHARED_SCHOOL_PASSAGE_EDIT_UNSUPPORTED');
    const structured =
      original.typeId !== 'legacy' &&
      (isVisualQuestionType(original.typeId) ||
        ['order', 'long_order', 'insertion', 'summary'].includes(original.typeId) ||
        effectiveSegments(original, passage).some((segment) => segment.style || segment.mark));
    if (structured) throw new Error('STRUCTURED_PASSAGE_EDIT_UNSUPPORTED');
    candidate.segments = parseLegacySegments(view.passage);
  }
  return questionSchema.parse(candidate);
}

export function validQuestionView(view: QuestionView): boolean {
  try {
    if (!view.sourceV2) return false;
    const original = questionSchema.parse(view.sourceV2.question);
    const passage = view.sourceV2.passage ? passageSchema.parse(view.sourceV2.passage) : undefined;
    if (original.passageId && original.passageId !== passage?.id) return false;
    mergeQuestionView(view, original, passage, view.number);
    return true;
  } catch {
    return false;
  }
}

const viewTypes = [...new Set([...legacyTypes, ...Object.keys(registry)])] as [
  QuestionView['type'],
  ...QuestionView['type'][],
];
export const questionViewSchema = legacyQuestionInputSchema
  .extend({
    id: idSchema,
    type: z.enum(viewTypes),
    passage: z.string().min(1).max(120000),
    evidence: z.string().min(1).max(400000),
    sourceV2: z.object({ question: questionSchema, passage: passageSchema.optional() }).strict(),
  })
  .strict();

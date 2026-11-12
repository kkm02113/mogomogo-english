import { z } from 'zod';
import { legacyExamSchema, type LegacyExamInput } from './exam-v1-schema.ts';
import { examV2Schema, type ExamV2 } from './exam-v2.ts';
import {
  projectQuestion,
  mergeQuestionView,
  questionViewSchema,
  type QuestionView,
} from './question-view.ts';
import { renderSegments } from './legacy-segments.ts';
import { toExamV2 } from './legacy.ts';

export type ExamView = Omit<LegacyExamInput, 'questions'> & {
  questions: QuestionView[];
  sourceV2?: ExamV2;
};
export const examViewSchema = legacyExamSchema
  .extend({
    passage: z.string().max(30000),
    questions: questionViewSchema.array().min(1).max(60),
    sourceV2: examV2Schema,
  })
  .strict();

const draftQuestionSchema = questionViewSchema.extend({
  prompt: z.string().max(16000),
  passage: z.string().max(120000),
  choices: z.array(z.string().max(2000)).max(5),
  answer: z.string().max(16000),
  explanation: z.string().max(16000),
  evidence: z.string().max(400000),
  sourceV2: questionViewSchema.shape.sourceV2.optional(),
});
const draftSchema = examViewSchema.extend({
  title: z.string().max(100),
  questions: draftQuestionSchema.array().min(1).max(60),
  sourceV2: examV2Schema.optional(),
});

// Drafts may contain unfinished editable fields; only the save boundary accepts canonical data.
export function readExamDraft(input: unknown): ExamView {
  if (input && typeof input === 'object' && 'schemaVersion' in input) return toExamView(input);
  return draftSchema.parse(input);
}

export function toExamView(input: unknown): ExamView {
  const exam = toExamV2(input);
  const sourceId = exam.compatibility?.sourcePassageId;
  const source = exam.compatibility
    ? exam.passages.find((p) => p.id === sourceId)
    : exam.passages[0];
  const {
    id,
    title,
    difficulty,
    createdAt,
    sample,
    generation,
    qualityWarnings,
    verification,
    provenance,
  } = exam;
  const optional = Object.fromEntries(
    Object.entries({ generation, qualityWarnings, verification, provenance }).filter(
      ([, value]) => value !== undefined,
    ),
  );
  return {
    id,
    title,
    passage: source ? renderSegments(source.segments) : '',
    difficulty,
    createdAt,
    sample,
    ...optional,
    questions: exam.questions.map((question, index) =>
      projectQuestion(
        question,
        exam.passages.find((p) => p.id === question.passageId),
        question.number ?? exam.settings.startNumber + index,
      ),
    ),
    sourceV2: exam,
  };
}

export function mergeExamView(view: ReturnType<typeof examViewSchema.parse>): ExamV2 {
  const original = view.sourceV2;
  const projected = toExamView(original);
  if (
    view.id !== original.id ||
    view.questions.length !== original.questions.length ||
    view.passage !== projected.passage
  )
    throw new Error('EXAM_VIEW_IDENTITY_CHANGED');
  const questions = view.questions.map((question) => {
    const index = original.questions.findIndex((item) => item.id === question.id);
    const source = original.questions[index];
    const passage = original.passages.find((item) => item.id === source?.passageId);
    if (
      !source ||
      JSON.stringify(source) !== JSON.stringify(question.sourceV2.question) ||
      JSON.stringify(passage) !== JSON.stringify(question.sourceV2.passage)
    )
      throw new Error('QUESTION_VIEW_SOURCE_CHANGED');
    return mergeQuestionView(
      question,
      source,
      passage,
      source.number ?? original.settings.startNumber + index,
    );
  });
  const optional = Object.fromEntries(
    Object.entries({
      generation: view.generation,
      qualityWarnings: view.qualityWarnings,
      verification: view.verification,
      provenance: view.provenance,
    }).filter(([, value]) => value !== undefined),
  );
  return examV2Schema.parse({
    ...original,
    ...optional,
    title: view.title,
    difficulty: view.difficulty,
    createdAt: view.createdAt,
    sample: view.sample,
    questions,
  });
}

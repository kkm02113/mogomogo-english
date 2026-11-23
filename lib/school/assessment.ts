import { z } from 'zod';
import { segmentsSchema } from '../domain/annotations.ts';
import { assessmentRubricSchema, schoolWritingConstraintsSchema } from '../domain/assessment.ts';
import { defaultExamSettings, examV2Schema, type ExamV2 } from '../domain/exam-v2.ts';
import { parseLegacySegments } from '../domain/legacy-segments.ts';
import type { QuestionV2 } from '../question-types/index.ts';
import { schoolAssessmentModel } from './assessment-kind.ts';
import {
  assessmentWords,
  groundAssessmentEvidence,
  shortAssessmentAnswerError,
  writtenAssessmentAnswerError,
} from './assessment-validation.ts';
import { maxPassageChars, maxPhotoPassages } from './photo-ocr.ts';

export const maxSchoolAssessmentBytes = 256 * 1024;
export const maxSchoolAssessmentQuestionsPerPassage = 20;
export const maxSchoolAssessmentQuestions = 60;
const itemBase = z.object({
  stem: z.string().trim().min(1).max(1200),
  explanation: z.string().trim().min(1).max(1200),
  evidence: z.array(z.string().trim().min(4).max(600)).min(1).max(3),
});
const itemSchema = z.discriminatedUnion('type', [
  itemBase
    .extend({
      type: z.literal('choice'),
      choices: z.array(z.string().trim().min(1).max(400)).length(5),
      answer: z.number().int().min(1).max(5),
    })
    .strict(),
  itemBase
    .extend({
      type: z.literal('short'),
      answer: z.string().trim().min(1).max(100),
      rubric: assessmentRubricSchema,
    })
    .strict(),
  itemBase
    .extend({
      type: z.literal('written'),
      answer: z.string().trim().min(1).max(500),
      ...schoolWritingConstraintsSchema.shape,
      rubric: assessmentRubricSchema,
    })
    .strict(),
]);
const bundleSchema = z
  .object({
    version: z.literal(1),
    title: z.string().trim().min(1).max(100),
    passages: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(100),
            text: z
              .string()
              .trim()
              .min(1)
              .max(maxPassageChars)
              .refine((text) => segmentsSchema.safeParse(parseLegacySegments(text)).success),
            questions: z.array(itemSchema).min(1).max(maxSchoolAssessmentQuestionsPerPassage),
          })
          .strict(),
      )
      .min(1)
      .max(maxPhotoPassages),
  })
  .strict();

type Item = z.infer<typeof itemSchema>;
export type SchoolAssessmentBundle = z.infer<typeof bundleSchema>;
const comparable = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

function validateItem(item: Item, source: string) {
  if (item.evidence.some((quote) => !source.includes(quote)))
    return '근거 문구를 지문 원문과 일치하게 입력해 주세요.';
  if (item.type === 'choice') {
    if (new Set(item.choices.map(comparable)).size !== 5)
      return '객관식 보기 다섯 개가 서로 달라야 합니다.';
    return;
  }
  const points = item.type === 'short' ? 2 : 3;
  if (item.rubric.reduce((total, row) => total + row.points, 0) !== points)
    return '채점 기준의 배점 합계가 문항 배점과 일치해야 합니다.';
  return item.type === 'short'
    ? shortAssessmentAnswerError(item.answer, item.evidence)
    : writtenAssessmentAnswerError(item.answer, item);
}

function validateBundle(value: unknown) {
  const parsed = bundleSchema.safeParse(value);
  if (!parsed.success) {
    const overLimit = parsed.error.issues.find(
      ({ code, path }) =>
        code === 'too_big' &&
        path.length === 3 &&
        path[0] === 'passages' &&
        typeof path[1] === 'number' &&
        path[2] === 'questions',
    );
    if (overLimit)
      throw new Error(
        `지문 ${Number(overLimit.path[1]) + 1}의 문항을 ${maxSchoolAssessmentQuestionsPerPassage}문항 이하로 줄여 주세요.`,
      );
    throw new Error('지원하는 출제안 JSON 형식인지 확인해 주세요.');
  }
  const bundle = parsed.data;
  if (
    bundle.passages.reduce((total, passage) => total + passage.questions.length, 0) >
    maxSchoolAssessmentQuestions
  )
    throw new Error(
      `출제안은 시험지 한 부에 ${maxSchoolAssessmentQuestions}문항까지 받을 수 있습니다.`,
    );
  for (const [index, { text, questions }] of bundle.passages.entries()) {
    const stems = new Set<string>();
    for (const [questionIndex, question] of questions.entries()) {
      const reason = validateItem(question, text);
      if (reason) throw new Error(`지문 ${index + 1}, 문항 ${questionIndex + 1}. ${reason}`);
      const stem = comparable(question.stem);
      if (stems.has(stem)) throw new Error(`지문 ${index + 1} 안에 같은 발문이 있습니다.`);
      stems.add(stem);
    }
  }
  return bundle;
}

export function parseSchoolAssessment(raw: string): SchoolAssessmentBundle {
  if (new TextEncoder().encode(raw).length > maxSchoolAssessmentBytes)
    throw new Error('출제안 파일은 256KB 이하로 선택해 주세요.');
  let value: unknown;
  try {
    value = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('출제안 JSON 파일을 읽을 수 없습니다.');
  }
  return validateBundle(value);
}

function responseConditions(item: Exclude<Item, { type: 'choice' }>) {
  if (item.type === 'short')
    return [`연속된 영어 ${assessmentWords(item.answer).length}단어를 윗글에서 찾아 쓰시오.`];
  const conditions = [`영어 한 문장, ${item.wordRange.min}~${item.wordRange.max}단어로 쓰시오.`];
  if (item.requiredWords.length)
    conditions.push(`필수 단어 ${item.requiredWords.join(', ')}를 모두 사용하시오.`);
  return conditions;
}

export function createSchoolAssessmentExam(input: SchoolAssessmentBundle): ExamV2 {
  const bundle = validateBundle(input);
  const passages: ExamV2['passages'] = [];
  const groups: ExamV2['groups'] = [];
  const questions: QuestionV2[] = [];
  for (const { text, questions: items } of bundle.passages) {
    const passageId = crypto.randomUUID();
    const segments = parseLegacySegments(text);
    passages.push({ id: passageId, segments, provenance: { origin: 'teacher' } });
    const unit = items.map(
      (item): QuestionV2 => ({
        id: crypto.randomUUID(),
        passageId,
        typeId: 'legacy',
        legacyType: item.type === 'choice' ? 'content' : 'writing',
        points: item.type === 'written' ? 3 : 2,
        stem: item.stem,
        choices: item.type === 'choice' ? item.choices : [],
        answer: String(item.answer),
        explanation: item.explanation,
        evidence: groundAssessmentEvidence(segments, item.evidence)!,
        provenance: { origin: 'teacher', model: schoolAssessmentModel },
        reviewed: false,
        ...(item.type === 'choice'
          ? {}
          : {
              assessment: {
                ...(item.type === 'short'
                  ? { kind: 'short', wordCount: assessmentWords(item.answer).length }
                  : {
                      kind: 'written',
                      writingConstraints: {
                        wordRange: item.wordRange,
                        requiredWords: item.requiredWords,
                      },
                    }),
                conditions: responseConditions(item),
                rubric: item.rubric,
              },
            }),
      }),
    );
    questions.push(...unit);
    groups.push({
      id: crypto.randomUUID(),
      passageId,
      questionIds: unit.map(({ id }) => id),
      instruction: '다음 글을 읽고 물음에 답하시오.',
    });
  }
  const createdAt = new Date().toISOString();
  return examV2Schema.parse({
    schemaVersion: 2,
    id: crypto.randomUUID(),
    title: bundle.title,
    settings: { ...defaultExamSettings, columns: 1, startNumber: 1 },
    passages,
    groups,
    questions,
    difficulty: '보통',
    createdAt,
    sample: false,
    generation: { model: schoolAssessmentModel, generatedAt: createdAt, references: [] },
  });
}

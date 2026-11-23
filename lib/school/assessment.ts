import { z } from 'zod';
import { assessmentRubricSchema } from '../domain/assessment.ts';
import { defaultExamSettings, examV2Schema, type ExamV2 } from '../domain/exam-v2.ts';
import type { QuestionV2 } from '../question-types/index.ts';
import { schoolAssessmentModel } from './assessment-kind.ts';
import { latinWordPattern, maxPassageChars, maxPhotoPassages } from './photo-ocr.ts';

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
      wordRange: z
        .object({
          min: z.number().int().min(6).max(60),
          max: z.number().int().min(6).max(60),
        })
        .strict(),
      requiredWords: z
        .array(
          z
            .string()
            .trim()
            .regex(/^[a-zA-Z]+$/)
            .max(30),
        )
        .max(6),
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
            text: z.string().trim().min(1).max(maxPassageChars),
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
const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
const words = (text: string): string[] => text.toLowerCase().match(latinWordPattern) ?? [];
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
  const answer = words(item.answer);
  if (item.type === 'short') {
    if (
      !/^[\p{Script=Latin}\p{M}\s'’\-.,;:!?]+$/u.test(item.answer) ||
      answer.length < 1 ||
      answer.length > 5 ||
      !item.evidence.some((quote) =>
        ` ${words(quote).join(' ')} `.includes(` ${answer.join(' ')} `),
      )
    )
      return '단답형 답은 근거에 연속해서 나오는 영어 어구 1~5단어여야 합니다.';
    return;
  }
  if (
    !/^[\p{Script=Latin}\p{M}\p{P}\p{N}\p{S}\p{Zs}]+$/u.test(item.answer) ||
    answer.length < item.wordRange.min ||
    answer.length > item.wordRange.max ||
    [...sentences.segment(item.answer)].length !== 1
  )
    return '서술형 예시 답안은 제시한 단어 수 범위의 영어 한 문장이어야 합니다.';
  if (
    new Set(item.requiredWords.map((word) => word.toLowerCase())).size !==
      item.requiredWords.length ||
    item.requiredWords.some((word) => !answer.includes(word.toLowerCase()))
  )
    return '서술형 예시 답안에 중복 없이 지정한 필수 단어가 모두 들어 있어야 합니다.';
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
    return [`연속된 영어 ${words(item.answer).length}단어를 윗글에서 찾아 쓰시오.`];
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
    passages.push({ id: passageId, segments: [{ text }], provenance: { origin: 'teacher' } });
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
        evidence: item.evidence.map((quote) => {
          const start = text.indexOf(quote);
          return { quote, start, end: start + quote.length };
        }),
        provenance: { origin: 'teacher', model: schoolAssessmentModel },
        reviewed: false,
        ...(item.type === 'choice'
          ? {}
          : {
              assessment: {
                kind: item.type,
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

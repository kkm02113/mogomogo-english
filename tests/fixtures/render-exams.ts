// Self-authored layout probes, not educational questions or reference exam text.
import { examV2Schema, type ExamV2 } from '../../lib/domain/exam-v2.ts';
import { questionSchema } from '../../lib/question-types/index.ts';
import { legacyTypes } from '../../lib/question-types/common.ts';
import { nativeTypeIds, questionFixture, type FixtureType } from './question-v2.ts';

export const hiddenExplanation = 'HIDDEN_EXPL_7F31';
export const hiddenEvidence = 'HIDDEN_EVIDENCE_9B42';
export const freeAnswer = 'HIDDEN_ANSWER_8C53';
const sentences = [
  'A class designed a reading corner where neighbors could exchange ideas and share useful tools.',
  'Before changing the plan, each team listened to a visitor and recorded a careful observation.',
  'The first version was simple, yet it helped the learners notice a problem that a meeting had missed.',
  'They compared several explanations and asked whether the evidence supported their favorite answer.',
  'A useful decision requires people to explain their reasons clearly and listen to other suggestions.',
  'After a short trial, the group revised the instructions so that a new visitor could work alone.',
];
export const syntheticPassage = (count = 6) =>
  Array.from({ length: count }, (_, index) => sentences[index % sentences.length]).join(' ');

type LegacyType = (typeof legacyTypes)[number];
export const renderTypeIds = [...nativeTypeIds, ...legacyTypes.map((id) => `legacy:${id}`)];

function makeQuestion(type: string, index: number) {
  const base = questionFixture(type.startsWith('legacy:') ? 'topic' : (type as FixtureType));
  const legacy = type.slice(7) as LegacyType;
  const free = type.startsWith('legacy:') && ['bracket', 'writing'].includes(legacy);
  const question = {
    ...base,
    ...(type.startsWith('legacy:')
      ? { typeId: 'legacy', legacyType: legacy, answer: free ? freeAnswer : '1' }
      : {}),
    id: `render-q${index}`,
    passageId: `render-p${index}`,
    stem: `합성 ${type} 유형: 글을 읽고 물음에 답하시오.`,
    points: index % 4 === 0 ? 3 : 2,
    reviewed: true,
    choices: free ? [] : base.choices,
    explanation: hiddenExplanation,
    evidence: [{ quote: hiddenEvidence }],
    glosses: [{ term: 'revise', meaning: '수정하다' }],
  };
  if (base.segments.length === 1 && !('style' in base.segments[0]))
    question.segments = [{ text: syntheticPassage() }];
  if ('given' in question) question.given = sentences[0];
  if ('parts' in question)
    question.parts = question.parts.map((part, i) => ({
      ...part,
      segments: [{ text: sentences[i] }],
    }));
  return questionSchema.parse(question);
}

function makeExam(key: number, questions: unknown[], extra: Record<string, unknown> = {}): ExamV2 {
  const typed = questions as { passageId: string; segments: unknown }[];
  return examV2Schema.parse({
    schemaVersion: 2,
    id: `c103fa29-0c51-4dd7-86a9-${String(key).padStart(12, '0')}`,
    title: '모고모고 합성 조판 연습',
    settings: {
      academyName: '모고모고 연습 학원',
      grade: 2,
      round: 1,
      paper: 'A4',
      columns: 2,
      startNumber: 18,
      showPoints: true,
    },
    difficulty: '보통',
    createdAt: '2026-11-12T00:00:00.000Z',
    sample: false,
    passages: typed.map((q) => ({ id: q.passageId, segments: q.segments })),
    groups: [],
    questions,
    ...extra,
  });
}

export function typeRenderExam(type: string): ExamV2 {
  if (!renderTypeIds.includes(type)) throw new Error('UNKNOWN_FIXTURE_TYPE');
  return makeExam(10 + renderTypeIds.indexOf(type), [makeQuestion(type, 1)]);
}

export function representativeRenderExams(): Record<string, ExamV2> {
  const types = [
    ...nativeTypeIds.slice(0, 7),
    'topic',
    'content_mismatch',
    'topic',
    'topic',
    'grammar',
    'vocab_context',
    'blank',
    'blank',
    'blank',
    'blank',
    'irrelevant',
    'order',
    'order',
    'insertion',
    'insertion',
    ...nativeTypeIds.slice(14),
  ];
  const mock = makeExam(
    1,
    types.map((type, index) => makeQuestion(type, index + 1)),
  );
  for (const [start, end, key] of [
    [23, 25, 'pair'],
    [25, 28, 'triple'],
  ] as const) {
    const passageId = `shared-${key}`;
    const segments = questionSchema.parse(questionFixture('reference')).segments!;
    mock.passages.push({ id: passageId, segments });
    const questions = mock.questions.slice(start, end);
    for (const question of questions) {
      question.passageId = passageId;
      delete question.segments;
    }
    mock.groups.push({
      id: `group-${key}`,
      passageId,
      questionIds: questions.map((question) => question.id),
      instruction: '다음 공유 글을 읽고 물음에 답하시오.',
    });
  }
  const shared = makeExam(
    2,
    ['purpose', 'claim', 'gist', 'topic', 'content_mismatch'].map(makeQuestion),
  );
  shared.passages = [{ id: 'shared-five', segments: [{ text: syntheticPassage() }] }];
  for (const question of shared.questions) {
    question.passageId = 'shared-five';
    delete question.segments;
  }
  shared.groups = [
    {
      id: 'shared-five-group',
      passageId: 'shared-five',
      questionIds: shared.questions.map((question) => question.id),
      instruction: '공유 글을 한 번 읽고 다섯 물음에 답하시오.',
    },
  ];
  const worksheet = makeExam(
    3,
    ['grammar', 'blank', 'summary', 'legacy:writing'].map(makeQuestion),
  );
  worksheet.settings.columns = 1;
  worksheet.settings.startNumber = 1;
  worksheet.questions[3].segments = [
    {
      text:
        `${syntheticPassage(38)} https://example.test/${'longpath'.repeat(60)} ` +
        '한글줄바꿈검사'.repeat(30) +
        ' #read("literal-only") <b>plain</b> END_WORKSHEET',
    },
  ];
  const sixty = makeExam(
    4,
    Array.from({ length: 60 }, (_, i) => makeQuestion('topic', i + 1)),
  );
  return {
    mock28: examV2Schema.parse(mock),
    shared5: examV2Schema.parse(shared),
    worksheet: examV2Schema.parse(worksheet),
    sixty,
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { checkQuestionEvidence, critiqueExam } from '../lib/generation/quality.ts';
import { canExport, type Exam, type Question } from '../lib/exam.ts';

const source =
  'Students compared several pieces of evidence before choosing the strongest explanation. They then explained why weaker claims were unsupported.';
const question: Question = {
  id: crypto.randomUUID(),
  type: 'topic',
  prompt: '글의 주제는?',
  passage: source,
  choices: [
    'Evaluate evidence carefully',
    'Ignore every claim',
    'Memorize a timetable',
    'Buy new textbooks',
    'Avoid all discussion',
  ],
  answer: '1',
  explanation: '근거를 비교한 뒤 설명을 선택한다.',
  evidence: 'Students compared several pieces of evidence',
  reviewed: false,
};
const exam: Exam = {
  id: crypto.randomUUID(),
  title: '근거 평가',
  passage: source,
  difficulty: '보통',
  questions: [question],
  createdAt: new Date().toISOString(),
  sample: false,
};

test('unsupported source evidence and weak distractors create review warnings', () => {
  assert.ok(
    checkQuestionEvidence(
      { ...question, evidence: 'A lunar expedition launched at dawn.' },
      source,
    ).some((warning) => warning.reason.includes('근거')),
  );
  assert.ok(
    checkQuestionEvidence(
      { ...question, choices: ['Evidence', 'Evidence!', 'Evidence?', 'Different', 'Another'] },
      source,
    ).some((warning) => warning.reason.includes('보기')),
  );
});

test('independent critique flags multiple answers and grammar errors', async () => {
  const warnings = await critiqueExam(exam, source, async (messages) => {
    assert.ok(messages.some((message) => message.content.includes(source)));
    return JSON.stringify({
      warnings: [
        {
          questionId: question.id,
          reason: '두 보기가 모두 정답으로 읽힐 수 있습니다.',
          evidence: '1번과 2번이 의미상 동일합니다.',
        },
        { questionId: question.id, reason: '어법 오류가 두 곳입니다.', evidence: '①과 ③' },
      ],
    });
  });
  assert.equal(warnings.length, 2);
  assert.equal(warnings[0].acknowledgedAt, null);
});

test('malformed or truncated critique cannot silently approve the draft', async () => {
  await assert.rejects(
    critiqueExam(exam, source, async () => '{"warnings":'),
    /검수/,
  );
});

test('teacher must review and acknowledge warnings before PDF export', () => {
  const warning = {
    id: crypto.randomUUID(),
    questionId: question.id,
    reason: '정답 재확인',
    evidence: '두 보기',
    acknowledgedAt: null,
  };
  assert.equal(
    canExport({
      ...exam,
      questions: [{ ...question, reviewed: true }],
      qualityWarnings: [warning],
    }),
    false,
  );
  assert.equal(
    canExport({
      ...exam,
      questions: [{ ...question, reviewed: true }],
      qualityWarnings: [{ ...warning, acknowledgedAt: new Date().toISOString() }],
    }),
    true,
  );
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { examV2Schema, canExportV2 } from '../lib/domain/exam-v2.ts';
import { examFixture } from './fixtures/exam-v2.ts';
import { questionFixture } from './fixtures/question-v2.ts';

test('v2 preserves multiple passages, a shared group and sixty questions', () => {
  const exam = examFixture(60);
  const grouped = {
    ...exam,
    groups: [
      { id: 'g1', passageId: 'p1', questionIds: ['q1', 'q4'], instruction: '공유 지문 안내' },
    ],
  };
  assert.deepEqual(examV2Schema.parse(grouped), grouped);
  assert.equal(examV2Schema.safeParse(examFixture(61)).success, false);
});

test('IDs, effective numbers, group membership and references cannot conflict', () => {
  const exam = examFixture(3);
  const invalid = [
    { ...exam, questions: [exam.questions[0], exam.questions[0]] },
    { ...exam, passages: [exam.passages[0], exam.passages[0]] },
    { ...exam, questions: [{ ...exam.questions[0], passageId: 'missing' }] },
    { ...exam, questions: [{ ...exam.questions[0], number: 19 }, exam.questions[1]] },
    {
      ...exam,
      groups: [{ id: 'g1', passageId: 'p1', questionIds: ['missing'], instruction: '안내' }],
    },
    {
      ...exam,
      groups: [{ id: 'g1', passageId: 'p1', questionIds: ['q1', 'q2'], instruction: '안내' }],
    },
    {
      ...exam,
      groups: [{ id: 'g1', passageId: 'p1', questionIds: ['q1', 'q1'], instruction: '안내' }],
    },
    {
      ...exam,
      qualityWarnings: [
        { id: 'w1', questionId: 'missing', reason: '확인', evidence: '합성', acknowledgedAt: null },
      ],
    },
  ];
  for (const value of invalid) assert.equal(examV2Schema.safeParse(value).success, false);
});

test('evidence spans refer to the source text and undeclared fields are rejected', () => {
  const exam = examFixture();
  const question = { ...exam.questions[0], evidence: [{ quote: 'Teams', start: 0, end: 5 }] };
  assert.equal(examV2Schema.safeParse({ ...exam, questions: [question] }).success, true);
  for (const evidence of [
    [{ quote: 'other', start: 0, end: 5 }],
    [{ quote: 'Teams', start: 200, end: 205 }],
  ])
    assert.equal(
      examV2Schema.safeParse({ ...exam, questions: [{ ...question, evidence }] }).success,
      false,
    );
  assert.equal(
    examV2Schema.safeParse({ ...exam, secretExtension: 'must not vanish' }).success,
    false,
  );
});

test('export requires every reviewed question and every acknowledged warning', () => {
  const exam = examFixture(2);
  const reviewed = {
    ...exam,
    questions: exam.questions.map((question) => ({ ...question, reviewed: true })),
  };
  const warning = {
    id: 'w1',
    questionId: 'q1',
    reason: '교사 확인',
    evidence: '합성 근거',
    acknowledgedAt: null,
  };
  assert.equal(canExportV2(exam), false);
  assert.equal(canExportV2(reviewed), true);
  assert.equal(canExportV2({ ...reviewed, qualityWarnings: [warning] }), false);
  assert.equal(
    canExportV2({
      ...reviewed,
      qualityWarnings: [{ ...warning, acknowledgedAt: '2026-11-12T00:00:00.000Z' }],
    }),
    true,
  );
  assert.equal(
    canExportV2({ ...reviewed, questions: [{ ...reviewed.questions[0], answer: 6 }] }),
    false,
  );
  assert.equal(canExportV2({ ...reviewed, questions: [] }), false);
});

test('verification, provenance, difficulty, glosses and standards survive strict parsing', () => {
  const exam = examFixture();
  const vote = { kind: 'choice', chosen: 1, validOptions: [1] };
  const verification = {
    verdict: 'review',
    votes: [vote],
    agreed: false,
    reasons: ['교사 확인 필요'],
  };
  const source = { origin: 'open-license', url: 'https://example.org/own-text', license: 'CC0' };
  const value = {
    ...exam,
    provenance: source,
    verification: [{ ...verification, index: 0, questionId: 'q1' }],
    questions: [
      {
        ...exam.questions[0],
        verification,
        provenance: source,
        standardCodes: ['SYNTHETIC-01'],
        difficulty: { target: '보통', warnings: ['어휘 목록 미승인'] },
        glosses: [{ term: 'tools', meaning: '도구' }],
      },
    ],
  };
  assert.deepEqual(examV2Schema.parse(value), value);
  assert.equal(
    examV2Schema.safeParse({
      ...value,
      verification: [
        { ...verification, index: 0, questionId: 'q1', votes: [vote, vote, vote, vote] },
      ],
    }).success,
    false,
  );
  assert.equal(
    examV2Schema.safeParse({
      ...value,
      verification: [{ ...verification, index: 0, questionId: 'missing' }],
    }).success,
    false,
  );
});

test('native shared long questions use the same passage without losing type-specific data', () => {
  const exam = examFixture();
  const questions = [
    { ...questionFixture('long_title'), id: 'q1' },
    { ...questionFixture('long_vocab'), id: 'q2' },
  ];
  const value = {
    ...exam,
    questions,
    groups: [
      {
        id: 'long-1',
        passageId: 'p1',
        questionIds: ['q1', 'q2'],
        instruction: '두 문항의 공유 안내',
      },
    ],
  };
  assert.deepEqual(examV2Schema.parse(value), value);
});

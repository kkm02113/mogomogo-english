import test from 'node:test';
import assert from 'node:assert/strict';
import { examV2Schema, canExportV2 } from '../lib/domain/exam-v2.ts';
import { toExamV2 } from '../lib/domain/legacy.ts';
import { toExamView } from '../lib/domain/exam-view.ts';
import { questionSchema } from '../lib/question-types/index.ts';
import { canExport, validQuestion } from '../lib/exam.ts';
import { examFixture } from './fixtures/exam-v2.ts';
import { questionFixture } from './fixtures/question-v2.ts';

test('native whitespace-only bodies and evidence cannot be reviewed, saved or exported', () => {
  for (const patch of [{ passage: ' \n\t ' }, { evidence: ' \n\t ' }]) {
    const view = toExamView(examFixture());
    Object.assign(view.questions[0], patch, { reviewed: true });
    assert.equal(validQuestion(view.questions[0]), false, Object.keys(patch)[0]);
    assert.equal(canExport(view), false);
    assert.throws(() => toExamV2(view));
  }
  const { segments: unused, ...shared } = questionFixture('topic');
  void unused;
  assert.equal(
    examV2Schema.safeParse({
      ...examFixture(),
      questions: [shared],
      passages: [{ id: 'p1', segments: [{ text: ' \t ' }] }],
    }).success,
    false,
  );
  const separated = {
    ...questionFixture('topic'),
    segments: [{ text: 'Teams' }, { text: ' ' }, { text: 'cooperate.' }],
    reviewed: true,
  };
  assert.equal(canExportV2({ ...examFixture(), questions: [separated] }), true);
});

test('shared annotations validate in exam context and malformed shared bodies fail closed', () => {
  for (const typeId of [
    'long_vocab',
    'grammar',
    'implied_meaning',
    'blank',
    'insertion',
  ] as const) {
    const { segments, ...question } = questionFixture(typeId);
    const exam = { ...examFixture(), questions: [question], passages: [{ id: 'p1', segments }] };
    assert.equal(examV2Schema.safeParse(exam).success, true, typeId);
    const parsed = examV2Schema.parse(exam);
    assert.equal(parsed.questions[0].segments, undefined);
    assert.deepEqual(toExamV2(toExamView(parsed)), parsed);
    const invalid = {
      ...exam,
      passages: [{ id: 'p1', segments: [{ text: 'Missing required annotations.' }] }],
    };
    assert.equal(examV2Schema.safeParse(invalid).success, false, typeId);
    assert.equal(canExportV2({ ...invalid, questions: [{ ...question, reviewed: true }] }), false);
  }
});

test('flat native edits cannot shadow inherited annotation structure', () => {
  const { segments: unused, ...question } = questionFixture('topic');
  void unused;
  for (const segments of [
    [{ text: 'Teams ', style: 'underline' }, { text: 'share useful ideas.' }],
    [{ text: 'Teams share useful ideas.', mark: { kind: 'circled', index: 1 } }],
  ]) {
    const view = toExamView({
      ...examFixture(),
      questions: [question],
      passages: [{ id: 'p1', segments }],
    });
    view.questions[0].passage = 'Teams share useful tools.';
    assert.throws(() => toExamV2(view), /STRUCTURED_PASSAGE_EDIT_UNSUPPORTED/);
  }
});

test('evidence spans use the effective local body and reject stale shared-source offsets', () => {
  const exam = examFixture();
  const question = {
    ...exam.questions[0],
    segments: [{ text: 'Different displayed passage.' }],
    reviewed: true,
  };
  const stale = { ...question, evidence: [{ quote: 'Teams', start: 0, end: 5 }] };
  assert.equal(canExportV2({ ...exam, questions: [stale] }), false);
  const current = { ...question, evidence: [{ quote: 'Different', start: 0, end: 9 }] };
  assert.equal(canExportV2({ ...exam, questions: [current] }), true);
});

test('order evidence offsets address given and ordered parts rather than an unused segment body', () => {
  const question = {
    ...questionFixture('order'),
    given: 'First.',
    parts: [
      { label: 'A', segments: [{ text: 'Alpha.' }] },
      { label: 'B', segments: [{ text: 'Beta.' }] },
      { label: 'C', segments: [{ text: 'Gamma.' }] },
    ],
    segments: [{ text: 'Decoy text.' }],
    reviewed: true,
  };
  assert.equal(
    canExportV2({
      ...examFixture(),
      questions: [{ ...question, evidence: [{ quote: 'Alpha.', start: 8, end: 14 }] }],
    }),
    true,
  );
  assert.equal(
    canExportV2({
      ...examFixture(),
      questions: [{ ...question, evidence: [{ quote: 'Decoy', start: 0, end: 5 }] }],
    }),
    false,
  );
});

test('summary markers consist exclusively of the two labeled blanks', () => {
  const summary = examV2Schema.parse({ ...examFixture(), questions: [questionFixture('summary')] })
    .questions[0];
  assert.equal(summary.typeId, 'summary');
  for (const extra of [
    { text: 'duplicate label', mark: { kind: 'letter', index: 1 } },
    { text: 'extraneous label', mark: { kind: 'letter', index: 3 } },
    { text: 'extraneous marker', mark: { kind: 'circled', index: 1 } },
  ]) {
    const question: unknown = {
      ...summary,
      data: { summary: [...summary.data!.summary, extra] },
      reviewed: true,
    };
    assert.equal(questionSchema.safeParse(question).success, false);
    assert.equal(canExportV2({ ...examFixture(), questions: [question] }), false);
  }
});
